import { describe, expect, it } from "vitest";
import { createJsonRepository, createSupabaseRepository } from "@/lib/job-repository";
import { jobsDataToRows, type JobRow } from "@/lib/jobs-mapping";
import type { JobsData } from "@/lib/jobs";
import type { JobRowStore } from "@/lib/supabase-jobs";
import { describeJobRepositoryContract } from "./helpers/job-repository-contract";

const EMPTY: JobsData = { applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [] };

/** In-memory jobs table with soft delete, like the real one. */
function fakeStore(): { store: JobRowStore; load(rows: JobRow[]): void } {
  const rows = new Map<string, JobRow>();
  const deleted = new Set<string>();
  const store: JobRowStore = {
    selectAll: async () => [...rows.values()].filter((r) => !deleted.has(r.id)),
    insert: async (batch) => batch.forEach((r) => rows.set(r.id, r)),
    update: async (batch) => batch.forEach((r) => rows.set(r.id, r)),
    softDelete: async (ids) => ids.forEach((id) => deleted.add(id)),
    selectForMatching: async () =>
      [...rows.values()].map(({ id, section, company, role, url }) => ({ id, section, company, role, url: url ?? "", archived: deleted.has(id) })),
    findExisting: async ({ url, company, role }) =>
      [...rows.values()]
        .filter((r) => (url !== "" && r.url === url) || (r.company === company && r.role === role))
        .map((r) => ({ id: r.id, section: r.section, deleted: deleted.has(r.id) })),
  };
  return { store, load: (initial) => initial.forEach((r) => rows.set(r.id, r)) };
}

describeJobRepositoryContract("supabase rows", () => {
  const { store, load } = fakeStore();
  return {
    repo: createSupabaseRepository(store),
    seed: async (board) => load(jobsDataToRows({ ...EMPTY, ...board })),
  };
});

describeJobRepositoryContract("JSON file", () => {
  let board: JobsData = structuredClone(EMPTY);
  return {
    repo: createJsonRepository({ read: async () => structuredClone(board), write: async (next) => { board = structuredClone(next); } }),
    seed: async (initial) => { board = { ...structuredClone(EMPTY), ...structuredClone(initial) }; },
  };
});

describe("JobRepository soft delete (Supabase rows only)", () => {
  // B — Boundary: removing a job must not let it be re-added by an agent
  it("lists an archived row for matching and says it is archived", async () => {
    const { store, load } = fakeStore();
    load(jobsDataToRows({ applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [{ company: "Acme", role: "A", url: "" }] } as never));
    const [{ id }] = await store.selectAll();
    await store.softDelete([id]);

    expect(await createSupabaseRepository(store).listForMatching()).toMatchObject([{ id, archived: true }]);
  });

  it("still finds a job that was archived, and says so", async () => {
    const { store } = fakeStore();
    const repo = createSupabaseRepository(store);
    const id = await repo.add("prospect", { company: "Acme", role: "A", url: "https://x.test/1", salary: "", notes: "" });
    await repo.archive({ id: id! });

    expect(await repo.findExisting({ url: "https://x.test/1", company: "Acme", role: "A" })).toEqual({ id, section: "prospect", deleted: true });
  });

  it("prefers a live job over an archived one with the same company and role", async () => {
    const { store } = fakeStore();
    const repo = createSupabaseRepository(store);
    const old = await repo.add("prospect", { company: "Acme", role: "A", url: "", salary: "", notes: "" });
    await repo.archive({ id: old! });
    const live = await repo.add("pending", { company: "Acme", role: "A", url: "", salary: "", notes: "" });

    expect((await repo.findExisting({ url: "", company: "Acme", role: "A" }))?.id).toBe(live);
  });
});

describe("JSON file job ids", () => {
  const legacy = (): JobsData => ({
    ...structuredClone(EMPTY),
    prospect: [
      { company: "Acme", role: "A", fit: "good", salary: "", notes: "", url: "" },
      { company: "Acme", role: "A", fit: "good", salary: "", notes: "", url: "" },
    ],
  });
  const fileBacked = (initial: JobsData) => {
    const file = { board: initial, writes: 0 };
    const repo = createJsonRepository({ read: async () => structuredClone(file.board), write: async (next) => { file.writes++; file.board = structuredClone(next); } });
    return { repo, file };
  };
  const ids = (board: JobsData) => board.prospect.map((j) => j.id);

  // B — Boundary: reading must never write, yet ids must hold still between requests
  it("gives jobs saved without ids the same ids on every read, without writing", async () => {
    const { repo, file } = fileBacked(legacy());

    expect(ids(await repo.readBoard())).toEqual(ids(await repo.readBoard()));
    expect(file.writes).toBe(0);
  });

  it("stores the ids with the first change, so editing a job does not change its id", async () => {
    const { repo, file } = fileBacked(legacy());
    const before = ids(await repo.readBoard());

    await repo.patch([{ target: { id: before[0] }, updates: { notes: "edited" } }]);

    expect(ids(file.board)).toEqual(before);
    expect(ids(await repo.readBoard())).toEqual(before);
  });

  it("replaces an id that was copied onto a second job by hand", async () => {
    const board = legacy();
    board.prospect.forEach((j) => (j.id = "copied"));
    const { repo } = fileBacked(board);

    const read = ids(await repo.readBoard());

    expect(read[0]).toBe("copied");
    expect(read[1]).not.toBe("copied");
  });
});
