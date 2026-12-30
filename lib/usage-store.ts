// Server-only: where usage records are kept. Supabase has the ai_usage table. A GitHub data repo
// would need a commit for every AI call, so there nothing is recorded.
import type { SupabaseClient } from "@supabase/supabase-js";
import { dataBackend } from "@/lib/data-backend";
import { getSupabase } from "@/lib/supabase";
import type { AiFeature, SearchService, StoredUsage, UsageRecord } from "@/lib/usage";

export type HistoryUnavailableReason = "github" | "not-set-up";

export type UsageHistory =
  | { available: false; reason: HistoryUnavailableReason }
  | { available: true; records: StoredUsage[]; firstRecordedAt: string | null };

export interface UsageStore {
  record(entry: UsageRecord): Promise<void>;
  history(since: string): Promise<UsageHistory>;
}

const TABLE = "ai_usage";
// PostgREST returns at most this many rows in one answer.
const PAGE = 1000;
// PostgREST's and Postgres' codes for a table that doesn't exist: the migration hasn't run.
const MISSING_TABLE = new Set(["PGRST205", "42P01"]);
const COLUMNS = "created_at, run_id, feature, provider, model, search_service, input_tokens, output_tokens, cached_input_tokens, cache_write_tokens, web_searches";

interface Row {
  created_at: string;
  run_id: string;
  feature: AiFeature;
  provider: string | null;
  model: string | null;
  search_service: SearchService | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cached_input_tokens: number | null;
  cache_write_tokens: number | null;
  web_searches: number;
}

function toRow(entry: UsageRecord): Omit<Row, "created_at"> {
  return {
    run_id: entry.runId,
    feature: entry.feature,
    provider: entry.provider,
    model: entry.model,
    search_service: entry.searchService,
    input_tokens: entry.inputTokens,
    output_tokens: entry.outputTokens,
    cached_input_tokens: entry.cachedInputTokens,
    cache_write_tokens: entry.cacheWriteTokens,
    web_searches: entry.webSearches,
  };
}

function toRecord(row: Row): StoredUsage {
  return {
    createdAt: row.created_at,
    runId: row.run_id,
    feature: row.feature,
    provider: row.provider,
    model: row.model,
    searchService: row.search_service,
    inputTokens: row.input_tokens,
    outputTokens: row.output_tokens,
    cachedInputTokens: row.cached_input_tokens,
    cacheWriteTokens: row.cache_write_tokens,
    webSearches: row.web_searches,
  };
}

async function recordsSince(client: SupabaseClient, since: string): Promise<StoredUsage[]> {
  const records: StoredUsage[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client.from(TABLE).select(COLUMNS)
      .gte("created_at", since).order("created_at").range(from, from + PAGE - 1);
    if (error) throw new Error(`Couldn't read usage: ${error.message}`);
    const rows = (data ?? []) as unknown as Row[];
    records.push(...rows.map(toRecord));
    if (rows.length < PAGE) return records;
  }
}

async function readHistory(client: SupabaseClient, since: string): Promise<UsageHistory> {
  const { data, error } = await client.from(TABLE).select("created_at").order("created_at").limit(1);
  if (error && MISSING_TABLE.has(error.code)) return { available: false, reason: "not-set-up" };
  if (error) throw new Error(`Couldn't read usage: ${error.message}`);
  const first = (data?.[0] as { created_at: string } | undefined)?.created_at ?? null;
  return { available: true, records: await recordsSince(client, since), firstRecordedAt: first };
}

export function createSupabaseUsageStore(client: SupabaseClient): UsageStore {
  return {
    async record(entry) {
      const { error } = await client.from(TABLE).insert(toRow(entry));
      if (error) throw new Error(`Couldn't record usage: ${error.message}`);
    },
    history: (since) => readHistory(client, since),
  };
}

export const noUsageStore: UsageStore = {
  record: async () => {},
  history: async () => ({ available: false, reason: "github" }),
};

export function usageStore(): UsageStore {
  return dataBackend() === "supabase" ? createSupabaseUsageStore(getSupabase()) : noUsageStore;
}
