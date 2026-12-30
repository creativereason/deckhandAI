// "Find jobs" without a browser: run one saved or generated search, have the AI pick out real
// openings, and add the new ones to the inbox. One search per call keeps each request well inside
// a serverless time limit; the client walks through them and shows progress.
import type { AiConfig, AppConfig } from "@/lib/config";
import { readConfig } from "@/lib/config-repository";
import { hasAiKey, resolveAiKey } from "@/lib/ai-key";
import { searchWithAnthropic, SEARCHES_PER_QUERY } from "@/lib/anthropic-web-search";
import { extractionPrompt, parseFoundJobs, type FoundJob } from "@/lib/job-search-extract";
import { buildSearchPasses, type SearchPass } from "@/lib/job-search-queries";
import type { JobRepository } from "@/lib/job-repository";
import { jobRepository } from "@/lib/jobs-repository";
import type { PendingJob } from "@/lib/jobs";
import { aiModel, aiProvider, fetchGenerate, missingKeyMessage } from "@/lib/model";
import { aiCall, braveSearchCall } from "@/lib/usage";
import { startUsageRun, type UsageRun } from "@/lib/usage-recorder";
import { chooseSearchSource, type SearchSource } from "@/lib/search-source";
import { searchWeb, type WebSearchOutcome } from "@/lib/web-search";

type Env = Record<string, string | undefined>;

export interface JobSearchPlan {
  source: SearchSource | null;
  provider: string;
  needsKey: boolean;
  searchesPerQuery: number;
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
  "Deckhand can't search with this AI provider yet. Use an Anthropic key in AI & bots > Setup, set BRAVE_SEARCH_API_KEY, or let your own bot add jobs over MCP.";
export const NO_SEARCHES_MESSAGE = "Add target titles under Settings > Job preferences so Deckhand knows what to search for.";

export class JobSearchUnavailableError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

const KEYLESS = new Set(["ollama", "custom"]);

export function searchSource(provider: string, env: Env = process.env, preferred?: SearchSource): SearchSource | null {
  return chooseSearchSource({ provider, braveSearch: Boolean(env.BRAVE_SEARCH_API_KEY?.trim()), preferred });
}

export async function jobSearchPlan(config: AppConfig, deps: Pick<JobSearchDeps, "env" | "hasKey"> = defaultDeps()): Promise<JobSearchPlan> {
  const provider = aiProvider(config.ai);
  const source = searchSource(provider, deps.env, config.search_source);
  const needsKey = !KEYLESS.has(provider) && !(await deps.hasKey());
  const searchesPerQuery = source === "anthropic" ? SEARCHES_PER_QUERY : source ? 1 : 0;
  const titles = (config.preferences?.titles ?? []).map((t) => t.trim()).filter(Boolean);
  return { source, provider, needsKey, searchesPerQuery, passes: buildSearchPasses(config), titles };
}

export interface JobSearchDeps {
  env: Env;
  readConfig: () => Promise<AppConfig>;
  repository: () => JobRepository;
  hasKey: () => Promise<boolean>;
  apiKey: () => Promise<string>;
  searchAnthropic: typeof searchWithAnthropic;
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
    searchBrave: (query, onBilled) => searchWeb({ query, onBilled }),
    generate: (ai, prompt, run) => fetchGenerate(ai, [{ role: "user", content: prompt }], { feature: "find-jobs", run, maxTokens: 4096 }),
    today: () => new Date().toISOString().slice(0, 10),
  };
}

interface PassOutcome { jobs: FoundJob[]; searches: number; tokens?: number; error?: string }

interface Pass { pass: SearchPass; config: AppConfig; deps: JobSearchDeps; run: UsageRun }

async function anthropicPass({ pass, config, deps, run }: Pass): Promise<PassOutcome> {
  const apiKey = await deps.apiKey();
  if (!apiKey) return { jobs: [], searches: 0, error: missingKeyMessage };
  const prompt = extractionPrompt({ prefs: config.preferences, query: pass.query });
  const allowedDomains = pass.domain ? [pass.domain] : undefined;
  const model = aiModel(config.ai);
  const onUsage: Parameters<typeof deps.searchAnthropic>[0]["onUsage"] = (usage) => run.record(aiCall("anthropic", model, usage));
  const answer = await deps.searchAnthropic({ apiKey, model, prompt, allowedDomains, onUsage });
  const tokens = answer.inputTokens + answer.outputTokens;
  return { jobs: parseFoundJobs(answer.text), searches: answer.searches, tokens, error: answer.error };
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
  const search = source === "anthropic" ? anthropicPass : bravePass;
  try {
    return await search({ pass, config, deps, run });
  } catch (err) {
    return { jobs: [], searches: 0, error: err instanceof Error ? err.message : String(err) };
  } finally {
    run.done();
  }
}

/** Listings not already on the board (archived ones included) and not repeated in this batch. */
export async function newPendingJobs(found: FoundJob[], pass: SearchPass, repo: JobRepository, today: string): Promise<PendingJob[]> {
  const seen = new Set<string>();
  const fresh: PendingJob[] = [];
  for (const job of found) {
    if (seen.has(job.url)) continue;
    seen.add(job.url);
    if (await repo.findExisting({ url: job.url, company: job.company, role: job.role })) continue;
    fresh.push({ ...job, scrapeGroup: pass.scrapeGroup, scrapeDate: today });
  }
  return fresh;
}

async function planFor(index: number, deps: JobSearchDeps): Promise<{ config: AppConfig; source: SearchSource; passes: SearchPass[] }> {
  const config = await deps.readConfig();
  const plan = await jobSearchPlan(config, deps);
  if (!plan.source) throw new JobSearchUnavailableError(NO_SOURCE_MESSAGE, 409);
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
