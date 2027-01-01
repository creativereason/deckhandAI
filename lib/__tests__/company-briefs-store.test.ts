// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { BriefsNotSetUpError, fileCompanyBriefStore, memoryCompanyBriefStore, supabaseCompanyBriefStore, type BriefRecord } from "@/lib/company-briefs-store";

const record: BriefRecord = {
  site: "harborline.example", researchedAt: "2026-12-28T12:00:00.000Z",
  brief: { about: null, stage: null, size: null, layoffs: null, news: [], openRoles: null, careersUrl: null },
};
const file = (content: string) => fileCompanyBriefStore({ read: async () => content, write: vi.fn() });

describe("company brief stores", () => {
  it("returns null when nothing is saved", async () => {
    expect(await memoryCompanyBriefStore().get("harborline")).toBeNull();
    expect(await memoryCompanyBriefStore().get("constructor")).toBeNull();
  });
  it("returns the latest brief when one is saved twice", async () => {
    const store = memoryCompanyBriefStore();
    await store.set("harborline", { ...record, site: "" });
    await store.set("harborline", record);
    expect(await store.get("harborline")).toEqual(record);
  });
  it("returns each company's own brief when many are saved", async () => {
    const store = memoryCompanyBriefStore();
    await Promise.all([store.set("a", record), store.set("b", { ...record, site: "b.example" })]);
    expect((await store.get("a"))?.site).toBe("harborline.example");
    expect((await store.get("b"))?.site).toBe("b.example");
  });
  it.each([
    { brief: "nonsense" },
    { brief: { ...record.brief, careersUrl: "javascript:alert(1)" } },
    { researchedAt: 5 },
  ])("returns null when the saved row is bad: %j", async (bad) => {
    expect(await file(JSON.stringify({ harborline: { ...record, ...bad } })).get("harborline")).toBeNull();
  });
  it("reads and writes the Supabase row", async () => {
    const upsert = vi.fn(async () => ({ error: null }));
    const row = { site: record.site, brief: record.brief, researched_at: record.researchedAt };
    const maybeSingle = async () => ({ data: row, error: null });
    const client = { from: () => ({ upsert, select: () => ({ eq: () => ({ maybeSingle }) }) }) };
    const store = supabaseCompanyBriefStore(client as never);
    expect(await store.get("harborline")).toEqual(record);
    await store.set("harborline", record);
    expect(upsert).toHaveBeenCalledWith({ company_key: "harborline", ...row }, { onConflict: "company_key" });
  });
  it("throws a not-set-up error when the table is missing", async () => {
    const maybeSingle = async () => ({ data: null, error: { code: "PGRST205", message: "no table" } });
    const client = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }) };
    await expect(supabaseCompanyBriefStore(client as never).get("a")).rejects.toThrow(BriefsNotSetUpError);
  });
});
