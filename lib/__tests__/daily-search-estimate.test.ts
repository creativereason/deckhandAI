import { describe, expect, it } from "vitest";
import type { PriceBook } from "@/lib/ai-prices";
import { monthlyDailySearchUsd, type EstimateInput } from "@/lib/daily-search-estimate";
import type { StoredUsage } from "@/lib/usage";

// 1 dollar for every million tokens, in or out; Brave is $5 per 1,000 searches.
const price = { input: 1, output: 1, source: "test", checkedOn: "2030-01-01", freeTier: false };
const book = {
  price: (_: string, model: string) => (model === "unknown" ? null : price),
  searchPrice: () => ({ per1000: 5, monthlyCredit: 5, source: "test", checkedOn: "2030-01-01" }),
} as unknown as PriceBook;

const call = (runId: string, extra: Partial<StoredUsage> = {}): StoredUsage => ({
  createdAt: "2030-03-01T00:00:00Z", runId, feature: "find-jobs", provider: "anthropic", model: "known",
  searchService: null, inputTokens: 100_000, outputTokens: 0, cachedInputTokens: 0, cacheWriteTokens: 0, webSearches: 0, ...extra,
});

const THREE = [call("a"), call("b"), call("c")];

const input = (extra: Partial<EstimateInput> = {}): EstimateInput =>
  ({ records: THREE, book, provider: "anthropic", model: "known", source: "anthropic", passes: 2, ...extra });

describe("monthlyDailySearchUsd", () => {
  // Z — Zero
  it("returns null when there is no history", () => {
    expect(monthlyDailySearchUsd(input({ records: [] }))).toBeNull();
  });

  it("returns null when there are no searches to run", () => {
    expect(monthlyDailySearchUsd(input({ passes: 0 }))).toBeNull();
  });

  // O / M — one run is one search; a month is 22 weekdays of all of them
  it("returns the average search times the searches times 22 weekdays", () => {
    expect(monthlyDailySearchUsd(input())).toBeCloseTo(0.1 * 2 * 22);
  });

  it("returns the total of a run's requests when a run made more than one", () => {
    expect(monthlyDailySearchUsd(input({ records: [...THREE, call("a"), call("b"), call("c")] }))).toBeCloseTo(0.2 * 2 * 22);
  });

  it("ignores other features when averaging", () => {
    const chat = call("d", { feature: "chat", inputTokens: 9_000_000 });
    expect(monthlyDailySearchUsd(input({ records: [...THREE, chat] }))).toBeCloseTo(0.1 * 2 * 22);
  });

  // B — Boundary
  it("returns null when fewer than 3 runs could be priced", () => {
    expect(monthlyDailySearchUsd(input({ records: [call("a"), call("b"), call("c", { model: "unknown" })] }))).toBeNull();
  });

  it("returns null when the model in use has no price", () => {
    expect(monthlyDailySearchUsd(input({ model: "unknown" }))).toBeNull();
  });

  // I — Interface: Brave's fee is not in a request's cost, so it is added per search
  it("adds Brave's fee per search when Brave is the source", () => {
    const records = [...THREE, call("a", { searchService: "brave", inputTokens: null, outputTokens: null, webSearches: 1 })];
    expect(monthlyDailySearchUsd(input({ records, source: "brave" }))).toBeCloseTo((0.1 + 0.005) * 2 * 22);
  });
});
