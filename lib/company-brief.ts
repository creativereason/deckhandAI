// Company brief: what a company does, its stage, size, layoffs, news and open roles, when the person
// asks. The same sources as Find people. LinkedIn is never fetched.
import { isTrusted, mayRead } from "@/lib/company-sources";
import type { AppConfig } from "@/lib/config";
import { SEARCHES_PER_QUERY, type searchWithAnthropic } from "@/lib/anthropic-web-search";
import { fetchPostings } from "@/lib/company-boards-fetch";
import { checkedBrief } from "@/lib/company-brief-check";
import { namesCompany } from "@/lib/company-brief-match";
import { openRolesFor } from "@/lib/company-brief-roles";
import { anchorSite } from "@/lib/company-brief-site";
import { briefQueries, parseBriefAnswer, readingPrompt, searchingPrompt, type BriefQuestion, type BriefSource } from "@/lib/company-brief-text";
import type { BriefStatus, CompanyBrief } from "@/lib/company-brief-types";
import { aiModel } from "@/lib/model";
import type { OwnSearch } from "@/lib/search-source";
import { aiCall } from "@/lib/usage";
import type { UsageRun } from "@/lib/usage-recorder";
import {
  braveResults, costOfCalls, countedRun, estimateResearch, isLinkedIn, isTheirSite, isWeb, researchDeps, searchSourceOf,
  unavailableReason, type FoundPage, type ResearchDeps, type ResearchSource,
} from "@/lib/web-research";

// Many sites refuse to be read, so more are tried than are used.
const MAX_TRIED = 14;
const MAX_PAGES = 7;
const MAX_SOURCES = 30;
/** The most Brave gives for the price of one search. */
const RESULTS = 20;
const MAX_NAMED_PAGES = 8;
const FAILED = "The AI's answer couldn't be read.";

export class CompanyBriefError extends Error {}

export type CompanyBriefDeps = ResearchDeps & { postings: typeof fetchPostings };
export const defaultDeps: CompanyBriefDeps = { ...researchDeps, postings: fetchPostings };

export interface BriefInput { company: string; role: string; jobUrl: string; site: string | null; summary?: string }

const TYPICAL = { brave: { inputTokens: 20_000, outputTokens: 1_500 }, own: { inputTokens: 50_000, outputTokens: 3_000 } };

const estimate = (config: AppConfig, source: ResearchSource) =>
  estimateResearch(config, source, { ...TYPICAL[source === "brave" ? "brave" : "own"], braveSearches: 5, ownSearches: SEARCHES_PER_QUERY });

export async function companyBriefStatus(config: AppConfig, deps: Pick<CompanyBriefDeps, "hasKey"> = defaultDeps): Promise<BriefStatus> {
  const reason = await unavailableReason(config, deps);
  return reason ? { available: false, reason } : { available: true, estimateUsd: estimate(config, searchSourceOf(config)!) };
}

interface Research { question: BriefQuestion; config: AppConfig; deps: CompanyBriefDeps; run: UsageRun }
interface Read { raw: string; sources: BriefSource[] }

/** A LinkedIn profile is about a person, so it is no source for the company. */
const isProfile = (url: string) => isLinkedIn(url) && /\/in\//i.test(url);

/** The best result of each search, then the second best of each, so one search can't crowd out the rest. */
function inTurn(found: FoundPage[]): FoundPage[] {
  const ranks = new Map<number, number>();
  const ranked = found.map((page) => {
    const rank = ranks.get(page.query) ?? 0;
    ranks.set(page.query, rank + 1);
    return { page, rank };
  });
  return ranked.sort((a, b) => a.rank - b.rank || a.page.query - b.page.query).map(({ page }) => page);
}

/** The company's own pages first, then the rest, are read in full where they allow it. Results about others are left out. */
async function withPages(found: BriefSource[], { question, deps }: Research): Promise<BriefSource[]> {
  const theirs = (source: BriefSource) => Number(isTheirSite(source.url, question));
  const chosen = found.filter(({ url }) => !isLinkedIn(url) && mayRead(url)).sort((a, b) => theirs(b) - theirs(a)).slice(0, MAX_TRIED);
  const read = await Promise.all(chosen.map(async ({ url }) => [url, await deps.readPage(url)] as const));
  const pages = new Map(read.filter(([, text]) => text).slice(0, MAX_PAGES));
  return found.map((source) => ({ ...source, text: [source.text, pages.get(source.url)].filter(Boolean).join("\n") }))
    .filter((source) => theirs(source) || namesCompany(`${source.title}\n${source.text}`, question.company)).slice(0, MAX_SOURCES);
}

async function homePage({ question, deps }: Research): Promise<BriefSource[]> {
  if (!question.site) return [];
  const url = `https://${question.site}`;
  const text = await deps.readPage(url);
  return text ? [{ url, title: "", text }] : [];
}

async function throughBrave(research: Research): Promise<Read> {
  const { question, config, deps, run } = research;
  const results = await braveResults(briefQueries(question), { deps, run, count: RESULTS });
  const found = inTurn(results).filter(({ url }) => !isProfile(url) && isTrusted(url))
    .map(({ url, title, text, published }) => ({ url, title, text: published ? `Page dated ${published}.\n${text}` : text }));
  const sources = [...(await homePage(research)), ...(await withPages(found, research))];
  if (!sources.length) return { raw: "{}", sources };
  const raw = await deps.generate(config.ai ?? {}, [{ role: "user", content: readingPrompt(question, sources) }], { feature: "company-brief", run, maxTokens: 4096 });
  return { raw, sources };
}

function namedIn(raw: string): string[] {
  const answer = parseBriefAnswer(raw);
  if (!answer) return [];
  const claims = [answer.stage, ...answer.size, answer.layoffs, ...answer.news].flatMap((claim) => claim?.source ?? []);
  return [...new Set([...(answer.about?.sources ?? []), ...claims])].filter((url) => isWeb(url) && !isLinkedIn(url)).slice(0, MAX_NAMED_PAGES);
}

/** The AI's word isn't enough: each page it names is read here. */
async function throughProvider(source: OwnSearch, research: Research): Promise<Read> {
  const { question, config, deps, run } = research;
  const model = aiModel(config.ai);
  const onUsage: NonNullable<Parameters<typeof searchWithAnthropic>[0]["onUsage"]> = (usage) => run.record(aiCall(source, model, usage));
  const answer = await deps.own[source]({ apiKey: await deps.apiKey(), model, prompt: searchingPrompt(question), onUsage });
  if (!parseBriefAnswer(answer.text) && answer.error) throw new Error(answer.error);
  const titles = new Map((answer.results ?? []).map(({ url, title }) => [url, title]));
  const sources = await Promise.all(namedIn(answer.text).map(async (url) => {
    const text = await deps.readPage(url);
    // A page that couldn't be read is no source, whatever the search called it.
    return { url, title: text ? (titles.get(url) ?? "") : "", text };
  }));
  return { raw: answer.text, sources };
}

const careersPage = (sources: BriefSource[], question: BriefQuestion): string | null =>
  sources.find(({ url }) => !isLinkedIn(url) && isTheirSite(url, question) && /\/(?:careers?|jobs)\b|^https?:\/\/(?:careers|jobs)\./i.test(url))?.url ?? null;

async function briefFrom({ raw, sources }: Read, input: BriefInput, research: Research): Promise<CompanyBrief> {
  const answer = parseBriefAnswer(raw);
  if (!answer) throw new Error(FAILED);
  const { openRoles, careersUrl } = await openRolesFor(input, research.config, research.deps.postings);
  return { ...checkedBrief(answer, sources, research.question), openRoles, careersUrl: careersUrl ?? careersPage(sources, research.question) };
}

export async function researchCompany(input: BriefInput, config: AppConfig, deps: CompanyBriefDeps = defaultDeps) {
  const reason = await unavailableReason(config, deps);
  if (reason) throw new CompanyBriefError(reason);
  const source = searchSourceOf(config)!;
  const site = anchorSite(input);
  const { run, calls } = countedRun("company-brief");
  try {
    const research = { question: { company: input.company, role: input.role, site, summary: input.summary }, config, deps, run };
    const read = source === "brave" ? await throughBrave(research) : await throughProvider(source, research);
    const brief = await briefFrom(read, input, research);
    return { brief, site: site ?? "", costUsd: costOfCalls(calls, await deps.prices()) };
  } finally {
    run.done();
  }
}
