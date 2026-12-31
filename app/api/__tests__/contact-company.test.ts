// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, PUT } from "@/app/api/contacts/company/route";
import { companyLinkStore, memoryCompanyLinkStore, type CompanyLinkStore } from "@/lib/company-links-store";
import { ContactsNotSetUpError } from "@/lib/contacts-store";

vi.mock("@/lib/company-links-store", async (original) => ({ ...(await original<typeof import("@/lib/company-links-store")>()), companyLinkStore: vi.fn() }));

let store: CompanyLinkStore;
beforeEach(() => {
  store = memoryCompanyLinkStore();
  vi.mocked(companyLinkStore).mockImplementation(() => store);
});

const URL_BASE = "http://localhost/api/contacts/company";
const send = (method: string, body: unknown) => new NextRequest(URL_BASE, { method, body: JSON.stringify(body) });
const get = (company: string) => GET(new NextRequest(`${URL_BASE}?company=${encodeURIComponent(company)}`));
const link = "https://www.linkedin.com/company/harborline/";

describe("/api/contacts/company", () => {
  it("needs a company", async () => {
    expect((await get("")).status).toBe(400);
  });
  it("answers null before anything is saved", async () => {
    expect(await (await get("Harborline")).json()).toEqual({ linkedIn: null });
  });
  it("saves the company, not the link, and finds it under another spelling", async () => {
    expect(await (await PUT(send("PUT", { company: "Harborline", link }))).json()).toEqual({ linkedIn: "harborline" });
    expect(await (await get("The Harborline, Inc.")).json()).toEqual({ linkedIn: "harborline" });
  });
  it.each([{}, { company: "Harborline" }, { company: "Harborline", link: "https://example.com" }, { company: "Harborline", link, extra: 1 }])("refuses %j", async (body) => {
    const response = await PUT(send("PUT", body));
    expect(response.status).toBe(400);
    expect(typeof (await response.json()).error).toBe("string");
    expect(await store.get("harborline")).toBeNull();
  });
  it("removes a saved company", async () => {
    await PUT(send("PUT", { company: "Harborline", link }));
    expect(await (await DELETE(send("DELETE", { company: "Harborline" }))).json()).toEqual({ linkedIn: null });
    expect(await store.get("harborline")).toBeNull();
  });
  it("says so when contacts aren't set up", async () => {
    vi.mocked(companyLinkStore).mockImplementation(() => ({ ...store, get: async () => { throw new ContactsNotSetUpError(); } }));
    const response = await get("Harborline");
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ notSetUp: true });
  });
});
