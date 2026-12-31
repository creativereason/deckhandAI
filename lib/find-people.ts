// Find people: looks for recruiters and leaders at one company, when the person asks. Nothing is
// saved. Brave is used when its key is set, because its results can be checked word for word.
// Otherwise the AI provider searches, and Deckhand reads the pages it names to check them.
// LinkedIn is never fetched: a profile is only ever read as a search result.
import { hasAiKey, resolveAiKey } from "@/lib/ai-key";
import { bundledPriceBook, costOf, loadPriceBook, type PriceBook } from "@/lib/ai-prices";
import { searchWithAnthropic, SEARCHES_PER_QUERY } from "@/lib/anthropic-web-search";
import { plainText } from "@/lib/company-boards-parse";
import type { AppConfig } from "@/lib/config";
import { normalizeCompany } from "@/lib/company-history";
import { checkedPeople } from "@/lib/find-people-check";
import { headlinePeople } from "@/lib/find-people-headlines";
import { parseNamed, peopleQueries, readingPrompt, searchingPrompt, type PeopleQuestion, type Source } from "@/lib/find-people-text";
import type { FindPeopleResult, FindPeopleStatus } from "@/lib/found-people";
import { searchWithGrok } from "@/lib/grok-web-search";
import { aiModel, aiProvider, fetchGenerate, missingKeyMessage } from "@/lib/model";
import { searchWithOpenAi } from "@/lib/openai-web-search";
import { safeFetchText } from "@/lib/safe-fetch";
import { ownSearch, type OwnSearch } from "@/lib/search-source";
import { aiCall, billingProvider, braveSearchCall, type UsageCall } from "@/lib/usage";
import { startUsageRun, type UsageRun } from "@/lib/usage-recorder";
import { searchWeb } from "@/lib/web-search";

const MAX_PAGES = 4;
/** Local people are a small share of a large company's results, so a search near a place reads more. */
const RESULTS_NEAR = 20;
const PAGE_TEXT = 12_000;
const PAGE_BYTES = 2_000_000;
/** Brave's smallest plan allows one search a second. */
const BETWEEN_SEARCHES_MS = 1_100;
const NO_SOURCE = "Deckhand can't search the web with this setup. Add a Brave Search key, or use an Anthropic, OpenAI or Grok key in AI & bots > Setup.";

export class FindPeopleError extends Error {}

export interface FindPeopleDeps {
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
  try {
    const page = await safeFetchText(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; deckhandAI/1.0)" }, maxBytes: PAGE_BYTES });
    return page.ok ? plainText(page.text, PAGE_BYTES).slice(0, PAGE_TEXT) : "";
  } catch {
    return "";
  }
}

export const defaultDeps: FindPeopleDeps = {
  hasKey: hasAiKey,
  apiKey: resolveAiKey,
  search: searchWeb,
  own: { anthropic: searchWithAnthropic, openai: searchWithOpenAi, grok: searchWithGrok },
  generate: fetchGenerate,
  readPage,
  prices: loadPriceBook,
  pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

type PeopleSource = "brave" | OwnSearch;

const baseUrlOf = (config: AppConfig) => process.env.AI_BASE_URL || config.ai?.base_url;

function sourceOf(config: AppConfig): PeopleSource | null {
  if (process.env.BRAVE_SEARCH_API_KEY?.trim()) return "brave";
  return ownSearch({ provider: aiProvider(config.ai), model: aiModel(config.ai), baseUrl: baseUrlOf(config) });
}

function costOfCalls(calls: UsageCall[], book: PriceBook): number | null {
  const costs = calls.map((call) =>
    call.searchService === "brave" ? (call.webSearches * book.searchPrice("brave").per1000) / 1000 : (costOf(call, book)?.usd ?? null));
  return costs.some((cost) => cost === null) ? null : costs.reduce<number>((total, cost) => total + (cost ?? 0), 0);
}

// Rounded up from real searches. A provider's own search reads whole pages, so it takes more tokens.
const TYPICAL = { brave: { inputTokens: 15_000, outputTokens: 1_500 }, own: { inputTokens: 50_000, outputTokens: 3_000 } };

function estimate(config: AppConfig, source: PeopleSource): number | null {
  const tokens = { ...TYPICAL[source === "brave" ? "brave" : "own"], cachedInputTokens: null, cacheWriteTokens: null };
  const provider = billingProvider(aiProvider(config.ai), baseUrlOf(config));
  const reading = aiCall(provider, aiModel(config.ai), { ...tokens, webSearches: source === "brave" ? 0 : SEARCHES_PER_QUERY });
  const searches = source === "brave" ? [braveSearchCall(), braveSearchCall(), braveSearchCall()] : [];
  return costOfCalls([reading, ...searches], bundledPriceBook());
}

export async function findPeopleStatus(config: AppConfig, deps: Pick<FindPeopleDeps, "hasKey"> = defaultDeps): Promise<FindPeopleStatus> {
  if (aiProvider(config.ai) !== "ollama" && !(await deps.hasKey())) return { available: false, reason: missingKeyMessage };
  const source = sourceOf(config);
  return source ? { available: true, estimateUsd: estimate(config, source) } : { available: false, reason: NO_SOURCE };
}

const isLinkedIn = (url: string) => /^https?:\/\/(?:[\w-]+\.)*linkedin\.com(?:[/?#]|$)/i.test(url);
const isWeb = (url: string) => /^https?:\/\//i.test(url) && URL.canParse(url);

function hostHas(url: string, words: string): boolean {
  return new URL(url).hostname.replace(/[^a-z0-9]/gi, "").toLowerCase().includes(words);
}

/** The company's own pages: on the site the person gave, or with the company's name in the address. */
function isTheirs(url: string, { company, site }: PeopleQuestion): boolean {
  if (site) return new URL(url).hostname === site || new URL(url).hostname.endsWith(`.${site}`);
  const words = normalizeCompany(company.replace(/\([^)]*\)/g, " ")).replace(/\s/g, "");
  return words !== "" && hostHas(url, words);
}

interface Search { question: PeopleQuestion; config: AppConfig; deps: FindPeopleDeps; run: UsageRun }

async function searchResults({ question, deps, run }: Search): Promise<Source[]> {
  const found = new Map<string, Source>();
  const errors: string[] = [];
  const queries = peopleQueries(question);
  for (const [index, query] of queries.entries()) {
    if (index > 0) await deps.pause(BETWEEN_SEARCHES_MS);
    const outcome = await deps.search({ query, ...(question.near && { count: RESULTS_NEAR }), onBilled: () => run.record(braveSearchCall()) });
    if ("error" in outcome) errors.push(outcome.error);
    else for (const { url, title, snippet } of outcome.results) if (isWeb(url) && !found.has(url)) found.set(url, { url, title: plainText(title), text: plainText(snippet), recruiterSearch: index === 0 });
  }
  if (errors.length === queries.length) throw new Error(errors[0]);
  return [...found.values()];
}

/** The company's own pages are read in full. Anything else is only what the search result says. */
async function withPages(sources: Source[], { question, deps }: Search): Promise<Source[]> {
  const theirs = sources.filter((source) => !isLinkedIn(source.url) && isTheirs(source.url, question)).slice(0, MAX_PAGES);
  const pages = new Map(await Promise.all(theirs.map(async ({ url }) => [url, await deps.readPage(url)] as const)));
  return sources.map((source) => ({ ...source, text: [source.text, pages.get(source.url)].filter(Boolean).join("\n") }));
}

async function throughBrave(search: Search) {
  const { question, config, deps, run } = search;
  const sources = await withPages(await searchResults(search), search);
  if (!sources.length) return [];
  const answer = await deps.generate(config.ai ?? {}, [{ role: "user", content: readingPrompt(question, sources) }], { feature: "find-people", run, maxTokens: 4096 });
  return checkedPeople([...parseNamed(answer), ...headlinePeople(sources, question.company)], sources, question);
}

/** The AI's word isn't enough: each page it names is read, and a profile must be among its results. */
async function throughProvider(source: OwnSearch, { question, config, deps, run }: Search) {
  const model = aiModel(config.ai);
  const onUsage: NonNullable<Parameters<typeof searchWithAnthropic>[0]["onUsage"]> = (usage) => run.record(aiCall(source, model, usage));
  const answer = await deps.own[source]({ apiKey: await deps.apiKey(), model, prompt: searchingPrompt(question), onUsage });
  const named = parseNamed(answer.text);
  if (!named.length && answer.error) throw new Error(answer.error);
  const pages = [...new Set(named.map((person) => person.source))].filter((url) => isWeb(url) && !isLinkedIn(url)).slice(0, MAX_PAGES);
  const read = await Promise.all(pages.map(async (url) => ({ url, title: "", text: await deps.readPage(url) })));
  const profiles = (answer.results ?? []).filter(({ url }) => isLinkedIn(url)).map(({ url, title }) => ({ url, title, text: "" }));
  return checkedPeople(named, [...read, ...profiles], question);
}

/** Keeps a copy of each call, so the person can be told what this search cost. */
function countedRun(): { run: UsageRun; calls: UsageCall[] } {
  const run = startUsageRun("find-people");
  const calls: UsageCall[] = [];
  return { calls, run: { record: (call) => { calls.push(call); run.record(call); }, done: () => run.done() } };
}

export async function findPeople(question: PeopleQuestion, config: AppConfig, deps: FindPeopleDeps = defaultDeps): Promise<FindPeopleResult> {
  const status = await findPeopleStatus(config, deps);
  if (!status.available) throw new FindPeopleError(status.reason);
  const source = sourceOf(config)!;
  const { run, calls } = countedRun();
  try {
    const search = { question, config, deps, run };
    const people = source === "brave" ? await throughBrave(search) : await throughProvider(source, search);
    return { people, costUsd: costOfCalls(calls, await deps.prices()) };
  } finally {
    run.done();
  }
}

/** "https://www.harborline.com/about" and "harborline.com" are both harborline.com. Null: not a website. */
export function companySite(text: string): string | null {
  const address = text.trim().replace(/^(?!https?:\/\/)/i, "https://");
  const host = URL.canParse(address) ? new URL(address).hostname.replace(/^www\./, "") : "";
  return /^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]+$/.test(host) && !isLinkedIn(`https://${host}`) ? host : null;
}
