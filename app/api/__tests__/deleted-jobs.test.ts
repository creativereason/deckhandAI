import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/jobs/deleted/route";
import { POST } from "@/app/api/jobs/deleted/restore/route";
import { dataBackend } from "@/lib/data-backend";

const store = vi.hoisted(() => ({ list: vi.fn(), deletions: vi.fn(), restore: vi.fn() }));
vi.mock("@/lib/data-backend", () => ({ dataBackend: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ getSupabase: vi.fn(() => ({})) }));
vi.mock("@/lib/deleted-jobs-store", () => ({ createDeletedJobStore: vi.fn(() => store) }));
vi.mock("@/lib/jobs-repository", () => ({
  readJobs: vi.fn(async () => ({ applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [] })),
}));

const ID = "3f2b1c9e-8d7a-4e6b-9c1d-2a3b4c5d6e7f";
const row = { id: ID, section: "prospect", company: "Acme", role: "Designer", url: null, fit: null, status: null, deleted_at: "2026-12-20T10:00:00Z" };
const post = (body: unknown) =>
  POST(new NextRequest("http://test/api/jobs/deleted/restore", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

beforeEach(() => {
  vi.mocked(dataBackend).mockReturnValue("supabase");
  store.list.mockReset().mockResolvedValue([row]);
  store.deletions.mockReset().mockResolvedValue([]);
  store.restore.mockReset().mockResolvedValue(1);
});

describe("GET /api/jobs/deleted", () => {
  it("returns available false and reads nothing when the backend is not Supabase", async () => {
    vi.mocked(dataBackend).mockReturnValue("github");
    expect(await (await GET()).json()).toEqual({ available: false });
    expect(store.list).not.toHaveBeenCalled();
  });

  it("returns the deleted jobs on Supabase", async () => {
    const body = await (await GET()).json();
    expect(body).toMatchObject({ available: true, jobs: [{ id: ID, company: "Acme", deletedBy: { kind: "unknown" } }] });
  });
});

describe("POST /api/jobs/deleted/restore", () => {
  // Z — Zero
  it("returns 400 when there is no body", async () => {
    expect((await post("")).status).toBe(400);
  });

  it.each([
    ["no ids", { ids: [] }],
    ["an id that is not a UUID", { ids: ["1"] }],
    ["more than 500 ids", { ids: Array.from({ length: 501 }, () => ID) }],
    ["an unknown field", { ids: [ID], section: "applied" }],
  ])("returns 400 and writes nothing for %s", async (_name, body) => {
    expect((await post(body)).status).toBe(400);
    expect(store.restore).not.toHaveBeenCalled();
  });

  it("returns 409 with a plain message when the backend is not Supabase", async () => {
    vi.mocked(dataBackend).mockReturnValue("github");
    const res = await post({ ids: [ID] });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/Supabase/);
  });

  // O — One
  it("returns how many jobs were restored and skipped", async () => {
    expect(await (await post({ ids: [ID] })).json()).toEqual({ restored: 1, skipped: 0 });
    expect(store.restore).toHaveBeenCalledWith([ID]);
  });

  // E — Exception
  it("returns 500 with a plain message when the database fails", async () => {
    store.restore.mockRejectedValue(new Error("Supabase restore failed: secret detail"));
    const res = await post({ ids: [ID] });
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("Couldn't restore. Try again.");
  });
});
