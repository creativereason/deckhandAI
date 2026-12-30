// Which models each hosted provider offers, what they cost and when they shut down.
// The facts live in ai-models.json (see docs/updating-ai-models.md). Client-safe: data only.
import catalog from "@/lib/ai-models.json";
import type { SearchService } from "@/lib/usage";

export interface CatalogModel {
  id: string;
  label: string;
  /** USD per 1 million tokens. */
  input: number;
  output: number;
  cacheRead?: number;
  cacheWrite?: number;
  /** Higher prices for a request whose prompt has at least `from` tokens. */
  longPrompt?: { from: number; input: number; output: number; cacheRead?: number; cacheWrite?: number };
  freeTier?: boolean;
  /** The provider's own web search works with this model. */
  webSearch?: boolean;
  note?: string;
  /** Fields this model needs in the request body to work with Deckhand's token limits and tools. */
  request?: Record<string, unknown>;
  /** Room for thinking that can't be turned off and counts against the output limit. */
  extraOutputTokens?: number;
}

interface ProviderCatalog {
  sources: string[];
  default: string;
  models: CatalogModel[];
  retiring: Record<string, { on: string; use: string }>;
}

export interface Retirement { on: string; use: string; retired: boolean }

const PROVIDERS = catalog.providers as unknown as Record<string, ProviderCatalog | undefined>;

export const catalogCheckedOn = catalog.checkedOn;
export const catalogProviders = Object.keys(catalog.providers);

const today = () => new Date().toISOString().slice(0, 10);
const dollars = (n: number) => `$${n.toFixed(2)}`;

export function modelsFor(provider: string): CatalogModel[] {
  return PROVIDERS[provider]?.models ?? [];
}

/** The provider's own pricing page. */
export function pricingSourceFor(provider: string): string {
  return PROVIDERS[provider]?.sources[0] ?? "";
}

export function searchPrice(source: SearchService): { source: string; per1000: number; monthlyCredit: number; checkedOn?: string } {
  return catalog.search[source];
}

export function defaultModelFor(provider: string): string {
  return PROVIDERS[provider]?.default ?? "";
}

export function cheapestModel(provider: string): CatalogModel | undefined {
  return [...modelsFor(provider)].sort((a, b) => a.input + a.output - (b.input + b.output))[0];
}

export function priceLabel(model: CatalogModel): string {
  const price = `${dollars(model.input)} in, ${dollars(model.output)} out per 1M tokens`;
  return model.freeTier ? `Free tier, then ${price}` : price;
}

/** What a web search costs, apart from the tokens the AI uses to read the results. */
export function searchPriceLabel(source: SearchService): string {
  const { per1000, monthlyCredit } = catalog.search[source];
  const rate = `$${per1000} per 1,000 web searches`;
  const free = Math.floor((monthlyCredit / per1000) * 1000);
  return free > 0 ? `${rate}, with about ${free.toLocaleString("en-US")} free each month` : rate;
}

/** When a model shuts down and what to use instead, or undefined if no date is recorded. */
export function retirementOf(model: string, on: string = today()): Retirement | undefined {
  for (const provider of Object.values(PROVIDERS)) {
    const entry = provider?.retiring[model];
    if (entry) return { ...entry, retired: entry.on <= on };
  }
  return undefined;
}

export function requestSettings(model: string): { body: Record<string, unknown>; extraOutputTokens: number } {
  const entry = Object.values(PROVIDERS).flatMap((p) => p?.models ?? []).find((m) => m.id === model);
  return { body: entry?.request ?? {}, extraOutputTokens: entry?.extraOutputTokens ?? 0 };
}

interface Endpoint { provider: string; baseUrl?: string | null }

const isOpenAiItself = ({ provider, baseUrl }: Endpoint) => provider === "openai" && (!baseUrl || baseUrl.includes("api.openai.com"));

/** The output limit and any model-specific fields, ready to spread into a request body. */
export function outputSettings(endpoint: Endpoint, model: string, maxTokens: number): Record<string, unknown> {
  const { body, extraOutputTokens } = requestSettings(model);
  // OpenAI's newer models reject max_tokens; other OpenAI-compatible servers may not know the new name.
  const limitField = isOpenAiItself(endpoint) ? "max_completion_tokens" : "max_tokens";
  return { [limitField]: maxTokens + extraOutputTokens, ...body };
}
