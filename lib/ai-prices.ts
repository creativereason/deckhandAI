// What a request cost. Prices come from the bundled ai-models.json, refreshed at most once a day
// from OpenRouter's public model list. An unknown or custom model has no price, never a guess.
import { z } from "zod";
import {
  catalogCheckedOn, catalogProviders, modelsFor, pricingSourceFor, searchPrice as bundledSearchPrice, type CatalogModel,
} from "@/lib/ai-models";
import type { SearchService, UsageCall } from "@/lib/usage";

export const OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models";
const DAY_MS = 86_400_000;
const TIMEOUT_MS = 3000;
// A refreshed price this far from the bundled one is more likely a mistake than a change.
const MAX_RATIO = 10;

/** USD per 1 million tokens. */
export interface TokenRates { input: number; output: number; cacheRead?: number; cacheWrite?: number }

export interface ModelPrice extends TokenRates {
  longPrompt?: TokenRates & { from: number };
  freeTier: boolean;
  source: string;
  checkedOn: string;
}

export interface SearchPrice { per1000: number; monthlyCredit: number; source: string; checkedOn: string }

export interface PriceBook {
  price(provider: string, model: string): ModelPrice | null;
  searchPrice(service: SearchService): SearchPrice;
}

export interface Cost { usd: number; source: string; checkedOn: string; noCharge?: boolean }

const Price = z.string().transform(Number).pipe(z.number().nonnegative().finite());
const RemoteRates = z.object({
  prompt: Price,
  completion: Price,
  input_cache_read: Price.optional(),
  input_cache_write: Price.optional(),
});
const RemoteModel = z.object({
  id: z.string(),
  pricing: RemoteRates.extend({ overrides: z.array(RemoteRates.extend({ min_prompt_tokens: z.number() })).optional() }),
});
const RemoteList = z.object({ data: z.array(z.unknown()) });

type Overlay = Map<string, ModelPrice>;

const ROUTER_PROVIDERS: Record<string, string> = { anthropic: "anthropic", openai: "openai", google: "gemini", "x-ai": "grok" };

// Their ids write versions with dots ("claude-sonnet-4.6"); Anthropic's use dashes.
const keyOf = (provider: string, model: string) => `${provider}/${model.replace(/\./g, "-")}`;

function bundledPrice(provider: string, model: CatalogModel): ModelPrice {
  const { input, output, cacheRead, cacheWrite, longPrompt, freeTier = false } = model;
  return { input, output, cacheRead, cacheWrite, longPrompt, freeTier, source: pricingSourceFor(provider), checkedOn: catalogCheckedOn };
}

function bundledPrices(): Map<string, ModelPrice> {
  return new Map(catalogProviders.flatMap((provider) =>
    modelsFor(provider).map((model) => [keyOf(provider, model.id), bundledPrice(provider, model)] as const)));
}

// Per token to per million, rounded to drop floating point noise.
const perMillion = (perToken: number) => Math.round(perToken * 1e12) / 1e6;

function ratesOf(remote: z.infer<typeof RemoteRates>, bundled: TokenRates): TokenRates {
  const or = (value: number | undefined, fallback: number | undefined) => (value === undefined ? fallback : perMillion(value));
  return {
    input: perMillion(remote.prompt),
    output: perMillion(remote.completion),
    cacheRead: or(remote.input_cache_read, bundled.cacheRead),
    cacheWrite: or(remote.input_cache_write, bundled.cacheWrite),
  };
}

function plausible(fresh: TokenRates, bundled: TokenRates): boolean {
  return (["input", "output", "cacheRead", "cacheWrite"] as const).every((field) => {
    const [now, before] = [fresh[field], bundled[field]];
    return now === undefined || before === undefined || (now <= before * MAX_RATIO && now >= before / MAX_RATIO);
  });
}

// The threshold stays the bundled one, which is written from the provider's own wording.
function refreshed(remote: z.infer<typeof RemoteModel>["pricing"], bundled: ModelPrice, checkedOn: string): ModelPrice | null {
  const base = ratesOf(remote, bundled);
  if (!plausible(base, bundled)) return null;
  const tier = remote.overrides?.[0];
  const long = bundled.longPrompt && tier ? { ...ratesOf(tier, bundled.longPrompt), from: bundled.longPrompt.from } : bundled.longPrompt;
  if (long && bundled.longPrompt && !plausible(long, bundled.longPrompt)) return null;
  return { ...bundled, ...base, longPrompt: long, source: OPENROUTER_MODELS_URL, checkedOn };
}

function overlayFrom(list: unknown[], checkedOn: string): Overlay {
  const bundled = bundledPrices();
  const overlay: Overlay = new Map();
  for (const entry of list) {
    const model = RemoteModel.safeParse(entry);
    // A ":" marks a variant, such as a free or beta route, with its own price.
    if (!model.success || model.data.id.includes(":")) continue;
    const [vendor, ...name] = model.data.id.split("/");
    const key = keyOf(ROUTER_PROVIDERS[vendor] ?? "", name.join("/"));
    const known = bundled.get(key);
    const price = known && refreshed(model.data.pricing, known, checkedOn);
    if (price) overlay.set(key, price);
  }
  return overlay;
}

// Sends nothing but the request itself: no key and nothing about the user or app.
async function fetchOverlay(fetchImpl: typeof fetch, checkedOn: string): Promise<Overlay> {
  try {
    const res = await fetchImpl(OPENROUTER_MODELS_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return new Map();
    const list = RemoteList.safeParse(await res.json());
    return list.success ? overlayFrom(list.data.data, checkedOn) : new Map();
  } catch {
    return new Map();
  }
}

function priceBook(overlay: Overlay): PriceBook {
  const bundled = bundledPrices();
  return {
    price: (provider, model) => {
      // Looked up by the exact id, so a look-alike such as "claude-sonnet-4.6" isn't priced.
      if (!modelsFor(provider).some((m) => m.id === model)) return null;
      return overlay.get(keyOf(provider, model)) ?? bundled.get(keyOf(provider, model)) ?? null;
    },
    searchPrice: (service) => {
      const { source, per1000, monthlyCredit, checkedOn = catalogCheckedOn } = bundledSearchPrice(service);
      return { source, per1000, monthlyCredit, checkedOn };
    },
  };
}

export function bundledPriceBook(): PriceBook {
  return priceBook(new Map());
}

let cache: { at: number; overlay: Promise<Overlay> } | undefined;

export function resetPriceCache(): void {
  cache = undefined;
}

/** Bundled prices with today's refresh on top. One try a day per server instance, failures included. */
export async function loadPriceBook({ fetchImpl = fetch, now = new Date() }: { fetchImpl?: typeof fetch; now?: Date } = {}): Promise<PriceBook> {
  if (!cache || now.getTime() - cache.at >= DAY_MS) {
    cache = { at: now.getTime(), overlay: fetchOverlay(fetchImpl, now.toISOString().slice(0, 10)) };
  }
  return priceBook(await cache.overlay);
}

// A search answer's tokens are summed over several reads of the prompt, so above the threshold
// there's no telling which rate each was billed at.
function ratesFor(call: UsageCall, price: ModelPrice): TokenRates | null {
  if (!price.longPrompt || (call.inputTokens ?? 0) < price.longPrompt.from) return price;
  return call.webSearches > 0 ? null : price.longPrompt;
}

// A provider with no price for writing to the cache bills those tokens as ordinary input.
/** The token cost at one model's price, or null when it can't be worked out. */
export function tokenCost(call: UsageCall, price: ModelPrice): number | null {
  const { inputTokens: input, outputTokens: output } = call;
  const rates = ratesFor(call, price);
  if (input === null || output === null || !rates) return null;
  const read = call.cachedInputTokens ?? 0;
  const write = call.cacheWriteTokens ?? 0;
  if (read > 0 && rates.cacheRead === undefined) return null;
  const millionths = (input - read - write) * rates.input + read * (rates.cacheRead ?? 0)
    + write * (rates.cacheWrite ?? rates.input) + output * rates.output;
  return millionths / 1e6;
}

/**
 * What one AI request cost, web search fees included. A Brave search returns null here: its free
 * credit is monthly, so it is priced over the month (lib/usage-summary.ts).
 */
export function costOf(call: UsageCall, book: PriceBook): Cost | null {
  if (call.provider === "ollama") return { usd: 0, source: "Runs on your own computer", checkedOn: catalogCheckedOn, noCharge: true };
  if (!call.provider || !call.model) return null;
  const price = book.price(call.provider, call.model);
  const tokens = price && tokenCost(call, price);
  if (!price || tokens === null) return null;
  const searches = (call.webSearches * book.searchPrice(call.searchService ?? "anthropic").per1000) / 1000;
  return { usd: tokens + searches, source: price.source, checkedOn: price.checkedOn };
}
