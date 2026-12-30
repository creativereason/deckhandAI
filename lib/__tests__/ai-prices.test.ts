import { beforeEach, describe, expect, it, vi } from "vitest";
import { bundledPriceBook, costOf, loadPriceBook, OPENROUTER_MODELS_URL, resetPriceCache } from "@/lib/ai-prices";
import type { UsageRecord } from "@/lib/usage";

const call = (over: Partial<UsageRecord> = {}): UsageRecord => ({
  runId: "r1", feature: "score", provider: "anthropic", model: "claude-sonnet-4-6", searchService: null,
  inputTokens: 1_000_000, outputTokens: 1_000_000, cachedInputTokens: null, cacheWriteTokens: null, webSearches: 0,
  ...over,
});
const book = bundledPriceBook();
const usd = (over: Partial<UsageRecord>) => costOf(call(over), book)?.usd ?? null;

describe("costOf", () => {
  // Z
  it("gives no price when tokens are unknown", () => {
    expect(usd({ inputTokens: null })).toBeNull();
    expect(usd({ outputTokens: null })).toBeNull();
  });

  // O
  it("prices input and output tokens, with the source and date checked", () => {
    const cost = costOf(call(), book);
    expect(cost?.usd).toBeCloseTo(18);
    expect(cost?.source).toContain("claude.com");
    expect(cost?.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  // M
  it("prices cache writes as ordinary input when the provider has no separate price", () => {
    expect(usd({ provider: "grok", model: "grok-4.3", inputTokens: 100_000, cacheWriteTokens: 50_000, outputTokens: 0 })).toBeCloseTo(0.125);
  });

  it("prices cache reads, cache writes and Anthropic web searches", () => {
    expect(usd({ inputTokens: 3_000_000, cachedInputTokens: 1_000_000, cacheWriteTokens: 1_000_000, outputTokens: 0, webSearches: 100, searchService: "anthropic" })).toBeCloseTo(3 + 0.3 + 3.75 + 1);
  });

  it("gives a Brave search no price of its own, since the free credit is monthly", () => {
    expect(usd({ provider: null, model: null, inputTokens: null, outputTokens: null, webSearches: 1, searchService: "brave" })).toBeNull();
  });

  // B
  it("uses Haiku 5.5's higher price only over 100,000 prompt tokens", () => {
    const haiku = { model: "claude-haiku-5-5", outputTokens: 0 };
    expect(usd({ ...haiku, inputTokens: 100_000 })).toBeCloseTo(0.01);
    expect(usd({ ...haiku, inputTokens: 100_001 })).toBeCloseTo(0.0500005);
  });

  it("gives no price when a search answer's summed tokens could be either Haiku tier", () => {
    expect(usd({ model: "claude-haiku-5-5", inputTokens: 150_000, webSearches: 2, searchService: "anthropic" })).toBeNull();
  });

  it("charges nothing for Ollama, even with unknown tokens", () => {
    expect(costOf(call({ provider: "ollama", model: "llama3", inputTokens: null }), book)).toMatchObject({ usd: 0, noCharge: true });
  });

  // E
  it("gives no price for unknown or custom models", () => {
    expect(usd({ model: "claude-mystery-9" })).toBeNull();
    expect(usd({ provider: "custom", model: "claude-sonnet-4-6" })).toBeNull();
  });
});

describe("loadPriceBook", () => {
  const now = new Date("2026-12-30T12:00:00Z");
  const remote = (data: unknown[]) => vi.fn(async () => new Response(JSON.stringify({ data })));
  const sonnet = (prompt: string, completion: string, id = "anthropic/claude-sonnet-4.6") => ({ id, pricing: { prompt, completion } });
  const priceFrom = async (fetchImpl: typeof fetch) => (await loadPriceBook({ fetchImpl, now })).price("anthropic", "claude-sonnet-4-6");

  beforeEach(resetPriceCache);

  // Z
  it("keeps the bundled price when the model is missing", async () => {
    expect(await priceFrom(remote([]))).toMatchObject({ input: 3, output: 15 });
  });

  // O
  it("takes a refreshed price and dates it", async () => {
    expect(await priceFrom(remote([sonnet("0.000004", "0.00002")]))).toMatchObject({ input: 4, output: 20, source: OPENROUTER_MODELS_URL, checkedOn: "2026-12-30" });
  });

  // B
  it("ignores variants with a colon suffix", async () => {
    expect(await priceFrom(remote([sonnet("0.000001", "0.000002", "anthropic/claude-sonnet-4.6:beta")]))).toMatchObject({ input: 3 });
  });

  it("ignores a price over 10 times different from the bundled one", async () => {
    expect(await priceFrom(remote([sonnet("0.000031", "0.000015")]))).toMatchObject({ input: 3 });
  });

  it("fetches at most once a day", async () => {
    const fetchImpl = remote([]);
    await loadPriceBook({ fetchImpl, now });
    await loadPriceBook({ fetchImpl, now: new Date("2026-12-31T11:00:00Z") });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await loadPriceBook({ fetchImpl, now: new Date("2026-12-31T13:00:00Z") });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  // I
  it("sends nothing about the user or app", async () => {
    const fetchImpl = remote([]);
    await loadPriceBook({ fetchImpl, now });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(OPENROUTER_MODELS_URL);
    expect(Object.keys(init)).toEqual(["signal"]);
  });

  // E
  it.each([
    ["the fetch fails", vi.fn().mockRejectedValue(new Error("offline"))],
    ["the answer is an error", vi.fn(async () => new Response("no", { status: 500 }))],
    ["the answer is the wrong shape", vi.fn(async () => new Response(JSON.stringify({ nope: true })))],
    ["a price is not a number", remote([sonnet("free", "-1")])],
  ])("keeps the bundled price when %s", async (_why, fetchImpl) => {
    expect(await priceFrom(fetchImpl as unknown as typeof fetch)).toMatchObject({ input: 3, output: 15 });
  });
});

describe("search prices by provider", () => {
  const searches = { inputTokens: 0, outputTokens: 0, webSearches: 100 };

  it("prices OpenAI's searches at $10 and Grok's at $5 per 1,000", () => {
    expect(usd({ ...searches, provider: "openai", model: "gpt-6-luna", searchService: "openai" })).toBeCloseTo(1);
    expect(usd({ ...searches, provider: "grok", model: "grok-4.3", searchService: "grok" })).toBeCloseTo(0.5);
  });

  it("shows the date each search price was checked", () => {
    expect(book.searchPrice("openai")).toEqual({ per1000: 10, monthlyCredit: 0, source: "https://developers.openai.com/api/docs/pricing", checkedOn: "2026-12-30" });
  });
});
