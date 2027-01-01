// Server-only: one record per day the daily search ran. Adding the day is what claims it, so a run
// delivered twice searches once. Supabase has the daily_searches table; a GitHub data repo keeps the
// last 30 days in one file.
import type { SupabaseClient } from "@supabase/supabase-js";
import { dataBackend } from "@/lib/data-backend";
import { readDataFile, writeDataFile } from "@/lib/data-store";
import { queuedFile, type FileIo } from "@/lib/queued-file";
import { getSupabase } from "@/lib/supabase";

export interface DailySearchResult {
  /** null while the run is going, or when it was cut off. */
  finishedAt: string | null;
  /** Which search to start with next time. */
  nextIndex: number;
  ran: number;
  total: number;
  added: number;
  /** In plain words, for the screen. Empty when nothing went wrong. */
  error: string;
}

export interface DailySearchRecord extends DailySearchResult {
  /** The date in the schedule's time zone, YYYY-MM-DD. */
  day: string;
  startedAt: string;
}

export interface DailySearchStore {
  /** False when the day is already taken. */
  claim(day: string, nextIndex: number, startedAt: Date): Promise<boolean>;
  finish(day: string, result: DailySearchResult): Promise<void>;
  latest(): Promise<DailySearchRecord | null>;
}

export class DailySearchNotSetUpError extends Error {
  constructor() { super("The daily search isn't set up yet. Apply the database update."); }
}

const KEPT_DAYS = 30;

type Days = Record<string, DailySearchRecord>;

const started = (day: string, nextIndex: number, startedAt: Date): DailySearchRecord =>
  ({ day, startedAt: startedAt.toISOString(), finishedAt: null, nextIndex, ran: 0, total: 0, added: 0, error: "" });

const newestFirst = (days: Days) => Object.values(days).sort((a, b) => b.day.localeCompare(a.day));

export function fileDailySearchStore(io: FileIo): DailySearchStore {
  const inTurn = queuedFile<Days>(io, {});
  const write = (days: Days) => {
    const kept = newestFirst(days).slice(0, KEPT_DAYS);
    return io.write(JSON.stringify(Object.fromEntries(kept.map((r) => [r.day, r])), null, 2));
  };
  return {
    claim: (day, nextIndex, startedAt) => inTurn(async (days) => {
      if (Object.hasOwn(days, day)) return false;
      await write({ ...days, [day]: started(day, nextIndex, startedAt) });
      return true;
    }),
    finish: (day, result) => inTurn(async (days) => {
      if (Object.hasOwn(days, day)) await write({ ...days, [day]: { ...days[day], ...result } });
    }),
    latest: () => inTurn((days) => newestFirst(days)[0] ?? null),
  };
}

export function memoryDailySearchStore(): DailySearchStore {
  let content = "{}";
  return fileDailySearchStore({ read: async () => content, write: async (next) => void (content = next) });
}

const TABLE = "daily_searches";
const COLUMNS = "day, started_at, finished_at, next_index, ran, total, added, error";
const MISSING_TABLE = new Set(["PGRST205", "42P01"]);
const ALREADY_THERE = "23505";

interface Row {
  day: string;
  started_at: string;
  finished_at: string | null;
  next_index: number;
  ran: number;
  total: number;
  added: number;
  error: string;
}

function check(error: { code?: string; message: string } | null): void {
  if (!error) return;
  if (MISSING_TABLE.has(error.code ?? "")) throw new DailySearchNotSetUpError();
  throw new Error(`Couldn't use daily searches: ${error.message}`);
}

const toRecord = ({ started_at, finished_at, next_index, ...rest }: Row): DailySearchRecord =>
  ({ ...rest, startedAt: started_at, finishedAt: finished_at, nextIndex: next_index });

const toColumns = ({ finishedAt, nextIndex, ...rest }: DailySearchResult) =>
  ({ ...rest, finished_at: finishedAt, next_index: nextIndex });

export function supabaseDailySearchStore(client: SupabaseClient): DailySearchStore {
  return {
    async claim(day, nextIndex, startedAt) {
      const { error } = await client.from(TABLE).insert({ day, next_index: nextIndex, started_at: startedAt.toISOString() });
      if (error?.code === ALREADY_THERE) return false;
      check(error);
      return true;
    },
    async finish(day, result) {
      check((await client.from(TABLE).update(toColumns(result)).eq("day", day)).error);
    },
    async latest() {
      const { data, error } = await client.from(TABLE).select(COLUMNS).order("day", { ascending: false }).limit(1).maybeSingle();
      check(error);
      return data ? toRecord(data as Row) : null;
    },
  };
}

const PATH = "data/daily-searches.json";

const githubStore = fileDailySearchStore({
  read: () => readDataFile(PATH),
  write: (content) => writeDataFile(PATH, content, "Update daily job searches"),
});

export function dailySearchStore(): DailySearchStore {
  return dataBackend() === "supabase" ? supabaseDailySearchStore(getSupabase()) : githubStore;
}
