import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAgentWorkStore, WorkNotSetUp } from "@/lib/agent-work-store";

const rpc = (result: { data?: unknown; error?: { code?: string; message: string } | null }) => {
  const fn = vi.fn(async () => ({ data: null, error: null, ...result }));
  return { fn, store: createAgentWorkStore({ rpc: fn } as unknown as SupabaseClient) };
};

describe("createAgentWorkStore", () => {
  it("returns undefined when the claim went to someone else", async () => {
    expect(await rpc({ data: null }).store.claim("j", "summary", "a")).toBeUndefined();
  });

  it("claims in one database call for 30 minutes", async () => {
    const { fn, store } = rpc({ data: "2026-12-30T12:30:00Z" });
    expect(await store.claim("j", "summary", "a")).toBe("2026-12-30T12:30:00Z");
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith("claim_agent_work", { p_job: "j", p_kind: "summary", p_agent: "a", p_minutes: 30 });
  });

  it("counts a score attempt in the database", async () => {
    const { fn, store } = rpc({ data: "limit" });
    expect(await store.reserveScore("a", "j", 50)).toBe("limit");
    expect(fn).toHaveBeenCalledWith("reserve_agent_score", { p_agent: "a", p_job: "j", p_limit: 50 });
  });

  it("turns per-bot counts into numbers", async () => {
    const { store } = rpc({ data: [{ agent_id: "a", added: "3", kept: "1", scored: "2", refused: "4" }] });
    expect(await store.activity("2026-12-23T00:00:00Z")).toEqual([{ agentId: "a", added: 3, kept: 1, scored: 2, refused: 4 }]);
  });

  it.each(["PGRST202", "PGRST205", "42P01", "42883"])("says the tables are not set up for %s", async (code) => {
    await expect(rpc({ error: { code, message: "missing" } }).store.claim("j", "score", "a")).rejects.toBeInstanceOf(WorkNotSetUp);
  });

  it("reports any other failure", async () => {
    await expect(rpc({ error: { code: "XX000", message: "boom" } }).store.release("j", "score", "a")).rejects.toThrow(/boom/);
  });
});
