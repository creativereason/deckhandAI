import { describe, expect, it, vi } from "vitest";
import { listDeletedJobs, restoreDeletedJobs } from "@/lib/deleted-jobs";
import type { DeletedJobStore, DeletedRow, Deletion } from "@/lib/deleted-jobs-store";
import type { JobsData } from "@/lib/jobs";

const emptyBoard = (): JobsData => ({ applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [] });
const row = (id: string, over: Partial<DeletedRow> = {}): DeletedRow => ({
  id, section: "prospect", company: `Company ${id}`, role: "Designer", url: null, fit: null, status: null,
  deleted_at: "2026-12-20T10:00:00Z", ...over,
});
const event = (job_id: string, actor: string, created_at = "2026-12-20T10:00:00Z"): Deletion => ({ job_id, actor, created_at });

function storeWith(rows: DeletedRow[], events: Deletion[] = []) {
  const restore = vi.fn(async (ids: string[]) => ids.length);
  const store: DeletedJobStore = { list: async () => rows, deletions: async () => events, restore };
  return { store, restore };
}

const boardWith = (job: Record<string, unknown>, section: keyof JobsData = "prospect"): JobsData =>
  ({ ...emptyBoard(), [section]: [job] }) as JobsData;

describe("listDeletedJobs", () => {
  // Z — Zero
  it("returns nothing when nothing was deleted", async () => {
    await expect(listDeletedJobs(storeWith([]).store, emptyBoard())).resolves.toEqual([]);
  });

  it("returns 'unknown' as the deleter when a job has no event", async () => {
    const [job] = await listDeletedJobs(storeWith([row("a")]).store, emptyBoard());
    expect(job.deletedBy).toEqual({ kind: "unknown" });
  });

  // O — One
  it("returns the job's fields and leaves out an empty fit and status", async () => {
    const [job] = await listDeletedJobs(storeWith([row("a")], [event("a", "user")]).store, emptyBoard());
    expect(job).toEqual({ id: "a", section: "prospect", company: "Company a", role: "Designer", deletedAt: "2026-12-20T10:00:00Z", deletedBy: { kind: "you" } });
  });

  it("returns fit and status when the row has them", async () => {
    const [job] = await listDeletedJobs(storeWith([row("a", { fit: "good", status: "screening" })]).store, emptyBoard());
    expect(job).toMatchObject({ fit: "good", status: "screening" });
  });

  // M — Many
  it("returns jobs newest deleted first", async () => {
    const rows = [row("old", { deleted_at: "2026-11-01T00:00:00Z" }), row("new")];
    const jobs = await listDeletedJobs(storeWith(rows).store, emptyBoard());
    expect(jobs.map((j) => j.id)).toEqual(["new", "old"]);
  });

  it.each([
    ["user", { kind: "you" }],
    ["unknown", { kind: "unknown" }],
    ["scraper", { kind: "named", name: "Job scraper" }],
    ["Duet", { kind: "named", name: "Duet" }],
  ])("returns the deleter for actor %s", async (actor, expected) => {
    const [job] = await listDeletedJobs(storeWith([row("a")], [event("a", actor)]).store, emptyBoard());
    expect(job.deletedBy).toEqual(expected);
  });

  // B — Boundary: deleted, restored and deleted again
  it("returns the deleter from the job's latest delete event", async () => {
    const events = [event("a", "Duet", "2026-12-22T00:00:00Z"), event("a", "user", "2026-12-01T00:00:00Z")];
    const [job] = await listDeletedJobs(storeWith([row("a")], events).store, emptyBoard());
    expect(job.deletedBy).toEqual({ kind: "named", name: "Duet" });
  });

  it("returns the live job when the board already has the same one", async () => {
    const board = boardWith({ id: "live", company: "Company a", role: "Designer", url: "" }, "applied");
    const [job] = await listDeletedJobs(storeWith([row("a")]).store, board);
    expect(job.onBoard).toEqual({ id: "live", section: "applied", company: "Company a", role: "Designer" });
  });

  it("returns no live job when the match is only possible", async () => {
    const board = boardWith({ company: "Company a", role: "Designer", url: "https://x.test/2" });
    const [job] = await listDeletedJobs(storeWith([row("a", { url: "https://x.test/1" })]).store, board);
    expect(job.onBoard).toBeUndefined();
  });

  // E — Exception
  it("throws when the store cannot be read", async () => {
    const store: DeletedJobStore = { ...storeWith([]).store, list: async () => { throw new Error("down"); } };
    await expect(listDeletedJobs(store, emptyBoard())).rejects.toThrow("down");
  });
});

describe("restoreDeletedJobs", () => {
  // Z — Zero
  it("writes nothing when the ids are not deleted jobs", async () => {
    const { store, restore } = storeWith([row("a")]);
    await expect(restoreDeletedJobs(store, emptyBoard(), ["nope"])).resolves.toEqual({ restored: 0, skipped: 0 });
    expect(restore).not.toHaveBeenCalled();
  });

  // O — One
  it("restores a deleted job that is not on the board", async () => {
    const { store, restore } = storeWith([row("a"), row("b")]);
    await expect(restoreDeletedJobs(store, emptyBoard(), ["a"])).resolves.toEqual({ restored: 1, skipped: 0 });
    expect(restore).toHaveBeenCalledWith(["a"]);
  });

  it("skips a job that is already on the board and writes nothing", async () => {
    const { store, restore } = storeWith([row("a")]);
    const board = boardWith({ company: "Company a", role: "Designer", url: "" });
    await expect(restoreDeletedJobs(store, board, ["a"])).resolves.toEqual({ restored: 0, skipped: 1 });
    expect(restore).not.toHaveBeenCalled();
  });

  // B — Boundary: two deleted copies of one job never both come back
  it("restores only the newest of two deleted copies of one job", async () => {
    const older = row("older", { company: "Acme", deleted_at: "2026-11-01T00:00:00Z" });
    const newer = row("newer", { company: "Acme" });
    const { store, restore } = storeWith([older, newer]);
    await expect(restoreDeletedJobs(store, emptyBoard(), ["older", "newer"])).resolves.toEqual({ restored: 1, skipped: 1 });
    expect(restore).toHaveBeenCalledWith(["newer"]);
  });

  // I — Interface: the count is what the database changed
  it("returns the number of rows the store changed", async () => {
    const { store, restore } = storeWith([row("a"), row("b")]);
    restore.mockResolvedValueOnce(1);
    await expect(restoreDeletedJobs(store, emptyBoard(), ["a", "b"])).resolves.toEqual({ restored: 1, skipped: 0 });
  });
});
