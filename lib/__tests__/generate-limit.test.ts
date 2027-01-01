import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const request = (session?: string) => new NextRequest("http://localhost/api/generate", { method: "POST", headers: session ? { cookie: `__session=${session}` } : {} });

async function fresh(limit?: string) {
  vi.resetModules();
  if (limit !== undefined) vi.stubEnv("GENERATE_RATE_LIMIT", limit);
  return (await import("@/lib/generate-limit")).refuseIfTooMany;
}

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-06-01T12:00:00Z") }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

describe("refuseIfTooMany", () => {
  it("returns null for the first request", async () => {
    expect((await fresh())(request("a"))).toBeNull();
  });
  it("answers 429 with when to try again once the limit is reached", async () => {
    const refuse = await fresh("2");
    refuse(request("a")); refuse(request("a"));
    const answer = refuse(request("a"));
    expect(answer?.status).toBe(429);
    expect(answer?.headers.get("Retry-After")).toBe("3600");
    expect(await answer?.json()).toEqual({ error: "You've reached this hour's limit for generated documents. Try again in 60 minutes." });
  });
  it("counts each session apart", async () => {
    const refuse = await fresh("1");
    refuse(request("a"));
    expect(refuse(request("b"))).toBeNull();
  });
  it("lets the session through again an hour later", async () => {
    const refuse = await fresh("1");
    refuse(request("a"));
    vi.setSystemTime(new Date("2026-06-01T13:00:00Z"));
    expect(refuse(request("a"))).toBeNull();
  });
  it.each(["", "0", "-1", "lots"])("allows 20 an hour when the setting is %o", async (limit) => {
    const refuse = await fresh(limit);
    for (let i = 0; i < 20; i++) expect(refuse(request())).toBeNull();
    expect(refuse(request())?.status).toBe(429);
  });
});
