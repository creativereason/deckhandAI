// Server-only. A short-lived proxy on this machine for a headless browser. The browser asks it for
// every connection, redirects and scripts included, and it only opens those to public addresses.
import http from "node:http";
import net, { type AddressInfo } from "node:net";
import type { Duplex } from "node:stream";
import { pinnedLookup, type Address } from "@/lib/safe-fetch";

/** Answers the address to connect to, or throws when the target isn't on the public web. */
type CheckTarget = (target: URL) => Promise<Address>;

export interface SafeProxy {
  url: string;
  close(): Promise<void>;
}

/** https pages arrive as CONNECT: a tunnel, opened only to the address that was checked. */
async function openTunnel(check: CheckTarget, request: http.IncomingMessage, client: Duplex, head: Buffer) {
  client.on("error", () => client.destroy());
  try {
    const target = new URL(`https://${request.url}`);
    const { address } = await check(target);
    const upstream = net.connect(Number(target.port || 443), address, () => {
      client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      upstream.write(head);
      upstream.pipe(client).pipe(upstream);
    });
    upstream.on("error", () => client.destroy());
    client.on("close", () => upstream.destroy());
  } catch {
    client.end("HTTP/1.1 403 Forbidden\r\n\r\n");
  }
}

/** http pages arrive as ordinary requests with the full address. */
async function forward(check: CheckTarget, request: http.IncomingMessage, response: http.ServerResponse) {
  try {
    const target = new URL(request.url ?? "");
    if (target.protocol !== "http:") throw new Error("Only http is forwarded");
    const lookup = pinnedLookup(await check(target));
    const upstream = http.request(target, { method: request.method, headers: request.headers, agent: false, lookup }, (answer) => {
      response.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(response);
    });
    upstream.on("error", () => response.destroy());
    response.on("close", () => upstream.destroy());
    request.pipe(upstream);
  } catch {
    response.writeHead(403).end();
  }
}

export async function startSafeProxy(check: CheckTarget): Promise<SafeProxy> {
  const server = http.createServer((request, response) => void forward(check, request, response));
  const open = new Set<Duplex>();
  server.on("connection", (socket) => { open.add(socket); socket.on("close", () => open.delete(socket)); });
  server.on("connect", (request, client, head) => void openTunnel(check, request, client, head));
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => new Promise((resolve) => { server.close(() => resolve()); open.forEach((socket) => socket.destroy()); }),
  };
}
