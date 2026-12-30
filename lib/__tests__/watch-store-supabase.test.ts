import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { supabaseWatchStore, WatchNotSetUpError } from "@/lib/watch-store";

type Answer = { data?: unknown; error?: { code?: string; message: string } | null };

/** A stand-in for the client: each query answers the next scripted result and records its calls. */
function fakeClient(...answers: Answer[]) {
  const calls: [string, ...unknown[]][] = [];
  const from = vi.fn(() => {
    const query: Record<string, unknown> = { then: (done: (a: Answer) => unknown) => done({ data: null, error: null, ...answers.shift() }) };
    for (const step of ["select", "upsert", "update", "in", "or"]) query[step] = (...args: unknown[]) => { calls.push([step, ...args]); return query; };
    return query;
  });
  return { client: { from } as unknown as SupabaseClient, calls, from };
}

const NOW = new Date("2026-12-30T12:00:00Z");
const CUTOFF = new Date("2026-12-29T12:00:00Z");

describe("supabaseWatchStore", () => {
  // Z — Zero
  it("asks the database nothing when there is nothing to claim or save", async () => {
    const { client, from } = fakeClient();
    expect(await supabaseWatchStore(client).claim([], NOW, CUTOFF)).toEqual([]);
    await supabaseWatchStore(client).save({});
    expect(from).not.toHaveBeenCalled();
  });

  // O — One
  it("reads what the last check found", async () => {
    const { client } = fakeClient({ data: [{ board_key: "lever:acme", checked_at: "2026-12-30", open_roles: 6, matches: 0, error: null, seen: null }] });
    expect(await supabaseWatchStore(client).read()).toEqual({ "lever:acme": { checkedAt: "2026-12-30", openRoles: 6, matches: 0, error: undefined, seen: [] } });
  });

  // B — Boundary: only boards never checked, or checked before the cutoff, are claimed
  it("claims only the boards the database says are due", async () => {
    const { client, calls } = fakeClient({}, { data: [{ board_key: "lever:acme" }] });
    expect(await supabaseWatchStore(client).claim(["lever:acme", "ashby:contoso"], NOW, CUTOFF)).toEqual(["lever:acme"]);
    expect(calls).toContainEqual(["or", `checked_at.is.null,checked_at.lt.${CUTOFF.toISOString()}`]);
    expect(calls).toContainEqual(["in", "board_key", ["lever:acme", "ashby:contoso"]]);
  });

  it("saves one row per board", async () => {
    const { client, calls } = fakeClient({});
    await supabaseWatchStore(client).save({ "lever:acme": { checkedAt: "2026-12-30", openRoles: 6, matches: 1, seen: ["1"] } });
    expect(calls[0]).toEqual(["upsert", [{ board_key: "lever:acme", checked_at: "2026-12-30", open_roles: 6, matches: 1, error: null, seen: ["1"] }], { onConflict: "board_key" }]);
  });

  // E — Exception
  it("says it isn't set up when the table is missing, and passes other failures on", async () => {
    await expect(supabaseWatchStore(fakeClient({ error: { code: "PGRST205", message: "x" } }).client).read()).rejects.toBeInstanceOf(WatchNotSetUpError);
    await expect(supabaseWatchStore(fakeClient({ error: { message: "offline" } }).client).read()).rejects.toThrow("offline");
  });
});
