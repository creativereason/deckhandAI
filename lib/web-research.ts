// What every "research this on the web" action shares (Find people, company briefs): who searches,
// reading a page safely, what it cost. Brave is used when its key is set, because its results can be
// checked word for word. Otherwise the AI provider searches, and Deckhand reads the pages it names.
import { hasAiKey, resolveAiKey } from "@/lib/ai-key";
import { bundledPriceBook, costOf, loadPriceBook, type PriceBook } from "@/lib/ai-prices";
import { searchWithAnthropic } from "@/lib/anthropic-web-search";
import { plainText } from "@/lib/company-boards-parse";
import { normalizeCompany } from "@/lib/company-history";
import { mayRead } from "@/lib/company-sources";
import type { AppConfig } from "@/lib/config";
import { searchWithGrok } from "@/lib/grok-web-search";
import { pageText } from "@/lib/page-text";
import { aiModel, aiProvider, fetchGenerate, missingKeyMessage } from "@/lib/model";
import { searchWithOpenAi } from "@/lib/openai-web-search";
import { safeFetchText } from "@/lib/safe-fetch";
import { ownSearch, type OwnSearch } from "@/lib/search-source";
import { aiCall, billingProvider, braveSearchCall, type AiFeature, type UsageCall } from "@/lib/usage";
import { startUsageRun, type UsageRun } from "@/lib/usage-recorder";
import { searchWeb } from "@/lib/web-search";

const PAGE_TEXT = 12_000;
const PAGE_BYTES = 2_000_000;
/** Brave's smallest plan allows one search a second. */
const BETWEEN_SEARCHES_MS = 1_100;
const NO_SOURCE = "Deckhand can't search the web with this setup. Add a Brave Search key, or use an Anthropic, OpenAI or Grok key in AI & bots > Setup.";

export interface ResearchDeps {
  hasKey: () => Promise<boolean>;
  apiKey: () => Promise<string>;
  search: typeof searchWeb;
  own: Record<OwnSearch, typeof searchWithAnthropic>;
  generate: typeof fetchGenerate;
  readPage: (url: string) => Promise<string>;
  prices: () => Promise<PriceBook>;
  pause: (ms: number) => Promise<void>;
}

async function readPage(url: string): Promise<string> {
  if (!mayRead(url)) return "";
  try {
    const page = await safeFetchText(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; deckhandAI/1.0)" }, maxBytes: PAGE_BYTES });
    return page.ok ? pageText(page.text, PAGE_TEXT) : "";
  } catch {
    return "";
  }
}

export const researchDeps: ResearchDeps = {
  hasKey: hasAiKey,
  apiKey: resolveAiKey,
  search: searchWeb,
  own: { anthropic: searchWithAnthropic, openai: searchWithOpenAi, grok: searchWithGrok },
  generate: fetchGenerate,
  readPage,
  prices: loadPriceBook,
  pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

export type ResearchSource = "brave" | OwnSearch;

const baseUrlOf = (config: AppConfig) => process.env.AI_BASE_URL || config.ai?.base_url;

export function searchSourceOf(config: AppConfig): ResearchSource | null {
  if (process.env.BRAVE_SEARCH_API_KEY?.trim()) return "brave";
  return ownSearch({ provider: aiProvider(config.ai), model: aiModel(config.ai), baseUrl: baseUrlOf(config) });
}

/** Why nothing can be researched with this setup, or null when it can. */
export async function unavailableReason(config: AppConfig, deps: Pick<ResearchDeps, "hasKey">): Promise<string | null> {
  if (aiProvider(config.ai) !== "ollama" && !(await deps.hasKey())) return missingKeyMessage;
  return searchSourceOf(config) ? null : NO_SOURCE;
}

export function costOfCalls(calls: UsageCall[], book: PriceBook): number | null {
  const costs = calls.map((call) =>
    call.searchService === "brave" ? (call.webSearches * book.searchPrice("brave").per1000) / 1000 : (costOf(call, book)?.usd ?? null));
  return costs.some((cost) => cost === null) ? null : costs.reduce<number>((total, cost) => total + (cost ?? 0), 0);
}

export interface TypicalUse { inputTokens: number; outputTokens: number; braveSearches: number; ownSearches: number }

export function estimateResearch(config: AppConfig, source: ResearchSource, use: TypicalUse): number | null {
  const tokens = { inputTokens: use.inputTokens, outputTokens: use.outputTokens, cachedInputTokens: null, cacheWriteTokens: null };
  const provider = billingProvider(aiProvider(config.ai), baseUrlOf(config));
  const reading = aiCall(provider, aiModel(config.ai), { ...tokens, webSearches: source === "brave" ? 0 : use.ownSearches });
  const searches = source === "brave" ? Array.from({ length: use.braveSearches }, braveSearchCall) : [];
  return costOfCalls([reading, ...searches], bundledPriceBook());
}

/** Keeps a copy of each call, so the person can be told what this research cost. */
export function countedRun(feature: AiFeature): { run: UsageRun; calls: UsageCall[] } {
  const run = startUsageRun(feature);
  const calls: UsageCall[] = [];
  return { calls, run: { record: (call) => { calls.push(call); run.record(call); }, done: () => run.done() } };
}

export const isLinkedIn = (url: string) => /^https?:\/\/(?:[\w-]+\.)*linkedin\.com(?:[/?#]|$)/i.test(url);
export const isWeb = (url: string) => /^https?:\/\//i.test(url) && URL.canParse(url);

export const onSite = (url: string, site: string) => {
  const host = new URL(url).hostname;
  return host === site || host.endsWith(`.${site}`);
};

export const hostHasName = (url: string, company: string) => {
  const words = normalizeCompany(company.replace(/\([^)]*\)/g, " ")).replace(/\s/g, "");
  return words !== "" && new URL(url).hostname.replace(/[^a-z0-9]/gi, "").toLowerCase().includes(words);
};

/** The company's own pages: on the site the person gave, or with the company's name in the address. */
export const isTheirSite = (url: string, { company, site }: { company: string; site: string | null }) =>
  site ? onSite(url, site) : hostHasName(url, company);

export interface FoundPage { url: string; title: string; text: string; /** Which search found it first. */ query: number; published?: string }

interface Searching { deps: Pick<ResearchDeps, "search" | "pause">; run: UsageRun; count?: number }

/** Runs each Brave search in turn. Fails only when every one of them did. */
export async function braveResults(queries: string[], { deps, run, count }: Searching): Promise<FoundPage[]> {
  const found = new Map<string, FoundPage>();
  const errors: string[] = [];
  for (const [index, query] of queries.entries()) {
    if (index > 0) await deps.pause(BETWEEN_SEARCHES_MS);
    const outcome = await deps.search({ query, ...(count && { count }), onBilled: () => run.record(braveSearchCall()) });
    if ("error" in outcome) errors.push(outcome.error);
    else for (const { url, title, snippet, published } of outcome.results) if (isWeb(url) && !found.has(url)) found.set(url, { url, title: plainText(title), text: plainText(snippet), query: index, ...(published && { published }) });
  }
  if (errors.length === queries.length) throw new Error(errors[0]);
  return [...found.values()];
}

/** "https://www.harborline.com/about" and "harborline.com" are both harborline.com. Null: not a website. */
export function companySite(text: string): string | null {
  const address = text.trim().replace(/^(?!https?:\/\/)/i, "https://");
  const host = URL.canParse(address) ? new URL(address).hostname.replace(/^www\./, "") : "";
  return /^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]+$/.test(host) && !isLinkedIn(`https://${host}`) ? host : null;
}

/** An address as a short label: "harborline.com/about". */
export function pageLabel(url: string): string {
  const { hostname, pathname } = new URL(url);
  const label = `${hostname.replace(/^www\./, "")}${pathname.replace(/\/+$/, "")}`;
  return label.length > 60 ? `${label.slice(0, 57)}...` : label;
}
