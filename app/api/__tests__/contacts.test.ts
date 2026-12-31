// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as GET_ALL } from "@/app/api/contacts/all/route";
import { DELETE, GET, PATCH, POST } from "@/app/api/contacts/route";
import { ContactsNotSetUpError, contactStore, memoryContactStore, type ContactStore } from "@/lib/contacts-store";

vi.mock("@/lib/contacts-store", async (original) => ({ ...(await original<typeof import("@/lib/contacts-store")>()), contactStore: vi.fn() }));

let store: ContactStore;
beforeEach(() => {
  store = memoryContactStore();
  vi.mocked(contactStore).mockImplementation(() => store);
});

const request = (method: string, body?: unknown) =>
  new NextRequest("http://localhost/api/contacts", { method, body: body === undefined ? undefined : JSON.stringify(body) });
const list = async (company: string) => (await GET(new NextRequest(`http://localhost/api/contacts?company=${encodeURIComponent(company)}`))).json();
const priya = { company: "Harborline", name: "Priya Raman", title: "Senior Recruiter" };
const add = async (over: Record<string, unknown> = {}) => POST(request("POST", { ...priya, ...over }));
const added = async (over: Record<string, unknown> = {}) => (await (await add(over)).json()).contact;

describe("GET /api/contacts", () => {
  it("needs a company", async () => {
    expect((await GET(new NextRequest("http://localhost/api/contacts"))).status).toBe(400);
  });
  it("lists nothing for a company with no contacts", async () => {
    expect(await list("Harborline")).toEqual({ contacts: [] });
  });
  it("finds a company's contacts under another spelling", async () => {
    await add();
    expect((await list("The Harborline, Inc.")).contacts).toHaveLength(1);
  });
  it("says so when contacts aren't set up", async () => {
    vi.mocked(contactStore).mockImplementation(() => ({ ...store, list: async () => { throw new ContactsNotSetUpError(); } }));
    const response = await GET(new NextRequest("http://localhost/api/contacts?company=Harborline"));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ notSetUp: true, error: expect.stringContaining("contacts database update") });
  });
});

describe("GET /api/contacts/all", () => {
  it("lists nobody before anyone is added", async () => {
    expect(await (await GET_ALL()).json()).toEqual({ contacts: [] });
  });
  it("lists people at every company", async () => {
    await add();
    await add({ company: "Tidewell", name: "Jonah Feld" });
    const { contacts } = await (await GET_ALL()).json();
    expect(contacts.map((c: { company: string }) => c.company).sort()).toEqual(["Harborline", "Tidewell"]);
  });
  it("says so when contacts aren't set up", async () => {
    vi.mocked(contactStore).mockImplementation(() => ({ ...store, listAll: async () => { throw new ContactsNotSetUpError(); } }));
    expect((await GET_ALL()).status).toBe(503);
  });
});

describe("POST /api/contacts", () => {
  it("adds a contact, filling what wasn't given", async () => {
    const response = await add({ title: undefined });
    expect(response.status).toBe(201);
    expect((await response.json()).contact).toMatchObject({ name: "Priya Raman", title: "", origin: "you", messagedOn: null, jobId: null });
  });

  it.each([
    [{}], [{ company: "Harborline" }], [{ ...priya, name: "  " }], [{ ...priya, name: "..." }],
    [{ ...priya, link: "javascript:alert(1)" }], [{ ...priya, sourceUrl: "ftp://example.com" }],
    [{ ...priya, extra: true }], [{ ...priya, messagedOn: "yesterday" }],
  ])("refuses %j with 400", async (body) => {
    const response = await POST(request("POST", body));
    expect(response.status).toBe(400);
    expect(typeof (await response.json()).error).toBe("string");
  });

  it("refuses the same person, even when told they differ", async () => {
    const first = await added();
    const response = await add({ name: "priya raman", differentPerson: true });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ match: "same", existing: { id: first.id } });
  });

  it("asks about a namesake, then adds them when told they differ", async () => {
    await add();
    const asked = await add({ title: "Designer" });
    expect(asked.status).toBe(409);
    expect(await asked.json()).toMatchObject({ match: "possible", existing: { title: "Senior Recruiter" } });
    expect((await add({ title: "Designer", differentPerson: true })).status).toBe(201);
  });

  it("reports a repeat the database caught as the same person", async () => {
    const first = await added();
    // Both requests read the list before either wrote.
    const real = store.list;
    let calls = 0;
    vi.mocked(contactStore).mockImplementation(() => ({ ...store, list: async (key) => (calls++ === 0 ? [] : real(key)) }));
    const response = await add();
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ match: "same", existing: { id: first.id } });
  });

  it("puts a removed contact back with the same details", async () => {
    const back = await added({ addedAt: "2026-12-01T10:00:00.000Z", messagedOn: "2026-12-02", note: "Sam referred me", origin: "posting", reason: "Named" });
    expect(back).toMatchObject({ createdAt: "2026-12-01T10:00:00.000Z", messagedOn: "2026-12-02", note: "Sam referred me", origin: "posting" });
  });
});

describe("PATCH /api/contacts", () => {
  const patch = (body: unknown) => PATCH(request("PATCH", body));

  it("marks a contact messaged and not messaged", async () => {
    const { id } = await added();
    expect((await (await patch({ id, messagedOn: "2026-12-30" })).json()).contact.messagedOn).toBe("2026-12-30");
    expect((await (await patch({ id, messagedOn: null })).json()).contact.messagedOn).toBeNull();
  });
  it("answers 404 for an unknown id", async () => {
    expect((await patch({ id: "nope", note: "x" })).status).toBe(404);
  });
  it("refuses a change that makes two contacts the same person", async () => {
    await add();
    const { id } = await added({ name: "Jonah Feld" });
    const response = await patch({ id, name: "Priya Raman" });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ match: "same" });
  });
  it("refuses fields it doesn't edit", async () => {
    const { id } = await added();
    expect((await patch({ id, company: "Tidewell" })).status).toBe(400);
  });
});

describe("DELETE /api/contacts", () => {
  it("removes a contact, then answers 404", async () => {
    const { id } = await added();
    expect((await DELETE(request("DELETE", { id }))).status).toBe(200);
    expect((await list("Harborline")).contacts).toEqual([]);
    expect((await DELETE(request("DELETE", { id }))).status).toBe(404);
  });
  it("needs an id", async () => {
    expect((await DELETE(request("DELETE", {}))).status).toBe(400);
  });
});
