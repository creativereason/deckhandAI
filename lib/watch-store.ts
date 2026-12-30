// Server-only: when each watched board was last checked and what was found. Kept apart from
// config, which other saves overwrite. Supabase has the company_checks table, where a claim is one
// conditional update, so two checks can't both take a board. A GitHub data repo keeps one file,
// written at most twice per run.
import type { SupabaseClient } from "@supabase/supabase-js";
import { dataBackend } from "@/lib/data-backend";
import { readDataFile, writeDataFile } from "@/lib/data-store";
import { getSupabase } from "@/lib/supabase";
import type { WatchError, WatchState } from "@/lib/watch-companies";

export type WatchStates = Record<string, WatchState>;

export interface WatchStore {
  read(): Promise<WatchStates>;
  /** Marks the boards last checked before `cutoff` as checked now, and returns the ones it marked. */
  claim(keys: string[], now: Date, cutoff: Date): Promise<string[]>;
  save(states: WatchStates): Promise<void>;
}

export class WatchNotSetUpError extends Error {
  constructor() { super("Watching companies isn't set up yet. Apply the company_checks database migration."); }
}

interface FileIo {
  read(): Promise<string>;
  write(content: string): Promise<void>;
}

async function readFile(io: FileIo): Promise<WatchStates> {
  try {
    return JSON.parse(await io.read()) as WatchStates;
  } catch (err) {
    // Only a missing file is empty; anything else must not lead to it being overwritten.
    if (/\b404\b|ENOENT|not found/i.test(err instanceof Error ? err.message : "")) return {};
    throw err;
  }
}

const due = (state: WatchState | undefined, cutoff: Date) => !state?.checkedAt || Date.parse(state.checkedAt) < cutoff.getTime();

export function fileWatchStore(io: FileIo): WatchStore {
  let queue: Promise<unknown> = Promise.resolve();
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const run = queue.then(work);
    queue = run.catch(() => {});
    return run;
  }
  const write = (states: WatchStates) => io.write(JSON.stringify(states, null, 2));
  return {
    read: () => inTurn(() => readFile(io)),
    claim: (keys, now, cutoff) => inTurn(async () => {
      const states = await readFile(io);
      const claimed = keys.filter((key) => due(states[key], cutoff));
      for (const key of claimed) states[key] = { ...states[key], seen: states[key]?.seen ?? [], checkedAt: now.toISOString() };
      if (claimed.length) await write(states);
      return claimed;
    }),
    save: (next) => inTurn(async () => write({ ...(await readFile(io)), ...next })),
  };
}

export function memoryWatchStore(): WatchStore {
  let content = "{}";
  return fileWatchStore({ read: async () => content, write: async (next) => void (content = next) });
}

const TABLE = "company_checks";
const MISSING_TABLE = new Set(["PGRST205", "42P01"]);

interface Row {
  board_key: string;
  checked_at: string | null;
  open_roles: number | null;
  matches: number | null;
  error: WatchError | null;
  seen: string[] | null;
}

function check(error: { code?: string; message: string } | null): void {
  if (!error) return;
  if (MISSING_TABLE.has(error.code ?? "")) throw new WatchNotSetUpError();
  throw new Error(`Couldn't use company checks: ${error.message}`);
}

function toState(row: Row): WatchState {
  return { checkedAt: row.checked_at ?? undefined, openRoles: row.open_roles ?? undefined, matches: row.matches ?? undefined, error: row.error ?? undefined, seen: row.seen ?? [] };
}

function toRow([key, state]: [string, WatchState]): Row {
  return { board_key: key, checked_at: state.checkedAt ?? null, open_roles: state.openRoles ?? null, matches: state.matches ?? null, error: state.error ?? null, seen: state.seen };
}

export function supabaseWatchStore(client: SupabaseClient): WatchStore {
  return {
    async read() {
      const { data, error } = await client.from(TABLE).select("board_key, checked_at, open_roles, matches, error, seen");
      check(error);
      return Object.fromEntries(((data ?? []) as Row[]).map((row) => [row.board_key, toState(row)]));
    },
    async claim(keys, now, cutoff) {
      if (!keys.length) return [];
      const rows = keys.map((board_key) => ({ board_key }));
      check((await client.from(TABLE).upsert(rows, { onConflict: "board_key", ignoreDuplicates: true })).error);
      const { data, error } = await client.from(TABLE).update({ checked_at: now.toISOString() })
        .in("board_key", keys).or(`checked_at.is.null,checked_at.lt.${cutoff.toISOString()}`).select("board_key");
      check(error);
      return (data ?? []).map((row) => (row as { board_key: string }).board_key);
    },
    async save(states) {
      const rows = Object.entries(states).map(toRow);
      if (rows.length) check((await client.from(TABLE).upsert(rows, { onConflict: "board_key" })).error);
    },
  };
}

const STATE_PATH = "data/watch-companies.json";

const githubStore = fileWatchStore({
  read: () => readDataFile(STATE_PATH),
  write: (content) => writeDataFile(STATE_PATH, content, "Update watched company checks"),
});

export function watchStore(): WatchStore {
  return dataBackend() === "supabase" ? supabaseWatchStore(getSupabase()) : githubStore;
}
