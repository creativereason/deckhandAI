import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scoreJobOp } from "@/lib/agent-score";
import { WorkNotSetUp } from "@/lib/agent-work-store";
import { readSavedConfig } from "@/lib/config-repository";
import { hasAiKey } from "@/lib/ai-key";
import { scorePendingJob } from "@/lib/score";
import { createSupabaseRepository } from "@/lib/job-repository";
import { jobsDataToRows } from "@/lib/jobs-mapping";
import { fakeJobStore } from "@/lib/__tests__/helpers/fake-job-store";
import { fakeAgentWorkStore } from "@/lib/__tests__/helpers/fake-agent-work-store";

vi.mock("@/lib/config-repository", () => ({ readSavedConfig: vi.fn() }));
vi.mock("@/lib/ai-key", () => ({ hasAiKey: vi.fn() }));
vi.mock("@/lib/score", () => ({ scorePendingJob: vi.fn() }));

const EMPTY = { applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [] };
const pending = (role: string, extra = {}) => ({ company: "Acme", role, salary: "", notes: "", url: "", ...extra });

function setup(jobs: Record<string, unknown>[] = [pending("Designer")], section = "pending") {
  const table = fakeJobStore(jobsDataToRows({ ...EMPTY, [section]: jobs } as never));
  const work = fakeAgentWorkStore();
  const ids = [...table.rows.keys()];
  return { table, work, ids, repo: createSupabaseRepository(table.store), caller: { agentId: "bot-1", work: work.store } };
}

beforeEach(() => {
  vi.mocked(readSavedConfig).mockReset().mockResolvedValue({});
  vi.mocked(hasAiKey).mockReset().mockResolvedValue(true);
  vi.mocked(scorePendingJob).mockReset().mockResolvedValue({ fit: "strong", rationale: "Close match" });
});
afterEach(() => vi.unstubAllEnvs());

describe("scoreJobOp", () => {
  it("returns 404 for an id that is not a job", async () => {
    const { repo, caller } = setup([]);
    expect((await scoreJobOp(repo, caller, "nope")).status).toBe(404);
    expect((await scoreJobOp(repo, caller, "7f1c2f0e-3c1d-4b8e-9a52-1f0a5d6c7e11")).status).toBe(404);
  });

  it("scores a job in the inbox, saves it and counts the attempt", async () => {
    const { repo, caller, ids, table, work } = setup();
    const result = await scoreJobOp(repo, caller, ids[0]);
    expect(result).toMatchObject({ status: 200, body: { job: { fit: "strong", scoreRationale: "Close match" } } });
    expect(table.rows.get(ids[0])).toMatchObject({ fit: "strong", score_rationale: "Close match" });
    expect(work.attempts).toHaveLength(1);
  });

  it.each([{ fit: "weak" }, { scoreRationale: "Too junior" }])("returns the score a job already has (%j) without calling the AI", async (score) => {
    const { repo, caller, ids, work } = setup([pending("Designer", score)]);
    const result = await scoreJobOp(repo, caller, ids[0]);
    expect(result).toMatchObject({ status: 200, body: { alreadyScored: true, job: score } });
    expect(scorePendingJob).not.toHaveBeenCalled();
    expect(work.attempts).toEqual([]);
  });

  it("refuses a job outside the inbox", async () => {
    const { repo, caller, ids } = setup([pending("Designer")], "prospect");
    expect((await scoreJobOp(repo, caller, ids[0])).status).toBe(400);
    expect(scorePendingJob).not.toHaveBeenCalled();
  });

  it("refuses when scoring is turned off", async () => {
    vi.mocked(readSavedConfig).mockResolvedValue({ ai_features: { score: "off" } });
    const { repo, caller, ids } = setup();
    const result = await scoreJobOp(repo, caller, ids[0]);
    expect(result.status).toBe(403);
    expect(result.body.error).toMatch(/turned off/);
    expect(scorePendingJob).not.toHaveBeenCalled();
  });

  it("spends nothing when the settings can't be read", async () => {
    vi.mocked(readSavedConfig).mockResolvedValue(null);
    const { repo, caller, ids } = setup();
    expect((await scoreJobOp(repo, caller, ids[0])).status).toBe(503);
    expect(scorePendingJob).not.toHaveBeenCalled();
  });

  it("refuses with no AI key, before counting an attempt", async () => {
    vi.mocked(hasAiKey).mockResolvedValue(false);
    const { repo, caller, ids, work } = setup();
    const result = await scoreJobOp(repo, caller, ids[0]);
    expect(result.status).toBe(409);
    expect(result.body.error).toMatch(/AI key/);
    expect(work.attempts).toEqual([]);
  });

  it("refuses over the daily limit without calling the AI", async () => {
    vi.stubEnv("AGENT_SCORE_DAILY_LIMIT", "1");
    const { repo, caller, ids } = setup([pending("Designer"), pending("Writer")]);
    expect((await scoreJobOp(repo, caller, ids[0])).status).toBe(200);
    const result = await scoreJobOp(repo, caller, ids[1]);
    expect(result.status).toBe(429);
    expect(result.body.error).toMatch(/daily limit/i);
    expect(scorePendingJob).toHaveBeenCalledTimes(1);
  });

  it("uses a limit of 50 when none is set", async () => {
    const { repo, caller, ids } = setup();
    const reserve = vi.spyOn(caller.work, "reserveScore");
    await scoreJobOp(repo, caller, ids[0]);
    expect(reserve).toHaveBeenCalledWith("bot-1", ids[0], 50);
  });

  it("refuses while another bot holds the scoring claim", async () => {
    const { repo, caller, ids, work } = setup();
    await work.store.claim(ids[0], "score", "bot-2");
    expect((await scoreJobOp(repo, caller, ids[0])).status).toBe(409);
    expect(scorePendingJob).not.toHaveBeenCalled();
  });

  it("counts a failed AI call and saves nothing", async () => {
    vi.mocked(scorePendingJob).mockRejectedValue(new Error("secret provider detail"));
    const { repo, caller, ids, table, work } = setup();
    const result = await scoreJobOp(repo, caller, ids[0]);
    expect(result.status).toBe(502);
    expect(result.body.error).not.toMatch(/secret/);
    expect(table.rows.get(ids[0])!.fit).toBeFalsy();
    expect(work.attempts).toHaveLength(1);
  });

  it("keeps a score saved while the AI was working", async () => {
    const { repo, caller, ids } = setup();
    vi.mocked(scorePendingJob).mockImplementation(async () => {
      await repo.patch([{ target: { id: ids[0] }, updates: { fit: "weak" } }]);
      return { fit: "strong", rationale: "late" };
    });
    expect((await scoreJobOp(repo, caller, ids[0])).body).toMatchObject({ alreadyScored: true, job: { fit: "weak" } });
  });

  it("says what to do, and calls no AI, when the tables are missing", async () => {
    const { repo, caller, ids } = setup();
    vi.spyOn(caller.work, "reserveScore").mockRejectedValue(new WorkNotSetUp());
    const result = await scoreJobOp(repo, caller, ids[0]);
    expect(result.status).toBe(503);
    expect(result.body.error).toMatch(/20261231110000_agent_work\.sql/);
    expect(scorePendingJob).not.toHaveBeenCalled();
  });
});
