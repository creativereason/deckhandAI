// Server-only: the weekday morning search. It runs the same searches as Find jobs, one after
// another, and adds what they find to the inbox. Nothing is spent unless the person turned it on, and
// only once a day. Never log a search, a company or an answer.
import type { AppConfig } from "@/lib/config";
import { workerFor } from "@/lib/ai-features";
import { readSavedConfig } from "@/lib/config-repository";
import { dailySearchStore, type DailySearchResult, type DailySearchStore } from "@/lib/daily-search-store";
import {
  defaultDeps, jobSearchPlan, JobSearchUnavailableError, NO_SEARCHES_MESSAGE, NO_SOURCE_MESSAGE,
  runJobSearchStep, type JobSearchPlan, type JobSearchStep,
} from "@/lib/job-search";

/** The schedule's time zone, as in vercel.json. A "day" is a date there. */
export const DAILY_TIME_ZONE = "America/New_York";
/** A run this late is from an outage; tomorrow's will do. */
const MAX_LATE_MS = 6 * 3_600_000;
/** No new search starts after this, so a slow one still ends inside the function's 300 seconds. */
const LAST_START_MS = 180_000;
const ERROR_LIMIT = 500;

export type DailyOutcome = "demo" | "unreadable" | "off" | "late" | "claimed" | "blocked" | "ran";

export interface DailyDeps {
  demo: boolean;
  readSavedConfig: () => Promise<AppConfig | null>;
  plan: (config: AppConfig) => Promise<JobSearchPlan>;
  runStep: (index: number, config: AppConfig) => Promise<JobSearchStep>;
  store: DailySearchStore;
  now: () => Date;
}

export function defaultDailyDeps(): DailyDeps {
  return {
    demo: process.env.DEMO_MODE === "true",
    readSavedConfig,
    plan: (config) => jobSearchPlan(config),
    // The settings just read, so a search can't see different ones (or none) halfway through.
    runStep: (index, config) => runJobSearchStep(index, { ...defaultDeps(), readConfig: async () => config }),
    store: dailySearchStore(),
    now: () => new Date(),
  };
}

const dayOf = (at: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: DAILY_TIME_ZONE }).format(at);

function blockedBecause(plan: JobSearchPlan): string {
  if (!plan.source) return NO_SOURCE_MESSAGE;
  if (plan.passes.length === 0) return NO_SEARCHES_MESSAGE;
  return plan.needsKey ? "Add an AI key in AI & bots > Setup." : "";
}

type Progress = Omit<DailySearchResult, "finishedAt">;

async function runOne(index: number, config: AppConfig, deps: DailyDeps): Promise<{ added: number; error: string }> {
  try {
    const { added, error } = await deps.runStep(index, config);
    return { added, error: error ?? "" };
  } catch (err) {
    // Anything unexpected may quote what was searched, so it isn't kept or logged.
    return { added: 0, error: err instanceof JobSearchUnavailableError ? err.message : "A search couldn't be finished." };
  }
}

async function runSearches(day: string, start: number, config: AppConfig, total: number, deps: DailyDeps): Promise<void> {
  const began = deps.now().getTime();
  let done: Progress = { nextIndex: start, ran: 0, total, added: 0, error: "" };
  while (done.ran < total && deps.now().getTime() - began < LAST_START_MS) {
    const { added, error } = await runOne(done.nextIndex, config, deps);
    done = { ...done, ran: done.ran + 1, nextIndex: (done.nextIndex + 1) % total, added: done.added + added, error: done.error || error.slice(0, ERROR_LIMIT) };
    // Saved after each search, so a run that is cut off still says what it did.
    await deps.store.finish(day, { ...done, finishedAt: null });
  }
  await deps.store.finish(day, { ...done, finishedAt: deps.now().toISOString() });
}

/** Claims the day, then searches. The claim comes first so a second delivery spends nothing. */
async function claimAndRun(day: string, config: AppConfig, deps: DailyDeps): Promise<DailyOutcome> {
  const plan = await deps.plan(config);
  const saved = (await deps.store.latest())?.nextIndex ?? 0;
  const reason = blockedBecause(plan);
  const total = plan.passes.length;
  const start = reason ? saved : saved % total;
  if (!(await deps.store.claim(day, start, deps.now()))) return "claimed";
  if (reason) {
    await deps.store.finish(day, { finishedAt: deps.now().toISOString(), nextIndex: start, ran: 0, total, added: 0, error: reason });
    return "blocked";
  }
  await runSearches(day, start, config, total, deps);
  return "ran";
}

export async function runDailySearch(scheduledAt: Date, deps: DailyDeps = defaultDailyDeps()): Promise<DailyOutcome> {
  if (deps.demo) return "demo";
  const config = await deps.readSavedConfig();
  if (!config) return "unreadable";
  if (config.daily_search !== true || workerFor(config, "find-jobs") !== "deckhand") return "off";
  if (deps.now().getTime() - scheduledAt.getTime() > MAX_LATE_MS) return "late";
  return claimAndRun(dayOf(scheduledAt), config, deps);
}
