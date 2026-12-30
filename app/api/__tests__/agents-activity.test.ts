import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/agents/activity/route";
import { getSession } from "@/lib/auth";
import { dataBackend } from "@/lib/data-backend";
import { createAgent, revokeAgent } from "@/lib/agents";
import { WorkNotSetUp } from "@/lib/agent-work-store";
import type { BotActivityReply } from "@/components/ai-page/bot-activity-types";
import { createSupabaseRepository } from "@/lib/job-repository";
import { jobsDataToRows } from "@/lib/jobs-mapping";
import { fakeAgentStore } from "@/lib/__tests__/helpers/fake-agent-store";
import { fakeAgentWorkStore } from "@/lib/__tests__/helpers/fake-agent-work-store";
import { fakeJobStore } from "@/lib/__tests__/helpers/fake-job-store";

let agents = fakeAgentStore();
let jobs = fakeJobStore();
let work = fakeAgentWorkStore();
vi.mock("@/lib/auth", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/data-backend", () => ({ dataBackend: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => ({}) }));
vi.mock("@/lib/supabase-agent-store", () => ({ createAgentStore: () => agents }));
vi.mock("@/lib/jobs-repository", () => ({ jobRepository: () => createSupabaseRepository(jobs.store) }));
vi.mock("@/lib/agent-work-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/agent-work-store")>()),
  agentWorkStore: () => work.store,
}));
vi.mock("@/lib/config-repository", () => ({ readConfig: async () => ({ ai_features: { summary: "bots" } }) }));

const EMPTY = { applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [] };
const ZERO = { added: 0, kept: 0, scored: 0, refused: 0 };
const reply = async () => (await GET()).json() as Promise<BotActivityReply>;

beforeEach(() => {
  agents = fakeAgentStore();
  jobs = fakeJobStore();
  work = fakeAgentWorkStore();
  vi.mocked(getSession).mockResolvedValue({ authenticated: true } as never);
  vi.mocked(dataBackend).mockReturnValue("supabase");
});

describe("GET /api/agents/activity", () => {
  it("returns no bots and nothing waiting on a new board", async () => {
    expect(await reply()).toEqual({
      available: true,
      bots: [],
      work: [
        { kind: "summary", waiting: 0, worker: "bots", bots: [] },
        { kind: "score", waiting: 0, worker: "deckhand", bots: [] },
      ],
    });
  });

  it("gives each active bot its week and last 24 hours, and names who can take each kind", async () => {
    const { agent } = await createAgent(agents, { name: "Muse", scopes: ["jobs:edit"] });
    await createAgent(agents, { name: "Duet", scopes: ["jobs:read"] });
    const gone = await createAgent(agents, { name: "Old", scopes: ["jobs:edit"] });
    await revokeAgent(agents, gone.agent.id);
    jobs = fakeJobStore(jobsDataToRows({ ...EMPTY, pending: [{ company: "Acme", role: "Lead", salary: "", notes: "", url: "", fit: "good" }] } as never));
    const counts = { added: 3, kept: 1, scored: 2, refused: 1 };
    const activity = vi.spyOn(work.store, "activity").mockResolvedValueOnce([{ agentId: agent.id, ...counts }]).mockResolvedValueOnce([]);

    const body = await reply();

    expect(body).toMatchObject({
      available: true,
      bots: [{ agentId: agent.id, name: "Muse", week: counts, day: ZERO }, { name: "Duet", week: ZERO, day: ZERO }],
      work: [{ kind: "summary", waiting: 1, bots: ["Muse"] }, { kind: "score", waiting: 0, bots: ["Muse"] }],
    });
    const [week, day] = activity.mock.calls.map(([since]) => Date.now() - Date.parse(since));
    expect(Math.round(week / 3_600_000)).toBe(168);
    expect(Math.round(day / 3_600_000)).toBe(24);
  });

  it("says it isn't available when the tables are missing", async () => {
    vi.spyOn(work.store, "activity").mockRejectedValue(new WorkNotSetUp());
    expect(await reply()).toEqual({ available: false });
  });

  it("returns 401 without a signed-in session", async () => {
    vi.mocked(getSession).mockResolvedValue({} as never);
    expect((await GET()).status).toBe(401);
  });

  it("returns 409 when the backend is not Supabase", async () => {
    vi.mocked(dataBackend).mockReturnValue("github");
    expect((await GET()).status).toBe(409);
  });

  it("returns 500 when reading fails for another reason", async () => {
    vi.spyOn(work.store, "activity").mockRejectedValue(new Error("boom"));
    expect((await GET()).status).toBe(500);
  });
});
