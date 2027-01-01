// Server-only: what the screen shows about the daily search, and turning it on or off.
import { workerFor } from "@/lib/ai-features";
import { loadPriceBook } from "@/lib/ai-prices";
import type { AppConfig } from "@/lib/config";
import { readSavedConfig, writeConfig } from "@/lib/config-repository";
import { monthlyDailySearchUsd } from "@/lib/daily-search-estimate";
import { DailySearchNotSetUpError, dailySearchStore, type DailySearchRecord } from "@/lib/daily-search-store";
import { jobSearchPlan } from "@/lib/job-search";
import { aiModel } from "@/lib/model";
import { usageStore } from "@/lib/usage-store";

export interface DailySearchStatus {
  /** False where nothing would run the schedule: it is a Vercel feature. */
  offered: boolean;
  enabled: boolean;
  last: DailySearchRecord | null;
  /** null when there's too little history or no price to go on. */
  monthlyUsd: number | null;
  /** Why it can't run or be turned on. */
  reason?: string;
}

const HISTORY_MS = 30 * 86_400_000;
const NOT_OFFERED: DailySearchStatus = { offered: false, enabled: false, last: null, monthlyUsd: null };
const NOT_ON_VERCEL = "Daily searches run on Vercel.";

export class DailySearchRefusedError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

const onVercel = () => process.env.VERCEL === "1";

async function savedConfig(): Promise<AppConfig> {
  const config = await readSavedConfig();
  if (!config) throw new DailySearchRefusedError("Couldn't read your settings. Try again.", 503);
  return config;
}

function settingReason(config: AppConfig): string | undefined {
  if (process.env.DEMO_MODE === "true") return "The daily search is off in the demo.";
  const worker = workerFor(config, "find-jobs");
  if (worker === "bots") return "Find jobs is set to your bots, so Deckhand doesn't search. Change it in AI & bots > Usage and cost.";
  return worker === "off" ? "Find jobs is turned off. Change it in AI & bots > Usage and cost." : undefined;
}

async function lastRun(): Promise<{ last: DailySearchRecord | null; missing?: string }> {
  try {
    return { last: await dailySearchStore().latest() };
  } catch (err) {
    if (err instanceof DailySearchNotSetUpError) return { last: null, missing: err.message };
    throw err;
  }
}

/** An amount is extra: when it can't be worked out, the screen says so in words. */
async function estimate(config: AppConfig): Promise<number | null> {
  try {
    const now = new Date();
    const history = await usageStore().history(new Date(now.getTime() - HISTORY_MS).toISOString());
    if (!history.available) return null;
    const { source, provider, passes } = await jobSearchPlan(config);
    const book = await loadPriceBook({ now });
    return monthlyDailySearchUsd({ records: history.records, book, provider, model: aiModel(config.ai), source, passes: passes.length });
  } catch {
    return null;
  }
}

async function statusFor(config: AppConfig): Promise<DailySearchStatus> {
  const { last, missing } = await lastRun();
  const reason = settingReason(config) ?? missing;
  const enabled = config.daily_search === true;
  return { offered: true, enabled, last, monthlyUsd: await estimate(config), ...(reason ? { reason } : {}) };
}

export async function dailySearchStatus(): Promise<DailySearchStatus> {
  return onVercel() ? statusFor(await savedConfig()) : NOT_OFFERED;
}

/** Turning it off is always allowed; turning it on only where it would really run. */
export async function setDailySearch(enabled: boolean): Promise<DailySearchStatus> {
  const config = await savedConfig();
  if (enabled) {
    const reason = onVercel() ? (settingReason(config) ?? (await lastRun()).missing) : NOT_ON_VERCEL;
    if (reason) throw new DailySearchRefusedError(reason, 409);
  }
  const next = { ...config, daily_search: enabled };
  await writeConfig(next);
  return onVercel() ? statusFor(next) : { ...NOT_OFFERED, enabled };
}
