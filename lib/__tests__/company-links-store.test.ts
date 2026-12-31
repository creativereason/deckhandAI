// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { fileCompanyLinkStore, memoryCompanyLinkStore, supabaseCompanyLinkStore, type CompanyLinkStore } from "@/lib/company-links-store";
import { ContactsNotSetUpError } from "@/lib/contacts-store";

function fakeClient(error: { code: string; message: string } | null = null): SupabaseClient {
  const rows = new Map<string, { company_key: string; linkedin: string }>();
  const from = () => ({
    select: () => ({ eq: (_column: string, key: string) => ({ maybeSingle: async () => ({ data: error ? null : (rows.get(key) ?? null), error }) }) }),
    upsert: async (row: { company_key: string; linkedin: string }) => { if (!error) rows.set(row.company_key, row); return { error }; },
    delete: () => ({ eq: async (_column: string, key: string) => { rows.delete(key); return { error }; } }),
  });
  return { from } as unknown as SupabaseClient;
}

describe.each<[string, () => CompanyLinkStore]>([
  ["file", memoryCompanyLinkStore],
  ["Supabase", () => supabaseCompanyLinkStore(fakeClient())],
])("%s company link store", (_name, makeStore) => {
  it("has nothing for a company that was never saved, whatever its name", async () => {
    expect(await makeStore().get("harborline")).toBeNull();
    expect(await makeStore().get("constructor")).toBeNull();
  });
  it("replaces one company's link and leaves the others", async () => {
    const store = makeStore();
    await store.set("harborline", "harborline");
    await store.set("tidewell", "tidewell");
    await store.set("harborline", "1234567");
    expect([await store.get("harborline"), await store.get("tidewell")]).toEqual(["1234567", "tidewell"]);
  });
  it("removes a link, and doesn't mind when there is none", async () => {
    const store = makeStore();
    await store.set("harborline", "harborline");
    await store.remove("harborline");
    await store.remove("harborline");
    expect(await store.get("harborline")).toBeNull();
  });
});

describe("company link failures", () => {
  it("says contacts aren't set up when the table is missing", async () => {
    const store = supabaseCompanyLinkStore(fakeClient({ code: "PGRST205", message: "missing" }));
    await expect(store.get("harborline")).rejects.toBeInstanceOf(ContactsNotSetUpError);
    await expect(store.set("harborline", "x")).rejects.toBeInstanceOf(ContactsNotSetUpError);
  });
  it("never overwrites a file it couldn't read", async () => {
    const written: string[] = [];
    const store = fileCompanyLinkStore({ read: async () => { throw new Error("GitHub read failed: 500"); }, write: async (next) => void written.push(next) });
    await expect(store.set("harborline", "x")).rejects.toThrow("500");
    expect(written).toEqual([]);
  });
});
