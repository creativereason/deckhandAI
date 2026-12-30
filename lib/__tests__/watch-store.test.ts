import { describe, expect, it, vi } from "vitest";
import { fileWatchStore, WatchNotSetUpError, supabaseWatchStore } from "@/lib/watch-store";
import type { SupabaseClient } from "@supabase/supabase-js";

const now = new Date("2026-06-01T12:00:00Z");
const before = (hours: number) => new Date(now.getTime() - hours * 3_600_000);

function file(initial?: string) {
  let content = initial;
  const writes = vi.fn(async (next: string) => void (content = next));
  const read = async () => {
    if (content === undefined) throw new Error("GitHub read error 404: Not Found");
    return content;
  };
  return { store: fileWatchStore({ read, write: writes }), writes };
}

describe("fileWatchStore", () => {
  // Z
  it("starts empty when the file doesn't exist", async () => {
    expect(await file().store.read()).toEqual({});
  });

  // M + B: one write for the whole run, and a fresh claim is refused
  it("claims due boards in one write", async () => {
    const { store, writes } = file();
    expect(await store.claim(["a", "b"], now, before(24))).toEqual(["a", "b"]);
    expect(await store.claim(["a", "b"], now, before(24))).toEqual([]);
    expect(writes).toHaveBeenCalledTimes(1);
  });

  it("keeps the other boards when saving results", async () => {
    const { store } = file();
    await store.claim(["a", "b"], now, before(24));
    await store.save({ a: { checkedAt: now.toISOString(), openRoles: 3, matches: 1, seen: ["x"] } });
    expect(Object.keys(await store.read())).toEqual(["a", "b"]);
    expect((await store.read()).a.openRoles).toBe(3);
  });

  // E
  it("does not treat another read failure as an empty file", async () => {
    const store = fileWatchStore({ read: async () => { throw new Error("GitHub read error 500"); }, write: async () => {} });
    await expect(store.read()).rejects.toThrow("500");
  });
});

describe("supabaseWatchStore", () => {
  it("says when the table is missing", async () => {
    const client = { from: () => ({ select: async () => ({ data: null, error: { code: "PGRST205", message: "no table" } }) }) } as unknown as SupabaseClient;
    await expect(supabaseWatchStore(client).read()).rejects.toBeInstanceOf(WatchNotSetUpError);
  });
});
