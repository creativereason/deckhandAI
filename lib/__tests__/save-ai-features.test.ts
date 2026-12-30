import { afterEach, describe, expect, it, vi } from "vitest";
import { saveAiFeatures } from "@/lib/config-client";

afterEach(() => vi.unstubAllGlobals());

function stub(stored: object, status = 200) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => new Response(init?.method === "PUT" ? "{}" : JSON.stringify(stored), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return () => fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT").map(([, init]) => JSON.parse(String(init!.body)));
}

describe("saveAiFeatures", () => {
  // O — One
  it("changes the named choice and keeps the others and the rest of the settings", async () => {
    const puts = stub({ candidate: { name: "A" }, ai_features: { chat: "off", score: "deckhand" } });
    expect(await saveAiFeatures({ score: "ask" })).toEqual({ chat: "off", score: "ask" });
    expect(puts()).toEqual([{ candidate: { name: "A" }, ai_features: { chat: "off", score: "ask" } }]);
  });

  // E — Exception
  it("saves nothing when the stored settings can't be read", async () => {
    const puts = stub({ error: "x" }, 503);
    await expect(saveAiFeatures({ score: "ask" })).rejects.toThrow();
    expect(puts()).toEqual([]);
  });
});
