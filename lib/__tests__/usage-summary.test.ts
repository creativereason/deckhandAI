import { describe, expect, it } from "vitest";
import { bundledPriceBook } from "@/lib/ai-prices";
import { braveSearchCall, type StoredUsage } from "@/lib/usage";
import { braveMonth, compareModels, estimateMonth, monthByFeature } from "@/lib/usage-summary";

const book = bundledPriceBook();
const now = new Date("2026-12-30T12:00:00Z");
const call = (over: Partial<StoredUsage> = {}): StoredUsage => ({
  createdAt: "2026-12-20T12:00:00Z", runId: "r1", feature: "score", provider: "anthropic", model: "claude-sonnet-4-6", searchService: null,
  inputTokens: 1_000_000, outputTokens: 0, cachedInputTokens: null, cacheWriteTokens: null, webSearches: 0,
  ...over,
});
const brave = (over: Partial<StoredUsage> = {}) => call({ ...braveSearchCall(), feature: "find-jobs", ...over });
const braves = (n: number) => Array.from({ length: n }, (_, i) => brave({ runId: `b${i}` }));

describe("monthByFeature", () => {
  // Z
  it("is empty with no records", () => {
    expect(monthByFeature([], book, now)).toEqual({ since: "2026-12-01T00:00:00.000Z", features: [], costUsd: null, unpricedCalls: 0 });
  });

  // M
  it("totals runs, tokens and cost by feature", () => {
    const month = monthByFeature([call(), call(), call({ runId: "r2", feature: "chat" })], book, now);
    expect(month.features).toEqual([
      expect.objectContaining({ feature: "score", runs: 1, calls: 2, inputTokens: 2_000_000, costUsd: 6 }),
      expect.objectContaining({ feature: "chat", runs: 1, calls: 1, costUsd: 3 }),
    ]);
    expect(month.costUsd).toBe(9);
  });

  it("counts Brave searches by feature without giving them a share of the fee", () => {
    const month = monthByFeature([brave(), call({ feature: "find-jobs" })], book, now);
    expect(month.features[0]).toMatchObject({ runs: 1, calls: 1, braveSearches: 1, costUsd: 3 });
    expect(month.unpricedCalls).toBe(0);
  });

  // B
  it("leaves out last month", () => {
    expect(monthByFeature([call({ createdAt: "2026-11-30T23:59:59Z" })], book, now).features).toEqual([]);
  });

  // E
  it("counts calls it can't price instead of treating them as free", () => {
    const month = monthByFeature([call({ model: "mystery" }), call({ inputTokens: null })], book, now);
    expect(month.costUsd).toBeNull();
    expect(month.unpricedCalls).toBe(2);
    expect(month.features[0]).toMatchObject({ costUsd: null, unpricedCalls: 2, unknownUsageCalls: 1 });
  });
});

describe("braveMonth", () => {
  // Z
  it("uses none of the free searches with no records", () => {
    expect(braveMonth([], book, now)).toMatchObject({ searches: 0, freeSearches: 1000, freeUsed: 0, costBeyondCreditUsd: 0, thisAppOnly: true });
  });

  // B
  it("charges nothing up to the monthly credit", () => {
    expect(braveMonth(braves(1000), book, now)).toMatchObject({ freeUsed: 1000, costBeyondCreditUsd: 0 });
  });

  it("charges only the searches past it", () => {
    expect(braveMonth(braves(1200), book, now)).toMatchObject({ searches: 1200, freeUsed: 1000, costBeyondCreditUsd: 1 });
  });

  it("starts the credit again each calendar month", () => {
    expect(braveMonth([brave({ createdAt: "2026-11-30T23:00:00Z" })], book, now).searches).toBe(0);
  });
});

describe("estimateMonth", () => {
  // Z
  it("makes no estimate without history", () => {
    expect(estimateMonth({ records: [], firstRecordedAt: null }, book, now)).toBeNull();
  });

  // O
  it("uses the person's average and frequency, and says how many days that is", () => {
    const records = [call(), call({ runId: "r2", inputTokens: 3_000_000 })];
    const estimate = estimateMonth({ records, firstRecordedAt: "2026-12-20T12:00:00Z" }, book, now);
    expect(estimate).toMatchObject({ basedOnDays: 10, partial: false, monthlyUsd: 36 });
    expect(estimate?.features[0]).toMatchObject({ feature: "score", avgCostPerRunUsd: 6, runsPerMonth: 6, monthlyUsd: 36 });
  });

  // B
  it("never counts more than 30 days", () => {
    const estimate = estimateMonth({ records: [call()], firstRecordedAt: "2026-01-01T00:00:00Z" }, book, now);
    expect(estimate).toMatchObject({ basedOnDays: 30, monthlyUsd: 3 });
  });

  it("estimates Brave searches apart, with the credit taken off the month", () => {
    const estimate = estimateMonth({ records: braves(500), firstRecordedAt: "2026-12-20T12:00:00Z" }, book, now);
    expect(estimate?.brave).toEqual({ searchesPerMonth: 1500, costBeyondCreditUsd: 2.5 });
    expect(estimate?.monthlyUsd).toBe(0);
  });

  // E
  it("says when part of the total can't be priced", () => {
    const records = [call(), call({ runId: "r2", feature: "chat", model: "mystery" })];
    const estimate = estimateMonth({ records, firstRecordedAt: records[0].createdAt }, book, now);
    expect(estimate).toMatchObject({ partial: true, monthlyUsd: 9 });
    expect(estimate?.features[1]).toMatchObject({ avgCostPerRunUsd: null, monthlyUsd: null });
  });
});

describe("compareModels", () => {
  const modelIn = (records: StoredUsage[], id: string) => compareModels(records, book, now).models.find((m) => m.model === id);
  const searched = call({ runId: "s", searchService: "anthropic", webSearches: 100 });

  // Z
  it("gives no cost without usage", () => {
    expect(modelIn([], "claude-sonnet-4-6")?.costUsd).toBeNull();
  });

  // M
  it("prices the same tokens on every listed model and marks the recommended one", () => {
    expect(modelIn([call()], "claude-sonnet-5-6")).toMatchObject({ costUsd: 2, provider: "anthropic" });
    expect(modelIn([call()], "claude-sonnet-4-6")?.recommended).toBe(true);
    expect(modelIn([call()], "gpt-6-luna")?.costUsd).toBeCloseTo(0.2);
  });

  // B
  it("prices each call on its own, so Haiku's long-prompt price applies per request", () => {
    const small = [call({ inputTokens: 60_000 }), call({ inputTokens: 60_000 })];
    expect(modelIn(small, "claude-haiku-5-5")?.costUsd).toBeCloseTo(0.012);
  });

  it("keeps web searches apart from the calls every model can run", () => {
    const records = [call(), searched];
    expect(modelIn(records, "claude-sonnet-4-6")).toMatchObject({ costUsd: 3, webSearchCostUsd: 4 });
    // Past Luna's long-prompt threshold a search answer can't be priced.
    expect(modelIn(records, "gpt-6-luna")?.webSearchCostUsd).toBeNull();
    // 1M prompt tokens is past Luna's long-prompt threshold, so the input rate doubles.
    expect(modelIn(records, "gpt-6-luna")?.costUsd).toBeCloseTo(0.2);
    expect(compareModels(records, book, now)).toMatchObject({ calls: 1, webSearchCalls: 1 });
  });

  it("prices searched calls at each provider's own search price, and gives Gemini none", () => {
    const grokSearch = call({ runId: "g", provider: "grok", model: "grok-4.3", searchService: "grok", inputTokens: 100_000, outputTokens: 0, webSearches: 100 });
    expect(modelIn([grokSearch], "grok-4.3")?.webSearchCostUsd).toBeCloseTo(0.125 + 0.5);
    expect(modelIn([grokSearch], "gpt-6-luna")?.webSearchCostUsd).toBeCloseTo(0.01 + 1);
    expect(modelIn([grokSearch], "gemini-3.5-flash-lite")?.webSearchCostUsd).toBeNull();
  });

  // E
  it("leaves out unknown tokens and Brave fees, and says it is approximate", () => {
    const records = [call({ inputTokens: null }), brave()];
    expect(compareModels(records, book, now)).toMatchObject({ approximate: true, calls: 0, excludedCalls: 1, webSearchCalls: 0 });
  });
});
