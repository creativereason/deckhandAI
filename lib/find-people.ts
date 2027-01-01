// Find people: looks for recruiters and leaders at one company, when the person asks. Nothing is
// saved. Brave is used when its key is set, because its results can be checked word for word.
// Otherwise the AI provider searches, and Deckhand reads the pages it names to check them.
// LinkedIn is never fetched: a profile is only ever read as a search result.
import { SEARCHES_PER_QUERY, type searchWithAnthropic } from "@/lib/anthropic-web-search";
import type { AppConfig } from "@/lib/config";
import { checkedPeople } from "@/lib/find-people-check";
import { headlinePeople } from "@/lib/find-people-headlines";
import { parseNamed, peopleQueries, readingPrompt, searchingPrompt, type PeopleQuestion, type Source } from "@/lib/find-people-text";
import type { FindPeopleResult, FindPeopleStatus } from "@/lib/found-people";
import { aiModel } from "@/lib/model";
import type { OwnSearch } from "@/lib/search-source";
import { aiCall } from "@/lib/usage";
import type { UsageRun } from "@/lib/usage-recorder";
import {
  braveResults, costOfCalls, countedRun, estimateResearch, isLinkedIn, isTheirSite, isWeb, researchDeps, searchSourceOf,
  unavailableReason, type ResearchDeps,
} from "@/lib/web-research";

export { companySite } from "@/lib/web-research";

const MAX_PAGES = 4;
/** Local people are a small share of a large company's results, so a search near a place reads more. */
const RESULTS_NEAR = 20;

export class FindPeopleError extends Error {}

export type FindPeopleDeps = ResearchDeps;
export const defaultDeps: FindPeopleDeps = researchDeps;

// Rounded up from real searches. A provider's own search reads whole pages, so it takes more tokens.
const TYPICAL = { brave: { inputTokens: 15_000, outputTokens: 1_500 }, own: { inputTokens: 50_000, outputTokens: 3_000 } };

const estimate = (config: AppConfig, source: "brave" | OwnSearch) =>
  estimateResearch(config, source, { ...TYPICAL[source === "brave" ? "brave" : "own"], braveSearches: 3, ownSearches: SEARCHES_PER_QUERY });

export async function findPeopleStatus(config: AppConfig, deps: Pick<FindPeopleDeps, "hasKey"> = defaultDeps): Promise<FindPeopleStatus> {
  const reason = await unavailableReason(config, deps);
  return reason ? { available: false, reason } : { available: true, estimateUsd: estimate(config, searchSourceOf(config)!) };
}

interface Search { question: PeopleQuestion; config: AppConfig; deps: FindPeopleDeps; run: UsageRun }

async function searchResults({ question, deps, run }: Search): Promise<Source[]> {
  const results = await braveResults(peopleQueries(question), { deps, run, ...(question.near && { count: RESULTS_NEAR }) });
  return results.map(({ url, title, text, query }) => ({ url, title, text, recruiterSearch: query === 0 }));
}

/** The company's own pages are read in full. Anything else is only what the search result says. */
async function withPages(sources: Source[], { question, deps }: Search): Promise<Source[]> {
  const theirs = sources.filter((source) => !isLinkedIn(source.url) && isTheirSite(source.url, question)).slice(0, MAX_PAGES);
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

export async function findPeople(question: PeopleQuestion, config: AppConfig, deps: FindPeopleDeps = defaultDeps): Promise<FindPeopleResult> {
  const status = await findPeopleStatus(config, deps);
  if (!status.available) throw new FindPeopleError(status.reason);
  const source = searchSourceOf(config)!;
  const { run, calls } = countedRun("find-people");
  try {
    const search = { question, config, deps, run };
    const people = source === "brave" ? await throughBrave(search) : await throughProvider(source, search);
    return { people, costUsd: costOfCalls(calls, await deps.prices()) };
  } finally {
    run.done();
  }
}
