import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as targetsRoute from "@/app/api/agent/v1/targets/route";
import * as checkRoute from "@/app/api/agent/v1/jobs/check/route";
import * as mcpRoute from "@/app/api/mcp/route";
import { createAgent } from "@/lib/agents";
import type { AgentScope } from "@/lib/agent-scopes";
import { createSupabaseRepository } from "@/lib/job-repository";
import { jobsDataToRows } from "@/lib/jobs-mapping";
import type { JobsData } from "@/lib/jobs";
import { fakeAgentStore } from "@/lib/__tests__/helpers/fake-agent-store";
import { fakeJobStore } from "@/lib/__tests__/helpers/fake-job-store";

let agents = fakeAgentStore();
let jobs = fakeJobStore();
vi.mock("@/lib/data-backend", () => ({ dataBackend: () => "supabase" }));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => ({}) }));
vi.mock("@/lib/supabase-agent-store", () => ({ createAgentStore: () => agents }));
vi.mock("@/lib/jobs-repository", () => ({ jobRepository: vi.fn(() => createSupabaseRepository(jobs.store)) }));
vi.mock("@/lib/config-repository", () => ({
  readConfig: async () => ({ candidate: { email: "private@x.test" }, preferences: { titles: ["Head of Design"] } }),
}));

const EMPTY: JobsData = { applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [] };
const job = (role: string, url = "") => ({ company: "Acme", role, fit: "good", salary: "", notes: "private notes", url });
const seed = (board: Partial<JobsData>) => { jobs = fakeJobStore(jobsDataToRows({ ...EMPTY, ...board })); };
const none = { params: Promise.resolve({}) };

async function agentWith(scopes: AgentScope[]) {
  const { key } = await createAgent(agents, { name: "Muse", scopes });
  return { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
}
const get = (headers: Record<string, string>) => new NextRequest("http://localhost/api/agent/v1/targets", { headers });
const post = (path: string, headers: Record<string, string>, body: unknown) =>
  new NextRequest(`http://localhost${path}`, { method: "POST", headers, body: JSON.stringify(body) });
const check = async (headers: Record<string, string>, listings: unknown) => checkRoute.POST(post("/api/agent/v1/jobs/check", headers, { listings }), none);
const tool = async (headers: Record<string, string>, name: string, args: unknown) => {
  const res = await mcpRoute.POST(post("/api/mcp", headers, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }), none);
  return (await res.json()) as { result?: { content: { text: string }[] }; error?: { code: number } };
};

beforeEach(() => {
  agents = fakeAgentStore();
  seed({});
  process.env.AGENT_RATE_LIMIT = "1000";
});

describe("GET /api/agent/v1/targets", () => {
  it("returns 401 without a key and 403 without profile:read_targets", async () => {
    expect((await targetsRoute.GET(get({}), none)).status).toBe(401);
    expect((await targetsRoute.GET(get(await agentWith(["jobs:read", "jobs:add_pending"])), none)).status).toBe(403);
  });

  it("returns the targets and no contact details", async () => {
    const body = await (await targetsRoute.GET(get(await agentWith(["profile:read_targets"])), none)).json();

    expect(body.targets.titles).toEqual(["Head of Design"]);
    expect(JSON.stringify(body)).not.toContain("private@x.test");
  });

  it("is the same answer over MCP, and hidden without the scope", async () => {
    const allowed = await tool(await agentWith(["profile:read_targets"]), "get_targets", {});
    agents = fakeAgentStore();
    const refused = await tool(await agentWith(["jobs:read"]), "get_targets", {});

    expect(JSON.parse(allowed.result!.content[0].text).targets.titles).toEqual(["Head of Design"]);
    expect(refused.error?.code).toBe(-32602);
  });
});

describe("POST /api/agent/v1/jobs/check", () => {
  it("returns 401 without a key and 403 without jobs:read", async () => {
    expect((await check({}, [job("A")])).status).toBe(401);
    expect((await check(await agentWith(["jobs:add_pending"]), [{ company: "Acme", role: "A" }])).status).toBe(403);
  });

  // Z — Zero, then E: the batch limits and strict shape
  it.each([
    ["no listings", []],
    ["101 listings", Array.from({ length: 101 }, (_, i) => ({ company: "Acme", role: `R${i}` }))],
    ["an unknown field", [{ company: "Acme", role: "A", notes: "x" }]],
    ["a blank role", [{ company: "Acme", role: " " }]],
  ])("returns 400 for %s", async (_name, listings) => {
    expect((await check(await agentWith(["jobs:read"]), listings)).status).toBe(400);
  });

  // M — Many
  it("says which are tracked, possible or new, archived jobs included, without notes", async () => {
    seed({ prospect: [job("Designer", "https://x.test/1")] as never, passed: [job("Lead", "https://x.test/2")] as never });
    jobs.deleted.add([...jobs.rows.values()].find((r) => r.role === "Lead")!.id);

    const body = await (await check(await agentWith(["jobs:read"]), [
      { company: "Acme", role: "Whatever", url: "https://x.test/1?utm_source=mail" },
      { company: "Acme Inc", role: "Lead" },
      { company: "Acme", role: "Designer", url: "https://x.test/other" },
      { company: "Other", role: "Designer" },
    ])).json();

    expect(body.results.map((r: { status: string }) => r.status)).toEqual(["tracked", "tracked", "possible", "new"]);
    expect(body.results[0]).toMatchObject({ url: "https://x.test/1", match: { section: "prospect", archived: false } });
    expect(body.results[1].match).toEqual({ id: expect.any(String), section: "passed", archived: true, reason: "names" });
    expect(body.results[0].match.reason).toBe("url");
    expect(body.results[2].match.reason).toBe("names");
    expect(body.results[2].match).toMatchObject({ section: "prospect", role: "Designer", url: "https://x.test/1" });
    expect(JSON.stringify(body)).not.toContain("private notes");
  });

  // B — Boundary
  it("flags a repeat inside the same request against its first appearance", async () => {
    const body = await (await check(await agentWith(["jobs:read"]), [
      { company: "Acme", role: "Sr Designer" },
      { company: "Other", role: "Writer" },
      { company: "Acme, Inc.", role: "Senior Designer" },
    ])).json();

    expect(body.results[2].repeatOf).toEqual({ index: 0, match: "same", reason: "names" });
    expect(body.results[0].repeatOf).toBeUndefined();
  });

  it("accepts a very long link rather than failing the batch", async () => {
    seed({ prospect: [job("Designer", "https://x.test/1")] as never });
    const auth = await agentWith(["jobs:read"]);

    const res = await check(auth, [
      { company: "A", role: "B", url: `https://x.test/1?utm_content=${"a".repeat(3000)}` },
      { company: "C", role: "D", url: `https://x.test/${"a".repeat(20_000)}` },
    ]);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.results.map((r: { status: string }) => r.status)).toEqual(["tracked", "new"]);
  });

  it("reads the jobs table once for the whole batch", async () => {
    const spy = vi.spyOn(jobs.store, "selectForMatching");

    await check(await agentWith(["jobs:read"]), [{ company: "A", role: "B" }, { company: "C", role: "D" }]);

    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("is the same answer over MCP", async () => {
    const answer = await tool(await agentWith(["jobs:read"]), "check_duplicates", { listings: [{ company: "A", role: "B" }] });

    expect(JSON.parse(answer.result!.content[0].text).results[0].status).toBe("new");
  });
});

describe("add_pending_job over MCP", () => {
  const listing = { company: "Acme", role: "Designer", url: "https://x.test/2" };

  it("refuses the same names with another link unless differentOpening is true", async () => {
    seed({ prospect: [job("Designer", "https://x.test/1")] as never });
    const auth = await agentWith(["jobs:add_pending"]);

    const refused = await tool(auth, "add_pending_job", listing);
    const added = await tool(auth, "add_pending_job", { ...listing, differentOpening: true });

    expect(JSON.parse(refused.result!.content[0].text).possibleDuplicate.url).toBe("https://x.test/1");
    expect(JSON.parse(added.result!.content[0].text).job.section).toBe("pending");
    expect(jobs.rows.size).toBe(2);
  });

  it.each([
    ["the same link", { ...listing, url: "https://x.test/1", differentOpening: true }],
    ["a flag that is not a boolean", { ...listing, differentOpening: "yes" }],
  ])("still refuses %s", async (_name, args) => {
    seed({ prospect: [job("Designer", "https://x.test/1")] as never });

    await tool(await agentWith(["jobs:add_pending"]), "add_pending_job", args);

    expect(jobs.rows.size).toBe(1);
  });
});
