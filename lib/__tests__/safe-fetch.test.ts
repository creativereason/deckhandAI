import { beforeEach, describe, expect, it, vi } from "vitest";
import { isPublicAddress, pinnedLookup, safeFetchText, UnsafeUrlError, type SafeFetchDeps, type SafeResponse } from "@/lib/safe-fetch";

const request = vi.fn();
vi.mock("node:http", () => ({ default: { request: (...args: unknown[]) => request(...args) }, request: (...args: unknown[]) => request(...args) }));

const PUBLIC = { address: "93.184.216.34", family: 4 };

const reply = (status: number, body = "", headers: Record<string, string> = {}): SafeResponse => ({
  status,
  headers,
  body: (async function* () { yield Buffer.from(body); })(),
  close: vi.fn(),
});

function network(overrides: Partial<SafeFetchDeps> = {}) {
  return {
    resolve: vi.fn(async () => [PUBLIC]),
    send: vi.fn(async () => reply(200, "hello")),
    ...overrides,
  } satisfies SafeFetchDeps;
}

beforeEach(() => request.mockReset());

describe("isPublicAddress", () => {
  it("returns false for something that is not an address", () => {
    expect(isPublicAddress("")).toBe(false);
    expect(isPublicAddress("acme.example")).toBe(false);
  });

  it.each(["93.184.216.34", "8.8.8.8", "2606:4700:4700::1111"])("returns true for the public address %s", (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });

  it.each([
    "0.0.0.0", "127.0.0.1", "127.8.8.8", "10.0.0.5", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254",
    "100.64.0.1", "100.100.100.200", "168.63.129.16", "198.18.0.1", "224.0.0.1", "255.255.255.255",
    "::", "::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "::ffff:93.184.216.34", "64:ff9b::a00:1", "fc00::1", "fd00:ec2::254", "fe80::1", "ff02::1",
    "2002:a00:1::", "2001:0:abcd::1", "2001:db8::1",
  ])("returns false for %s", (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });
});

describe("safeFetchText", () => {
  it.each(["", "not a url", "file:///etc/passwd", "ftp://acme.example/a", "javascript:alert(1)", "data:text/plain,hi", "http://user:pw@acme.example/"])(
    "throws without any network use for %j",
    async (url) => {
      const net = network();
      await expect(safeFetchText(url, {}, net)).rejects.toBeInstanceOf(UnsafeUrlError);
      expect(net.resolve).not.toHaveBeenCalled();
      expect(net.send).not.toHaveBeenCalled();
    },
  );

  it("returns the page text and connects to the address that was checked", async () => {
    const net = network();
    expect(await safeFetchText("https://acme.example/jobs/1", {}, net)).toEqual({ ok: true, status: 200, text: "hello" });
    expect(net.resolve).toHaveBeenCalledTimes(1);
    expect(net.send).toHaveBeenCalledWith(new URL("https://acme.example/jobs/1"), PUBLIC, expect.anything(), expect.anything());
  });

  it.each(["http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://169.254.169.254/latest/meta-data", "http://[fd00:ec2::254]/"])(
    "throws for the literal address %s without sending",
    async (url) => {
      const net = network();
      await expect(safeFetchText(url, {}, net)).rejects.toBeInstanceOf(UnsafeUrlError);
      expect(net.send).not.toHaveBeenCalled();
    },
  );

  it("throws when a name resolves to a private address, even beside a public one", async () => {
    const net = network({ resolve: vi.fn(async () => [PUBLIC, { address: "10.0.0.5", family: 4 }]) });
    await expect(safeFetchText("http://acme.example/", {}, net)).rejects.toBeInstanceOf(UnsafeUrlError);
    expect(net.send).not.toHaveBeenCalled();
  });

  it("throws when a name resolves to nothing", async () => {
    await expect(safeFetchText("http://acme.example/", {}, network({ resolve: vi.fn(async () => []) }))).rejects.toBeInstanceOf(UnsafeUrlError);
  });

  it("follows a relative redirect and checks the new hop", async () => {
    const net = network({ send: vi.fn().mockResolvedValueOnce(reply(302, "", { location: "/jobs/2" })).mockResolvedValueOnce(reply(200, "two")) });
    expect((await safeFetchText("https://acme.example/jobs/1", {}, net)).text).toBe("two");
    expect(net.resolve).toHaveBeenCalledTimes(2);
  });

  it.each(["http://127.0.0.1/admin", "file:///etc/passwd"])("throws when a redirect points at %s", async (location) => {
    const net = network({ send: vi.fn(async () => reply(301, "", { location })) });
    await expect(safeFetchText("https://acme.example/", {}, net)).rejects.toBeInstanceOf(UnsafeUrlError);
    expect(net.send).toHaveBeenCalledTimes(1);
  });

  it("throws after too many redirects", async () => {
    const net = network({ send: vi.fn(async () => reply(302, "", { location: "/again" })) });
    await expect(safeFetchText("https://acme.example/", { maxRedirects: 2 }, net)).rejects.toThrow(/redirect/i);
    expect(net.send).toHaveBeenCalledTimes(3);
  });

  it("stops reading at the size limit", async () => {
    const net = network({ send: vi.fn(async () => reply(200, "x".repeat(100))) });
    expect((await safeFetchText("https://acme.example/", { maxBytes: 10 }, net)).text).toBe("x".repeat(10));
  });

  it("gives up when the name lookup or the page takes too long", async () => {
    const never = () => new Promise<never>(() => {});
    await expect(safeFetchText("https://acme.example/", { timeoutMs: 20 }, network({ resolve: vi.fn(never) }))).rejects.toThrow(/too long/);
    await expect(safeFetchText("https://acme.example/", { timeoutMs: 20 }, network({ send: vi.fn(never) }))).rejects.toThrow(/too long/);
  });

  it("returns ok false for a failed page", async () => {
    const net = network({ send: vi.fn(async () => reply(404, "gone")) });
    expect(await safeFetchText("https://acme.example/", {}, net)).toMatchObject({ ok: false, status: 404 });
  });
});

describe("pinnedLookup", () => {
  it("answers every lookup with the checked address, in both of Node's shapes", () => {
    const callback = vi.fn();
    pinnedLookup(PUBLIC)("rebound.example", {}, callback);
    pinnedLookup(PUBLIC)("rebound.example", { all: true }, callback);
    expect(callback.mock.calls).toEqual([[null, PUBLIC.address, 4], [null, [PUBLIC]]]);
  });

  it("is what the real connection is made with, on a fresh socket", async () => {
    request.mockImplementation(() => ({ on: vi.fn((event: string, handler: (e: Error) => void) => event === "error" && setTimeout(() => handler(new Error("stopped")))), end: vi.fn() }));
    await expect(safeFetchText("http://93.184.216.34/")).rejects.toThrow("stopped");
    expect(request.mock.calls[0][1]).toMatchObject({ agent: false, lookup: expect.any(Function) });
  });
});
