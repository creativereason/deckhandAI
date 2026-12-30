// "Find jobs" without a browser: run one saved or generated search, have the AI pick out real
// openings, and add the new ones to the inbox. One search per call keeps each request well inside
// a serverless time limit; the client walks through them and shows progress.
import type { AiConfig, AppConfig } from "@/lib/config";
import { readConfig } from "@/lib/config-repository";
import { hasAiKey, resolveAiKey } from "@/lib/ai-key";
import { searchWithAnthropic, SEARCHES_PER_QUERY } from "@/lib/anthropic-web-search";
import { searchWithGrok } from "@/lib/grok-web-search";
import { searchWithOpenAi } from "@/lib/openai-web-search";
import { bestMatch, cleanJobUrl, listingKeys } from "@/lib/listing-match";
import { extractionPrompt, parseFoundJobs, type FoundJob } from "@/lib/job-search-extract";
import { buildSearchPasses, type SearchPass } from "@/lib/job-search-queries";
import type { JobRepository } from "@/lib/job-repository";
import { jobRepository } from "@/lib/jobs-repository";
import type { PendingJob } from "@/lib/jobs";
import { aiModel, aiProvider, fetchGenerate, missingKeyMessage } from "@/lib/model";
import { aiCall, braveSearchCall } from "@/lib/usage";
import { startUsageRun, type UsageRun } from "@/lib/usage-recorder";
import { chooseSearchSource, modelToPick, type OwnSearch, type SearchAi, type SearchSource } from "@/lib/search-source";
import { searchWeb, type WebSearchOutcome } from "@/lib/web-search";

type Env = Record<string, string | undefined>;

export interface JobSearchPlan {
  source: SearchSource | null;
  provider: string;
  needsKey: boolean;
  searchesPerQuery: number;
  /** The label of a model to switch to, when the chosen one can't search. */
  pickModel?: string;
  passes: SearchPass[];
  /** For the bot prompt the page suggests. */
  titles: string[];
}

export interface JobSearchStep {
  query: string;
  index: number;
  total: number;
  next: number | null;
  found: number;
  added: number;
  searches: number;
  tokens?: number;
  error?: string;
}

export const NO_SOURCE_MESSAGE =
  "Deckhand can't search with this AI provider yet. Use an Anthropic, OpenAI or Grok key in AI & bots > Setup, set BRAVE_SEARCH_API_KEY, or let your own bot add jobs over MCP.";
export const NO_SEARCHES_MESSAGE = "Add target titles under Settings > Job preferences so Deckhand knows what to search for.";

export class JobSearchUnavailableError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

const KEYLESS = new Set(["ollama", "custom"]);

function searchAi(config: AppConfig, env: Env): SearchAi {
  return { provider: aiProvider(config.ai), model: aiModel(config.ai), baseUrl: env.AI_BASE_URL || config.ai?.base_url };
}

export function searchSource(config: AppConfig, env: Env = process.env): SearchSource | null {
  const braveSearch = Boolean(env.BRAVE_SEARCH_API_KEY?.trim());
  return chooseSearchSource({ ...searchAi(config, env), braveSearch, preferred: config.search_source });
}

function searchesPerQueryOf(source: SearchSource | null): number {
  if (!source) return 0;
  return source === "brave" ? 1 : SEARCHES_PER_QUERY;
}

function noSourceMessage(pickModel?: string): string {
  if (!pickModel) return NO_SOURCE_MESSAGE;
  return `The model you chose can't search the web from Deckhand. Pick ${pickModel} in AI & bots > Setup, or set BRAVE_SEARCH_API_KEY.`;
}

export async function jobSearchPlan(config: AppConfig, deps: Pick<JobSearchDeps, "env" | "hasKey"> = defaultDeps()): Promise<JobSearchPlan> {
  const provider = aiProvider(config.ai);
  const source = searchSource(config, deps.env);
  const needsKey = !KEYLESS.has(provider) && !(await deps.hasKey());
  const searchesPerQuery = searchesPerQueryOf(source);
  const pickModel = source ? undefined : modelToPick(searchAi(config, deps.env));
  const titles = (config.preferences?.titles ?? []).map((t) => t.trim()).filter(Boolean);
  return { source, provider, needsKey, searchesPerQuery, passes: buildSearchPasses(config), titles, ...(pickModel ? { pickModel } : {}) };
}

export interface JobSearchDeps {
  env: Env;
  readConfig: () => Promise<AppConfig>;
  repository: () => JobRepository;
  hasKey: () => Promise<boolean>;
  apiKey: () => Promise<string>;
  searchAnthropic: typeof searchWithAnthropic;
  searchOpenAi: typeof searchWithAnthropic;
  searchGrok: typeof searchWithAnthropic;
  searchBrave: (query: string, onBilled: () => void) => Promise<WebSearchOutcome>;
  generate: (ai: AiConfig, prompt: string, run: UsageRun) => Promise<string>;
  today: () => string;
}

export function defaultDeps(): JobSearchDeps {
  return {
    env: process.env,
    readConfig,
    repository: () => jobRepository("job-search"),
    hasKey: hasAiKey,
    apiKey: resolveAiKey,
    searchAnthropic: searchWithAnthropic,
    searchOpenAi: searchWithOpenAi,
    searchGrok: searchWithGrok,
    searchBrave: (query, onBilled) => searchWeb({ query, onBilled }),
    generate: (ai, prompt, run) => fetchGenerate(ai, [{ role: "user", content: prompt }], { feature: "find-jobs", run, maxTokens: 4096 }),
    today: () => new Date().toISOString().slice(0, 10),
  };
}

interface PassOutcome { jobs: FoundJob[]; searches: number; tokens?: number; error?: string }

interface Pass { pass: SearchPass; config: AppConfig; deps: JobSearchDeps; run: UsageRun }

const OWN_SEARCHES = { anthropic: "searchAnthropic", openai: "searchOpenAi", grok: "searchGrok" } as const;

// OpenAI and Grok add tracking codes such as utm_source to links, which would hide a repeat.
const untracked = (jobs: FoundJob[]) => jobs.map((job) => ({ ...job, url: cleanJobUrl(job.url) }));

/** The AI provider searches and reads the pages itself. */
async function ownSearchPass(source: OwnSearch, { pass, config, deps, run }: Pass): Promise<PassOutcome> {
  const apiKey = await deps.apiKey();
  if (!apiKey) return { jobs: [], searches: 0, error: missingKeyMessage };
  const prompt = extractionPrompt({ prefs: config.preferences, query: pass.query });
  const allowedDomains = pass.domain ? [pass.domain] : undefined;
  const model = aiModel(config.ai);
  const onUsage: Parameters<typeof deps.searchAnthropic>[0]["onUsage"] = (usage) => run.record(aiCall(source, model, usage));
  const answer = await deps[OWN_SEARCHES[source]]({ apiKey, model, prompt, allowedDomains, onUsage });
  const tokens = answer.inputTokens + answer.outputTokens;
  const jobs = parseFoundJobs(answer.text);
  return { jobs: source === "anthropic" ? jobs : untracked(jobs), searches: answer.searches, tokens, error: answer.error };
}

async function bravePass({ pass, config, deps, run }: Pass): Promise<PassOutcome> {
  const query = pass.domain ? `${pass.query} site:${pass.domain}` : pass.query;
  const found = await deps.searchBrave(query, () => run.record(braveSearchCall()));
  if ("error" in found) return { jobs: [], searches: 0, error: found.error };
  if (found.results.length === 0) return { jobs: [], searches: 1 };
  const prompt = extractionPrompt({ prefs: config.preferences, query: pass.query, results: found.results });
  return { jobs: parseFoundJobs(await deps.generate(config.ai ?? {}, prompt, run)), searches: 1 };
}

async function runPass(source: SearchSource, pass: SearchPass, config: AppConfig, deps: JobSearchDeps): Promise<PassOutcome> {
  const run = startUsageRun("find-jobs");
  const input = { pass, config, deps, run };
  try {
    return source === "brave" ? await bravePass(input) : await ownSearchPass(source, input);
  } catch (err) {
    return { jobs: [], searches: 0, error: err instanceof Error ? err.message : String(err) };
  } finally {
    run.done();
  }
}

const withNote = (job: FoundJob, note: string): FoundJob => ({ ...job, notes: [note, job.notes].filter(Boolean).join("\n") });

/**
 * Listings not already tracked (archived ones included) and not repeated in this batch. The same
 * company and role under another link is nearly always a repeat, so it is left out too. The same
 * words in another order may be a different job: it is added with a note.
 */
export async function newPendingJobs(found: FoundJob[], pass: SearchPass, repo: JobRepository, today: string): Promise<PendingJob[]> {
  if (found.length === 0) return [];
  const known = (await repo.listForMatching()).map((job) => ({ company: job.company, role: job.role, archived: job.archived, keys: listingKeys(job) }));
  const fresh: PendingJob[] = [];
  for (const job of found) {
    const hit = bestMatch(job, known);
    if (hit && hit.reason !== "word-order") continue;
    known.push({ company: job.company, role: job.role, archived: false, keys: listingKeys(job) });
    const kept = hit ? withNote(job, `Possible duplicate: ${hit.found.role} at ${hit.found.company}`) : job;
    fresh.push({ ...kept, scrapeGroup: pass.scrapeGroup, scrapeDate: today });
  }
  return fresh;
}

async function planFor(index: number, deps: JobSearchDeps): Promise<{ config: AppConfig; source: SearchSource; passes: SearchPass[] }> {
  const config = await deps.readConfig();
  const plan = await jobSearchPlan(config, deps);
  if (!plan.source) throw new JobSearchUnavailableError(noSourceMessage(plan.pickModel), 409);
  if (plan.passes.length === 0) throw new JobSearchUnavailableError(NO_SEARCHES_MESSAGE, 409);
  if (!plan.passes[index]) throw new JobSearchUnavailableError("There is no search with that number.", 400);
  return { config, source: plan.source, passes: plan.passes };
}

/** Runs search number `index` and adds what it finds to the inbox. Scoring happens when the inbox opens. */
export async function runJobSearchStep(index: number, deps: JobSearchDeps = defaultDeps()): Promise<JobSearchStep> {
  const { config, source, passes } = await planFor(index, deps);
  const pass = passes[index];
  const outcome = await runPass(source, pass, config, deps);
  const repo = deps.repository();
  const jobs = await newPendingJobs(outcome.jobs, pass, repo, deps.today());
  if (jobs.length > 0) await repo.addMany("pending", jobs as unknown as Record<string, unknown>[]);
  const next = index + 1 < passes.length ? index + 1 : null;
  const { searches, tokens, error } = outcome;
  return { query: pass.query, index, total: passes.length, next, found: outcome.jobs.length, added: jobs.length, searches, tokens, error };
}
