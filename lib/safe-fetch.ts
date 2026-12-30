// Server-only. Fetches a page whose address came from outside (a bot, an import, a scrape)
// without letting it reach this server's own network. Every hop is checked: http(s) only,
// the name is resolved here, any non-public address refuses the whole request, and the
// socket is opened to the address that was checked, so DNS cannot change in between.
import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import type { Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

export interface Address {
  address: string;
  family: number;
}

export interface SafeResponse {
  status: number;
  headers: Record<string, string | undefined>;
  body: AsyncIterable<Uint8Array>;
  close(): void;
}

export interface SafeFetchDeps {
  resolve(host: string): Promise<Address[]>;
  send(url: URL, address: Address, headers: Record<string, string>, signal: AbortSignal): Promise<SafeResponse>;
}

export interface SafeFetchOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
}

export class UnsafeUrlError extends Error {}

const DEFAULTS = { headers: {}, timeoutMs: 8000, maxBytes: 1_000_000, maxRedirects: 5 };
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

function blockList(subnets: [string, number][], family: "ipv4" | "ipv6"): BlockList {
  const list = new BlockList();
  for (const [network, prefix] of subnets) list.addSubnet(network, prefix, family);
  return list;
}

// This host, private, CGNAT, loopback, link-local (cloud metadata), documentation,
// benchmarking, multicast, reserved, and Azure's public-looking platform address.
const PRIVATE_V4 = blockList(
  [
    ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
    ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
    ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4], ["168.63.129.16", 32],
  ],
  "ipv4",
);
// IPv6 is the other way round: only global unicast is allowed, which leaves out ::1,
// IPv4-mapped and NAT64 addresses, unique-local, link-local and multicast. Inside it,
// the ranges that tunnel to an IPv4 address (Teredo, 6to4) are refused too.
const GLOBAL_V6 = blockList([["2000::", 3]], "ipv6");
const TUNNEL_V6 = blockList([["2001::", 23], ["2001:db8::", 32], ["2002::", 16]], "ipv6");

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !PRIVATE_V4.check(address, "ipv4");
  return family === 6 && GLOBAL_V6.check(address, "ipv6") && !TUNNEL_V6.check(address, "ipv6");
}

/** Node asks this instead of DNS, so the connection goes where the check looked. */
export function pinnedLookup(checked: Address): LookupFunction {
  return (_host, options, callback) => {
    if ((options as { all?: boolean }).all) return (callback as unknown as (e: null, a: Address[]) => void)(null, [checked]);
    callback(null, checked.address, checked.family);
  };
}

function decoded(response: http.IncomingMessage): Readable {
  const encoding = response.headers["content-encoding"];
  const decoder = encoding === "gzip" ? createGunzip() : encoding === "br" ? createBrotliDecompress() : encoding === "deflate" ? createInflate() : undefined;
  if (!decoder) return response;
  response.on("error", (error) => decoder.destroy(error));
  return response.pipe(decoder);
}

const REAL_NETWORK: SafeFetchDeps = {
  resolve: (host) => lookup(host, { all: true }),
  send: (url, address, headers, signal) =>
    new Promise((resolve, reject) => {
      const client = url.protocol === "https:" ? https : http;
      // agent: false means no pooled socket from an earlier, unchecked connection.
      const request = client.request(url, { headers, signal, agent: false, lookup: pinnedLookup(address) }, (response) => {
        const body = decoded(response);
        resolve({
          status: response.statusCode ?? 0,
          headers: response.headers as Record<string, string | undefined>,
          body,
          close: () => void response.destroy(),
        });
      });
      request.on("error", reject);
      request.end();
    }),
};

export function parseWebUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new UnsafeUrlError("Not a web address");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new UnsafeUrlError("Only http and https links are fetched");
  if (url.username || url.password) throw new UnsafeUrlError("Links with a password are not fetched");
  return url;
}

/** The address to connect to, only when every address the name has is public. */
export async function checkedAddress(url: URL, deps: Pick<SafeFetchDeps, "resolve"> = REAL_NETWORK): Promise<Address> {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const family = isIP(host);
  const found = family ? [{ address: host, family }] : await deps.resolve(host);
  if (found.length === 0 || !found.every((a) => isPublicAddress(a.address))) throw new UnsafeUrlError("That address is not on the public web");
  return found[0];
}

async function readUpTo(response: SafeResponse, maxBytes: number): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    chunks.push(chunk);
    size += chunk.length;
    if (size >= maxBytes) break;
  }
  return Buffer.concat(chunks).subarray(0, maxBytes).toString("utf8");
}

async function follow(start: string, options: Required<SafeFetchOptions>, deps: SafeFetchDeps, signal: AbortSignal) {
  let url = parseWebUrl(start);
  const headers = { "Accept-Encoding": "identity", ...options.headers };
  for (let hop = 0; hop <= options.maxRedirects; hop++) {
    const address = await checkedAddress(url, deps);
    signal.throwIfAborted();
    const response = await deps.send(url, address, headers, signal);
    try {
      const { location } = response.headers;
      if (!REDIRECTS.has(response.status) || !location) {
        const ok = response.status >= 200 && response.status < 300;
        return { ok, status: response.status, text: await readUpTo(response, options.maxBytes) };
      }
      url = parseWebUrl(new URL(location, url).href);
    } finally {
      response.close();
    }
  }
  throw new UnsafeUrlError("Too many redirects");
}

/** Throws UnsafeUrlError for a refused address, and Error for a network failure or timeout. */
export async function safeFetchText(url: string, options: SafeFetchOptions = {}, deps: SafeFetchDeps = REAL_NETWORK) {
  const settings = { ...DEFAULTS, ...options };
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("The page took too long"));
    }, settings.timeoutMs);
  });
  try {
    return await Promise.race([follow(url, settings, deps, controller.signal), deadline]);
  } finally {
    clearTimeout(timer);
  }
}
