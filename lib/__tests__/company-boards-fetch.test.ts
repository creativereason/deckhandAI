import { describe, expect, it, vi } from "vitest";
import { BoardError, fetchPostings, MAX_BYTES } from "@/lib/company-boards-fetch";

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const code = async (run: Promise<unknown>) => run.then(() => "ok", (e) => (e as BoardError).code);

describe("fetchPostings", () => {
  // O
  it("asks the board's own host, with no cookies and no redirects", async () => {
    const http = vi.fn(async () => reply([]));
    await fetchPostings({ provider: "lever-eu", token: "acme labs" }, http);
    expect(http).toHaveBeenCalledWith("https://api.eu.lever.co/v0/postings/acme%20labs?mode=json&limit=2000", expect.objectContaining({ redirect: "manual", credentials: "omit", signal: expect.any(AbortSignal) }));
  });

  // M
  it.each([
    [{ provider: "greenhouse", token: "acme" } as const, { jobs: [] }, "https://boards-api.greenhouse.io/v1/boards/acme/jobs"],
    [{ provider: "ashby", token: "acme" } as const, { jobs: [] }, "https://api.ashbyhq.com/posting-api/job-board/acme?includeCompensation=true"],
  ])("builds the address for %o", async (ref, body, url) => {
    const http = vi.fn(async () => reply(body));
    await fetchPostings(ref, http);
    expect(http).toHaveBeenCalledWith(url, expect.anything());
  });

  // B
  it("stops reading an answer that is too large", async () => {
    const http = async () => new Response("x".repeat(MAX_BYTES + 1));
    expect(await code(fetchPostings({ provider: "ashby", token: "acme" }, http))).toBe("too-large");
  });

  // E
  it.each([[404, "not-found"], [429, "rate-limited"], [302, "unreachable"], [500, "unreachable"]])("reports status %i as %s", async (status, expected) => {
    const http = async () => reply({}, status);
    expect(await code(fetchPostings({ provider: "ashby", token: "acme" }, http))).toBe(expected);
  });

  it("reports a network failure and an unreadable answer", async () => {
    const down = async (): Promise<Response> => { throw new Error("offline"); };
    expect(await code(fetchPostings({ provider: "ashby", token: "acme" }, down))).toBe("unreachable");
    expect(await code(fetchPostings({ provider: "ashby", token: "acme" }, async () => new Response("<html>")))).toBe("bad-answer");
  });

  it("never asks for a board name outside the pattern", async () => {
    const http = vi.fn();
    expect(await code(fetchPostings({ provider: "ashby", token: "../x" }, http))).toBe("not-found");
    expect(http).not.toHaveBeenCalled();
  });
});
