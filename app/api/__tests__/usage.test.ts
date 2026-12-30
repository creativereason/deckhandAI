import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/usage/route";
import { resetPriceCache } from "@/lib/ai-prices";
import { usageStore } from "@/lib/usage-store";

vi.mock("@/lib/usage-store", () => ({ usageStore: vi.fn() }));

const history = vi.fn();

beforeEach(() => {
  resetPriceCache();
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  vi.mocked(usageStore).mockReturnValue({ record: vi.fn(), history });
});
afterEach(() => vi.unstubAllGlobals());

describe("GET /api/usage", () => {
  // Z
  it("returns an empty summary and no estimate before there is any use", async () => {
    history.mockResolvedValue({ available: true, records: [], firstRecordedAt: null });
    const body = await (await GET()).json();
    expect(body).toMatchObject({ available: true, month: { features: [] }, estimate: null, comparison: { calls: 0 }, brave: { searches: 0, thisAppOnly: true } });
    expect(body.brave.note).toMatch(/elsewhere/);
  });

  // O
  it("summarizes recorded usage", async () => {
    const createdAt = new Date().toISOString();
    history.mockResolvedValue({ available: true, firstRecordedAt: createdAt, records: [{ createdAt, runId: "r", feature: "chat", provider: "anthropic", model: "claude-sonnet-4-6", searchService: null, inputTokens: 1000, outputTokens: 100, cachedInputTokens: null, cacheWriteTokens: null, webSearches: 0 }] });
    const body = await (await GET()).json();
    expect(body.month.features).toEqual([expect.objectContaining({ feature: "chat", runs: 1 })]);
    expect(body.estimate.basedOnDays).toBe(1);
  });

  // I
  it.each([["github", /GitHub/], ["not-set-up", /migration/i]])("explains why history is not available (%s)", async (reason, words) => {
    history.mockResolvedValue({ available: false, reason });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ available: false, reason, message: expect.stringMatching(words) });
  });

  // E
  it("answers 500 without the database's error text", async () => {
    history.mockRejectedValue(new Error("password authentication failed"));
    const res = await GET();
    expect(res.status).toBe(500);
    expect((await res.json()).error).not.toContain("password");
  });
});
