import { afterEach, describe, expect, it, vi } from "vitest";
import { removeAiKey, submitAiKey } from "@/lib/ai-key-client";

const request = { apiKey: "sk", provider: "anthropic" as const, model: "claude-sonnet-4-6" };

function respond(body: string, status = 200) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(body, { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("submitAiKey", () => {
  // O — One
  it("posts the key and reports success", async () => {
    const fetchMock = respond('{"ok":true}');

    expect(await submitAiKey(request)).toEqual({ ok: true });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/ai-key");
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual(request);
  });

  // E — Exceptions
  it("passes on the server's explanation", async () => {
    respond('{"error":"The provider turned this key down."}', 400);
    expect(await submitAiKey(request)).toEqual({ ok: false, error: "The provider turned this key down." });
  });

  it("names the status when the server gives no explanation", async () => {
    respond("not json", 502);
    expect(await submitAiKey(request)).toEqual({ ok: false, error: "Request failed (502)" });
  });

  it("explains a network failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    const result = await submitAiKey(request);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/Couldn't reach Deckhand/);
  });
});

describe("removeAiKey", () => {
  it("sends a DELETE", async () => {
    const fetchMock = respond('{"ok":true}');
    expect(await removeAiKey()).toEqual({ ok: true });
    expect(fetchMock.mock.calls[0][1]?.method).toBe("DELETE");
  });

  it("explains a network failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    expect((await removeAiKey()).ok).toBe(false);
  });
});
