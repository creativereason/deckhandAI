// @vitest-environment node
import http from "node:http";
import net, { type AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { checkedAddress } from "@/lib/safe-fetch";
import { startSafeProxy, type SafeProxy } from "@/lib/safe-proxy";

const closers: (() => Promise<unknown> | void)[] = [];
afterEach(async () => { for (const close of closers.splice(0)) await close(); });

/** A page on this machine, standing in for a site, that counts who reaches it. */
async function site() {
  let hits = 0;
  const server = http.createServer((_req, res) => { hits++; res.end("job page"); });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  closers.push(() => { server.closeAllConnections(); server.close(); });
  return { port: (server.address() as AddressInfo).port, hits: () => hits };
}

async function proxyWith(check: Parameters<typeof startSafeProxy>[0]): Promise<SafeProxy> {
  const proxy = await startSafeProxy(check);
  closers.push(proxy.close);
  return proxy;
}

/** Sends raw text to the proxy and answers the first thing that comes back. */
function ask(proxy: SafeProxy, text: string, then?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(Number(new URL(proxy.url).port), "127.0.0.1", () => socket.write(text));
    let seen = "";
    socket.on("data", (chunk) => {
      seen += chunk;
      if (then && seen.includes("200 Connection Established")) { socket.write(then); then = undefined; return; }
      socket.destroy();
      resolve(seen);
    });
    socket.on("error", reject);
  });
}

const approve = async () => ({ address: "127.0.0.1", family: 4 });
const get = (host: string) => `GET / HTTP/1.1\r\nHost: ${host}\r\n\r\n`;

describe("startSafeProxy", () => {
  // O — One
  it("passes on an http page when its address is approved", async () => {
    const { port } = await site();
    const answer = await ask(await proxyWith(approve), `GET http://acme.example:${port}/ HTTP/1.1\r\nHost: acme.example\r\n\r\n`);
    expect(answer).toContain("200 OK");
  });

  it("opens a tunnel to the address that was approved", async () => {
    const { port, hits } = await site();
    const answer = await ask(await proxyWith(approve), `CONNECT acme.example:${port} HTTP/1.1\r\n\r\n`, get("acme.example"));
    expect(answer).toContain("200 OK");
    expect(hits()).toBe(1);
  });

  // E — Exception: with the real check, this machine is out of reach
  it("refuses a page on this machine", async () => {
    const { port, hits } = await site();
    const proxy = await proxyWith((target) => checkedAddress(target));
    expect(await ask(proxy, `GET http://127.0.0.1:${port}/ HTTP/1.1\r\nHost: x\r\n\r\n`)).toContain("403");
    expect(await ask(proxy, `CONNECT 127.0.0.1:${port} HTTP/1.1\r\n\r\n`)).toContain("403");
    expect(hits()).toBe(0);
  });

  it("refuses a name that leads to a private address", async () => {
    const proxy = await proxyWith((target) => checkedAddress(target, { resolve: privateAddress }));
    expect(await ask(proxy, "CONNECT inside.example:443 HTTP/1.1\r\n\r\n")).toContain("403");
  });
});

async function privateAddress() { return [{ address: "10.0.0.5", family: 4 }]; }
