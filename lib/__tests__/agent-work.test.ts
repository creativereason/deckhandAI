import { beforeEach, describe, expect, it, vi } from "vitest";
import { claimWorkOp, releaseWorkOp, waitingWorkOp } from "@/lib/agent-work";
import { editJobOp } from "@/lib/agent-job-ops";
import { WorkNotSetUp } from "@/lib/agent-work-store";
import { readConfig } from "@/lib/config-repository";
import type { AgentScope } from "@/lib/agent-scopes";
import { createSupabaseRepository } from "@/lib/job-repository";
import { jobsDataToRows } from "@/lib/jobs-mapping";
import { fakeJobStore } from "@/lib/__tests__/helpers/fake-job-store";
import { fakeAgentWorkStore } from "@/lib/__tests__/helpers/fake-agent-work-store";

vi.mock("@/lib/config-repository", () => ({ readConfig: vi.fn() }));

const EMPTY = { applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [] };
const pending = (role: string, extra = {}) => ({ company: "Acme", role, salary: "", notes: "", url: "", ...extra });
const BOTS = { ai_features: { summary: "bots" as const, score: "bots" as const } };

function setup(jobs: Record<string, unknown>[] = [pending("Designer")]) {
  const table = fakeJobStore(jobsDataToRows({ ...EMPTY, pending: jobs } as never));
  const work = fakeAgentWorkStore();
  const ids = [...table.rows.keys()];
  const bot = (agentId: string, scopes: AgentScope[] = ["jobs:edit"]) => ({ agentId, scopes, work: work.store });
  return { table, work, ids, repo: createSupabaseRepository(table.store), bot };
}
const items = (result: { body: Record<string, unknown> }) => result.body.work as Record<string, unknown>[];

beforeEach(() => vi.mocked(readConfig).mockReset().mockResolvedValue(BOTS));

describe("waitingWorkOp", () => {
  it("lists nothing for an empty inbox", async () => {
    const { repo, bot } = setup([]);
    expect(items(await waitingWorkOp(repo, bot("a"), {}))).toEqual([]);
  });

  it("lists a summary and a score for a bare job, with only what the work needs", async () => {
    const { repo, bot, ids } = setup([pending("Designer", { url: "https://acme.example/1", notes: "n".repeat(5000), salary: "200k" })]);
    const found = items(await waitingWorkOp(repo, bot("a"), {}));
    expect(found.map((w) => w.kind)).toEqual(["summary", "score"]);
    expect(Object.keys(found[0]).sort()).toEqual(["company", "id", "kind", "notes", "role", "url"]);
    expect(found[0]).toMatchObject({ id: ids[0], url: "https://acme.example/1" });
    expect((found[0].notes as string).length).toBe(2000);
  });

  it("skips work that is done, and honors kind and limit", async () => {
    const { repo, bot } = setup([pending("A", { aiSummary: "done" }), pending("B", { fit: "good" }), pending("C")]);
    expect(items(await waitingWorkOp(repo, bot("a"), { kind: "summary" })).map((w) => w.role)).toEqual(["B", "C"]);
    expect(items(await waitingWorkOp(repo, bot("a"), { kind: "score" })).map((w) => w.role)).toEqual(["A", "C"]);
    expect(items(await waitingWorkOp(repo, bot("a"), { limit: 1 }))).toHaveLength(1);
  });

  it("lists only kinds left for bots", async () => {
    vi.mocked(readConfig).mockResolvedValue({ ai_features: { summary: "bots" } });
    const { repo, bot } = setup();
    expect(items(await waitingWorkOp(repo, bot("a"), {})).map((w) => w.kind)).toEqual(["summary"]);
  });

  it("lists nothing for a bot that cannot edit", async () => {
    const { repo, bot } = setup();
    expect(items(await waitingWorkOp(repo, bot("a", ["jobs:read", "jobs:evaluate"]), {}))).toEqual([]);
  });

  it("hides what another bot holds and shows the holder its own claim", async () => {
    const { repo, bot, ids } = setup();
    await claimWorkOp(repo, bot("a"), { id: ids[0], kind: "summary" });
    expect(items(await waitingWorkOp(repo, bot("b"), {})).map((w) => w.kind)).toEqual(["score"]);
    expect(items(await waitingWorkOp(repo, bot("a"), {}))[0]).toHaveProperty("claimedByYouUntil");
  });

  it("rejects an unknown kind", async () => {
    const { repo, bot } = setup();
    expect((await waitingWorkOp(repo, bot("a"), { kind: "research" })).status).toBe(400);
  });

  it("says what to do when the tables are missing", async () => {
    const { repo, bot } = setup();
    const caller = bot("a");
    vi.spyOn(caller.work, "claims").mockRejectedValue(new WorkNotSetUp());
    expect((await waitingWorkOp(repo, caller, {})).status).toBe(503);
  });
});

describe("claimWorkOp", () => {
  it("gives an item to one bot only, and again after it expires", async () => {
    const { repo, bot, ids, work } = setup();
    const target = { id: ids[0], kind: "summary" };
    const first = await claimWorkOp(repo, bot("a"), target);
    expect(first).toMatchObject({ status: 200, body: { claimed: true, work: { id: ids[0] } } });
    expect(first.body).toHaveProperty("expiresAt");
    expect((await claimWorkOp(repo, bot("b"), target)).status).toBe(409);
    work.expire(ids[0], "summary");
    expect((await claimWorkOp(repo, bot("b"), target)).status).toBe(200);
  });

  it("refuses finished work, a job outside the inbox and work not left to bots", async () => {
    const { repo, bot, ids } = setup([pending("A", { aiSummary: "done" })]);
    expect((await claimWorkOp(repo, bot("a"), { id: ids[0], kind: "summary" })).status).toBe(409);
    await repo.save({ id: ids[0] }, { section: "prospect", job: pending("A") });
    expect((await claimWorkOp(repo, bot("a"), { id: ids[0], kind: "score" })).status).toBe(409);
    vi.mocked(readConfig).mockResolvedValue({});
    expect((await claimWorkOp(repo, bot("a"), { id: ids[0], kind: "score" })).status).toBe(403);
  });

  it("refuses a bad body", async () => {
    const { repo, bot } = setup();
    expect((await claimWorkOp(repo, bot("a"), {})).status).toBe(400);
  });
});

describe("releaseWorkOp", () => {
  it("frees the item for another bot, and never frees another bot's claim", async () => {
    const { repo, bot, ids } = setup();
    const target = { id: ids[0], kind: "summary" };
    await claimWorkOp(repo, bot("a"), target);
    await releaseWorkOp(bot("b"), target);
    expect((await claimWorkOp(repo, bot("b"), target)).status).toBe(409);
    await releaseWorkOp(bot("a"), target);
    expect((await claimWorkOp(repo, bot("b"), target)).status).toBe(200);
  });
});

describe("editJobOp with claims", () => {
  it("saves a claimed summary and releases the claim", async () => {
    const { repo, bot, ids, work } = setup();
    await claimWorkOp(repo, bot("a"), { id: ids[0], kind: "summary" });
    expect((await editJobOp(repo, ids[0], { aiSummary: "Mine" }, bot("a"))).status).toBe(200);
    expect(await work.store.claims()).toEqual([]);
    expect((await editJobOp(repo, ids[0], { aiSummary: "Better" }, bot("a"))).status).toBe(200);
  });

  it("refuses to finish work another bot holds, but allows other fields", async () => {
    const { repo, bot, ids, table } = setup();
    await claimWorkOp(repo, bot("a"), { id: ids[0], kind: "score" });
    expect((await editJobOp(repo, ids[0], { fit: "weak" }, bot("b"))).status).toBe(409);
    expect(table.rows.get(ids[0])!.fit).toBeFalsy();
    expect((await editJobOp(repo, ids[0], { notes: "hi", aiSummary: "s" }, bot("b"))).status).toBe(200);
  });

  it("refuses to overwrite what someone else saved while a claim was held, even after it moved on", async () => {
    const { repo, bot, ids, table, work } = setup();
    await claimWorkOp(repo, bot("a"), { id: ids[0], kind: "summary" });
    work.expire(ids[0], "summary");
    await claimWorkOp(repo, bot("b"), { id: ids[0], kind: "summary" });
    await editJobOp(repo, ids[0], { aiSummary: "B's" }, bot("b"));
    const late = await editJobOp(repo, ids[0], { aiSummary: "A's" }, bot("a"));
    expect(late.status).toBe(409);
    expect(table.rows.get(ids[0])!.ai_summary).toBe("B's");
  });

  it("leaves a bot without claims free to overwrite, as before", async () => {
    const { repo, bot, ids } = setup([pending("A", { aiSummary: "old" })]);
    expect((await editJobOp(repo, ids[0], { aiSummary: "new" }, bot("a"))).status).toBe(200);
  });

  it("saves as before when the claim table is missing", async () => {
    const { repo, bot, ids } = setup();
    const caller = bot("a");
    vi.spyOn(caller.work, "claims").mockRejectedValue(new WorkNotSetUp());
    expect((await editJobOp(repo, ids[0], { aiSummary: "new" }, caller)).status).toBe(200);
  });
});
