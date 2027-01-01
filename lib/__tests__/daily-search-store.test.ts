import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import {
  DailySearchNotSetUpError, fileDailySearchStore, memoryDailySearchStore, supabaseDailySearchStore,
  type DailySearchResult, type DailySearchStore,
} from "@/lib/daily-search-store";

const DONE: DailySearchResult = { finishedAt: "2030-03-04T12:03:00.000Z", nextIndex: 2, ran: 2, total: 3, added: 4, error: "" };
const AT = new Date("2030-03-04T12:00:00.000Z");

type Row = Record<string, unknown>;

/** A stand-in for the daily_searches table: the calls the store makes, with day as the primary key. */
function fakeClient(failure?: { code?: string; message: string }) {
  const rows: Row[] = [];
  const answer = (data: unknown) => ({ data: failure ? null : data, error: failure ?? null });
  const client = {
    from: () => ({
      insert: async (row: Row) => {
        if (failure) return answer(null);
        if (rows.some((r) => r.day === row.day)) return { data: null, error: { code: "23505", message: "duplicate key" } };
        rows.push({ finished_at: null, ran: 0, total: 0, added: 0, error: "", ...row });
        return answer(null);
      },
      update: (patch: Row) => ({
        eq: async (_: string, day: string) => {
          if (!failure) Object.assign(rows.find((r) => r.day === day) ?? {}, patch);
          return answer(null);
        },
      }),
      select: () => ({
        order: () => ({
          limit: () => ({ maybeSingle: async () => answer([...rows].sort((a, b) => String(b.day).localeCompare(String(a.day)))[0] ?? null) }),
        }),
      }),
    }),
  };
  return client as unknown as SupabaseClient;
}

function fileStore() {
  let content: string | undefined;
  return fileDailySearchStore({
    read: async () => {
      if (content === undefined) throw new Error("GitHub read error 404: Not Found");
      return content;
    },
    write: async (next) => void (content = next),
  });
}

const STORES: [string, () => DailySearchStore][] = [
  ["memory", memoryDailySearchStore],
  ["file", fileStore],
  ["supabase", () => supabaseDailySearchStore(fakeClient())],
];

describe.each(STORES)("%s daily search store", (_, make) => {
  // Z — Zero
  it("returns null when no search has run", async () => {
    expect(await make().latest()).toBeNull();
  });

  // O — One
  it("returns an unfinished run when a day is claimed", async () => {
    const store = make();
    expect(await store.claim("2030-03-04", 1, AT)).toBe(true);
    expect(await store.latest()).toEqual({ day: "2030-03-04", startedAt: AT.toISOString(), finishedAt: null, nextIndex: 1, ran: 0, total: 0, added: 0, error: "" });
  });

  it("returns what the run did when it is finished", async () => {
    const store = make();
    await store.claim("2030-03-04", 0, AT);
    await store.finish("2030-03-04", DONE);
    expect(await store.latest()).toMatchObject(DONE);
  });

  // M — Many
  it("returns the newest day when several have run", async () => {
    const store = make();
    await store.claim("2030-03-05", 0, AT);
    await store.claim("2030-03-04", 0, AT);
    expect((await store.latest())?.day).toBe("2030-03-05");
  });

  // B — Boundary: one claim a day
  it("returns false when the day was already claimed", async () => {
    const store = make();
    await store.claim("2030-03-04", 0, AT);
    await store.finish("2030-03-04", DONE);
    expect(await store.claim("2030-03-04", 0, AT)).toBe(false);
    expect(await store.latest()).toMatchObject(DONE);
  });

  it("returns true to only one of two claims made at once", async () => {
    const store = make();
    const claims = await Promise.all([store.claim("2030-03-04", 0, AT), store.claim("2030-03-04", 0, AT)]);
    expect(claims.filter(Boolean)).toHaveLength(1);
  });
});

describe("fileDailySearchStore", () => {
  // B — Boundary
  it("keeps only the last 30 days when more have run", async () => {
    let content = "{}";
    const store = fileDailySearchStore({ read: async () => content, write: async (next) => void (content = next) });
    const days = Array.from({ length: 35 }, (_, i) => new Date(Date.UTC(2030, 0, 1 + i)).toISOString().slice(0, 10));
    for (const day of days) await store.claim(day, 0, AT);
    expect(Object.keys(JSON.parse(content)).sort()).toEqual(days.slice(5));
  });

  // E — Exception
  it("throws without writing when the file can't be read", async () => {
    let writes = 0;
    const store = fileDailySearchStore({ read: async () => { throw new Error("offline"); }, write: async () => void writes++ });
    await expect(store.claim("2030-03-04", 0, AT)).rejects.toThrow("offline");
    expect(writes).toBe(0);
  });
});

describe("supabaseDailySearchStore", () => {
  // E — Exception
  it("throws the not-set-up error when the table is missing", async () => {
    const store = supabaseDailySearchStore(fakeClient({ code: "PGRST205", message: "x" }));
    await expect(store.latest()).rejects.toBeInstanceOf(DailySearchNotSetUpError);
    await expect(store.claim("2030-03-04", 0, AT)).rejects.toBeInstanceOf(DailySearchNotSetUpError);
  });

  it("throws the database's message when it fails another way", async () => {
    const store = supabaseDailySearchStore(fakeClient({ message: "offline" }));
    await expect(store.claim("2030-03-04", 0, AT)).rejects.toThrow("offline");
    await expect(store.finish("2030-03-04", DONE)).rejects.toThrow("offline");
  });
});
