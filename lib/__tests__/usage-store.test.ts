import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AI_FEATURES, braveSearchCall, type UsageRecord } from "@/lib/usage";
import { createSupabaseUsageStore, noUsageStore } from "@/lib/usage-store";

const record: UsageRecord = {
  runId: "11111111-1111-4111-8111-111111111111", feature: "chat", provider: "anthropic", model: "claude-sonnet-4-6", searchService: null,
  inputTokens: 10, outputTokens: 2, cachedInputTokens: 4, cacheWriteTokens: null, webSearches: 0,
};
const columns = {
  run_id: record.runId, feature: "chat", provider: "anthropic", model: "claude-sonnet-4-6", search_service: null,
  input_tokens: 10, output_tokens: 2, cached_input_tokens: 4, cache_write_tokens: null, web_searches: 0,
};
const row = { created_at: "2026-12-01T00:00:00Z", ...columns };

type Result = { data?: unknown; error?: { code?: string; message: string } | null };

function fakeClient(...results: Result[]) {
  const insert = vi.fn(async () => results.shift() ?? { error: null });
  const query: Record<string, unknown> = {};
  for (const name of ["select", "gte", "order", "limit", "range"]) query[name] = () => query;
  query.then = (resolve: (r: Result) => unknown) => resolve(results.shift() ?? { data: [], error: null });
  const client = { from: () => ({ insert, select: () => query }) } as unknown as SupabaseClient;
  return { client, insert };
}

describe("noUsageStore", () => {
  it("records nothing and says history isn't available", async () => {
    await noUsageStore.record(record);
    expect(await noUsageStore.history("2026-12-01")).toEqual({ available: false, reason: "github" });
  });
});

describe("createSupabaseUsageStore", () => {
  // Z
  it("returns an empty history for an empty table", async () => {
    const store = createSupabaseUsageStore(fakeClient().client);
    expect(await store.history("2026-12-01")).toEqual({ available: true, records: [], firstRecordedAt: null });
  });

  // O
  it("writes only counts and names, never text or job ids", async () => {
    const { client, insert } = fakeClient();
    await createSupabaseUsageStore(client).record(record);
    expect(insert).toHaveBeenCalledWith(columns);
  });

  it("writes a search-only record", async () => {
    const { client, insert } = fakeClient();
    await createSupabaseUsageStore(client).record({ runId: record.runId, feature: "find-jobs", ...braveSearchCall() });
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ model: null, search_service: "brave", web_searches: 1, input_tokens: null }));
  });

  it("maps stored rows back to records", async () => {
    const { client } = fakeClient({ data: [{ created_at: "2026-11-01T00:00:00Z" }] }, { data: [row] });
    const history = await createSupabaseUsageStore(client).history("2026-12-01");
    expect(history).toEqual({ available: true, records: [{ ...record, createdAt: row.created_at }], firstRecordedAt: "2026-11-01T00:00:00Z" });
  });

  // M
  it("reads past PostgREST's 1,000 row page", async () => {
    const { client } = fakeClient({ data: [row] }, { data: Array(1000).fill(row) }, { data: [row] });
    const history = await createSupabaseUsageStore(client).history("2026-12-01");
    expect(history.available && history.records).toHaveLength(1001);
  });

  // E
  it.each(["PGRST205", "42P01"])("says usage isn't set up when the table is missing (%s)", async (code) => {
    const store = createSupabaseUsageStore(fakeClient({ error: { code, message: "no table" } }).client);
    expect(await store.history("2026-12-01")).toEqual({ available: false, reason: "not-set-up" });
  });

  it("throws on other read and write failures", async () => {
    const failed = { error: { message: "down" } };
    await expect(createSupabaseUsageStore(fakeClient(failed).client).history("x")).rejects.toThrow("down");
    await expect(createSupabaseUsageStore(fakeClient(failed).client).record(record)).rejects.toThrow("down");
  });
});

describe("ai_usage migration", () => {
  const sql = readFileSync("supabase/migrations/20261230120000_ai_usage.sql", "utf8");

  it("accepts exactly the features the app names, in the newest constraint", () => {
    const widened = readFileSync("supabase/migrations/20270101120000_company_briefs_and_daily_search.sql", "utf8");
    const list = /feature in \(([^)]*)\)/.exec(widened)?.[1] ?? "";
    expect(list.match(/[a-z-]+/g)).toEqual([...AI_FEATURES]);
  });

  it("is append-only with RLS on and no policies", () => {
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("revoke update, delete, truncate on public.ai_usage from anon, authenticated, service_role");
    expect(sql).not.toContain("create policy");
  });
});
