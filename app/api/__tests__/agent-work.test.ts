import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as waitingRoute from "@/app/api/agent/v1/work/route";
import * as claimRoute from "@/app/api/agent/v1/work/claim/route";
import * as releaseRoute from "@/app/api/agent/v1/work/release/route";
import * as scoreRoute from "@/app/api/agent/v1/jobs/[id]/score/route";
import { createAgent } from "@/lib/agents";
import type { AgentScope } from "@/lib/agent-scopes";
import { createSupabaseRepository } from "@/lib/job-repository";
import { jobsDataToRows } from "@/lib/jobs-mapping";
import { fakeAgentStore } from "@/lib/__tests__/helpers/fake-agent-store";
import { fakeAgentWorkStore } from "@/lib/__tests__/helpers/fake-agent-work-store";
import { fakeJobStore } from "@/lib/__tests__/helpers/fake-job-store";

let agents = fakeAgentStore();
let jobs = fakeJobStore();
let work = fakeAgentWorkStore();
vi.mock("@/lib/data-backend", () => ({ dataBackend: () => "supabase" }));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => ({}) }));
vi.mock("@/lib/supabase-agent-store", () => ({ createAgentStore: () => agents }));
vi.mock("@/lib/jobs-repository", () => ({ jobRepository: () => createSupabaseRepository(jobs.store) }));
vi.mock("@/lib/agent-work-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/agent-work-store")>()),
  agentWorkStore: () => work.store,
}));
vi.mock("@/lib/config-repository", () => {
  const read = async () => ({ ai_features: { summary: "bots" }, ai: { provider: "ollama" } });
  return { readConfig: read, readSavedConfig: read };
});
vi.mock("@/lib/score", () => ({ scorePendingJob: async () => ({ fit: "good", rationale: "ok" }) }));

const EMPTY = { applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [] };
let id = "";

async function request(method: string, scopes: AgentScope[], body?: unknown) {
  const { key } = await createAgent(agents, { name: `Bot ${scopes.join(" ")}`, scopes });
  return new NextRequest("http://localhost/api/agent/v1/work", { method, headers: { Authorization: `Bearer ${key}` }, body: body ? JSON.stringify(body) : undefined });
}
const none = { params: Promise.resolve({}) };
const job = () => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  process.env.AGENT_RATE_LIMIT = "1000";
  agents = fakeAgentStore();
  work = fakeAgentWorkStore();
  jobs = fakeJobStore(jobsDataToRows({ ...EMPTY, pending: [{ company: "Acme", role: "Lead", url: "", salary: "", notes: "" }] } as never));
  id = [...jobs.rows.keys()][0];
});

describe("shared work routes", () => {
  it("returns 403 without jobs:edit", async () => {
    expect((await waitingRoute.GET(await request("GET", ["jobs:read"]), none)).status).toBe(403);
    expect((await claimRoute.POST(await request("POST", ["jobs:evaluate"], { id, kind: "summary" }), none)).status).toBe(403);
  });

  it("lists, claims and releases one item", async () => {
    const listed = await (await waitingRoute.GET(await request("GET", ["jobs:edit"]), none)).json();
    expect(listed.work).toMatchObject([{ id, kind: "summary" }]);
    expect((await claimRoute.POST(await request("POST", ["jobs:edit", "jobs:read"], { id, kind: "summary" }), none)).status).toBe(200);
    expect((await releaseRoute.POST(await request("POST", ["jobs:edit", "jobs:archive"], { id, kind: "summary" }), none)).status).toBe(200);
  });
});

describe("POST /api/agent/v1/jobs/[id]/score", () => {
  it("returns 403 without jobs:evaluate", async () => {
    expect((await scoreRoute.POST(await request("POST", ["jobs:read", "jobs:edit"]), job())).status).toBe(403);
    expect(work.attempts).toEqual([]);
  });

  it("scores the job for a bot that may ask", async () => {
    const res = await scoreRoute.POST(await request("POST", ["jobs:evaluate"]), job());
    expect(res.status).toBe(200);
    expect((await res.json()).job).toMatchObject({ fit: "good", scoreRationale: "ok" });
  });
});
