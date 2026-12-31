import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { createDeletedJobStore } from "@/lib/deleted-jobs-store";

type Result = { data?: unknown; error: { message: string } | null };

function chain(results: Result[]) {
  const calls: [string, ...unknown[]][] = [];
  const builder: Record<string, unknown> = {
    then: (done: (r: Result) => unknown) => Promise.resolve(results.shift() ?? { data: [], error: null }).then(done),
  };
  for (const name of ["select", "not", "eq", "order", "range", "update", "in"]) {
    builder[name] = vi.fn((...args: unknown[]) => { calls.push([name, ...args]); return builder; });
  }
  const from = vi.fn(() => builder);
  const argsOf = (name: string) => calls.filter((c) => c[0] === name).map((c) => c.slice(1));
  return { client: { from } as unknown as SupabaseClient, from, argsOf };
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => `id-${i}`);
const rows = (n: number) => ids(n).map((id) => ({ id }));

describe("createDeletedJobStore", () => {
  // Z — Zero
  it("returns an empty list when no job is marked deleted", async () => {
    const { client, argsOf } = chain([{ data: [], error: null }]);
    await expect(createDeletedJobStore(client).list()).resolves.toEqual([]);
    expect(argsOf("not")).toEqual([["deleted_at", "is", null]]);
  });

  // M — Many: reads page until an empty page, so a lower server cap loses nothing
  it("returns every page of deleted rows when the server caps a response", async () => {
    const { client, argsOf } = chain([{ data: rows(2), error: null }, { data: rows(1), error: null }]);
    await expect(createDeletedJobStore(client).list()).resolves.toHaveLength(3);
    expect(argsOf("range").map(([from]) => from)).toEqual([0, 2, 3]);
    expect(argsOf("order")[0]).toEqual(["id"]);
  });

  it("reads only archive events, in a stable order, page by page", async () => {
    const event = { job_id: "a", actor: "user", created_at: "2026-01-01T00:00:00Z" };
    const { client, from, argsOf } = chain([{ data: [event], error: null }]);
    await expect(createDeletedJobStore(client).deletions()).resolves.toEqual([event]);
    expect(from).toHaveBeenCalledWith("job_events");
    expect(argsOf("eq")[0]).toEqual(["action", "archive"]);
    expect(argsOf("order").slice(0, 2)).toEqual([["created_at"], ["id"]]);
  });

  // Z — Zero
  it("writes nothing when asked to restore no ids", async () => {
    const { client, argsOf } = chain([]);
    await expect(createDeletedJobStore(client).restore([])).resolves.toBe(0);
    expect(argsOf("update")).toEqual([]);
  });

  // I — Interface: only the deletion marker and the writer's name change
  it("clears deleted_at and names the person, touching no other column", async () => {
    const { client, argsOf } = chain([{ data: rows(1), error: null }]);
    await expect(createDeletedJobStore(client).restore(["id-0"])).resolves.toBe(1);
    expect(argsOf("update")).toEqual([[{ deleted_at: null, last_actor: "user" }]]);
    expect(argsOf("not")).toEqual([["deleted_at", "is", null]]);
    expect(argsOf("select")).toEqual([["id"]]);
  });

  // B — Boundary
  it("restores in batches of 100 and counts the rows that changed", async () => {
    const { client, argsOf } = chain([{ data: rows(100), error: null }, { data: [], error: null }]);
    await expect(createDeletedJobStore(client).restore(ids(101))).resolves.toBe(100);
    expect(argsOf("in").map(([, batch]) => (batch as string[]).length)).toEqual([100, 1]);
  });

  // E — Exception: a failure must never look like an empty list
  it.each([
    ["list", (s: ReturnType<typeof createDeletedJobStore>) => s.list(), /select failed: boom/],
    ["deletions", (s: ReturnType<typeof createDeletedJobStore>) => s.deletions(), /select failed: boom/],
    ["restore", (s: ReturnType<typeof createDeletedJobStore>) => s.restore(["a"]), /restore failed: boom/],
  ] as const)("throws from %s when the database returns an error", async (_name, run, message) => {
    const { client } = chain([{ data: null, error: { message: "boom" } }]);
    await expect(run(createDeletedJobStore(client))).rejects.toThrow(message);
  });
});
