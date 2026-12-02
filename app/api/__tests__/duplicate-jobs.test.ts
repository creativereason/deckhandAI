// Issue #3, end to end: the real routes, chat tools and repository over a jobs.json that
// holds two jobs with the same company and role. Only the GitHub file itself is faked.
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, PATCH, POST } from "@/app/api/jobs/route";
import { DELETE as DISMISS, POST as REVIEW } from "@/app/api/scrape/review/route";
import { executeTool } from "@/lib/chat-tools";
import type { JobSection, JobsData } from "@/lib/jobs";

const file = vi.hoisted(() => ({ raw: "" }));

vi.mock("@/lib/github", () => ({
  githubRead: async () => file.raw,
  githubWrite: async (_path: string, raw: string) => { file.raw = raw; },
}));
vi.mock("@/lib/job-summary-server", () => ({ generateAiSummary: async () => "" }));

const twin = (notes: string) => ({ company: "Acme", role: "Designer", fit: "good", salary: "", notes, url: "" });

beforeEach(() => {
  vi.stubEnv("DATA_BACKEND", "github");
  file.raw = JSON.stringify({ prospect: [twin("first"), twin("second")], pending: [twin("one"), twin("two")] });
});

const send = (handler: (req: NextRequest) => Promise<Response>, method: string, body: unknown) =>
  handler(new NextRequest("http://localhost/api", { method, body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }));
const board = async () => (await (await GET()).json()) as JobsData;
const notes = async (section: JobSection) => (await board())[section].map((j) => (j as { notes: string }).notes);
const secondId = async (section: JobSection) => (await board())[section][1].id!;
const byName = { section: "prospect", company: "Acme", role: "Designer" };

describe("/api/jobs with duplicate jobs", () => {
  it("edits only the job whose id was sent", async () => {
    await send(PATCH, "PATCH", { ...byName, id: await secondId("prospect"), updates: { notes: "edited" } });

    expect(await notes("prospect")).toEqual(["first", "edited"]);
  });

  it("moves only the job whose id was sent", async () => {
    await send(DELETE, "DELETE", { ...byName, id: await secondId("prospect"), targetSection: "passed" });

    expect(await notes("prospect")).toEqual(["first"]);
    expect(await notes("passed")).toEqual(["second"]);
  });

  it("deletes only the job whose id was sent", async () => {
    await send(DELETE, "DELETE", { ...byName, id: await secondId("prospect") });

    expect(await notes("prospect")).toEqual(["first"]);
  });

  it.each([
    ["PATCH", PATCH, { ...byName, updates: { notes: "edited" } }],
    ["DELETE", DELETE, byName],
  ] as const)("answers 409 with the candidates to a %s by name, and changes nothing", async (method, handler, body) => {
    const response = await send(handler, method, body);

    expect(response.status).toBe(409);
    expect((await response.json()).matches).toHaveLength(2);
    expect(await notes("prospect")).toEqual(["first", "second"]);
  });
});

describe("POST /api/jobs and a listing that is already tracked", () => {
  const add = (job: Record<string, unknown>) => send(POST, "POST", { section: "prospect", job });

  it("answers 409 for the same company, role and URL, and adds nothing", async () => {
    const response = await add(twin("third"));

    expect(response.status).toBe(409);
    expect((await response.json()).existing.id).toEqual(expect.any(String));
    expect(await notes("prospect")).toHaveLength(2);
  });

  it("adds a second opening with the same title when its URL differs", async () => {
    const response = await add({ ...twin("third"), url: "https://x.test/2" });

    expect(response.status).toBe(200);
    expect(await notes("prospect")).toHaveLength(3);
  });
});

describe("/api/scrape/review with duplicate inbox jobs", () => {
  const named = { company: "Acme", role: "Designer" };

  it("approves only the job whose id was sent", async () => {
    await send(REVIEW, "POST", { ...named, id: await secondId("pending"), action: "approve" });

    expect(await notes("pending")).toEqual(["one"]);
  });

  it.each([
    ["POST", REVIEW, { ...named, action: "reject" }],
    ["DELETE", DISMISS, named],
  ] as const)("answers 409 to a %s by name, and changes nothing", async (method, handler, body) => {
    expect((await send(handler, method, body)).status).toBe(409);
    expect(await notes("pending")).toEqual(["one", "two"]);
  });

  it("still succeeds when dismissing an id that is already gone", async () => {
    const id = await secondId("pending");
    await send(DISMISS, "DELETE", { ...named, id });

    expect((await send(DISMISS, "DELETE", { ...named, id })).status).toBe(200);
    expect(await notes("pending")).toEqual(["one"]);
  });

  it("refuses to review or dismiss an id that lives outside pending, leaving that job intact", async () => {
    const id = await secondId("prospect");

    expect((await send(REVIEW, "POST", { ...named, id, action: "reject" })).status).toBe(404);
    expect((await send(DISMISS, "DELETE", { ...named, id })).status).toBe(404);

    expect(await notes("prospect")).toEqual(["first", "second"]);
    expect(await notes("passed")).toEqual([]);
  });
});

describe("chat tools with duplicate jobs", () => {
  const run = async (name: string, input: Record<string, unknown>) => JSON.parse(await executeTool(name, input));

  it.each([
    ["update_job", { ...byName, updates: { notes: "x" } }],
    ["move_job", { from_section: "prospect", to_section: "passed", company: "Acme", role: "Designer" }],
    ["delete_job", byName],
  ])("%s by name changes nothing and lists the candidates with their ids", async (name, input) => {
    const result = await run(name, input);

    expect(result.error).toMatch(/by id/i);
    expect(result.matches.map((m: { id: string }) => m.id)).toEqual((await board()).prospect.map((j) => j.id));
    expect(await notes("prospect")).toEqual(["first", "second"]);
  });

  it("update_job changes only the job whose id was given and keeps its id in the reply", async () => {
    const id = await secondId("prospect");

    const result = await run("update_job", { ...byName, id, updates: { notes: "x", id: "hijack" } });

    expect(result.updated.id).toBe(id);
    expect(await notes("prospect")).toEqual(["first", "x"]);
  });

  it("update_jobs reports an ambiguous name with candidate ids and applies an id", async () => {
    const allIds = (await board()).prospect.map((j) => j.id);
    const id = allIds[1]!;

    const result = await run("update_jobs", { section: "prospect", jobs: [{ company: "Acme", role: "Designer" }, { id, company: "Acme", role: "Designer" }], updates: { notes: "x" } });

    expect(result).toMatchObject({ updated: 1, ambiguous: [{ company: "Acme", role: "Designer" }] });
    expect(result.ambiguous[0].matches.map((m: { id: string }) => m.id)).toEqual(allIds);
    expect(await notes("prospect")).toEqual(["first", "x"]);
  });

  it("update_jobs reports an id from another section as not found and leaves it untouched", async () => {
    const pendingId = await secondId("pending");

    const result = await run("update_jobs", {
      section: "prospect",
      jobs: [{ id: pendingId, company: "Acme", role: "Designer" }],
      updates: { notes: "wrong" },
    });

    expect(result).toMatchObject({ updated: 0, notFound: [{ id: pendingId, company: "Acme", role: "Designer" }] });
    expect(await notes("pending")).toEqual(["one", "two"]);
  });

  it.each([
    ["update_job", (id: string) => ({ section: "applied", id, company: "Acme", role: "Designer", updates: { status: "declined" } })],
    ["move_job", (id: string) => ({ from_section: "applied", to_section: "passed", id, company: "Acme", role: "Designer" })],
    ["delete_job", (id: string) => ({ section: "applied", id, company: "Acme", role: "Designer" })],
  ])("%s refuses an id that lives in another section", async (name, makeInput) => {
    const result = await run(name, makeInput(await secondId("prospect")));

    expect(result.error).toMatch(/not found/i);
    expect(await notes("prospect")).toEqual(["first", "second"]);
  });

  it("move_job moves only the job whose id was given", async () => {
    await run("move_job", { from_section: "prospect", to_section: "passed", company: "Acme", role: "Designer", id: await secondId("prospect") });

    expect(await notes("passed")).toEqual(["second"]);
  });

  it("delete_job removes only the job whose id was given", async () => {
    await run("delete_job", { ...byName, id: await secondId("prospect") });

    expect(await notes("prospect")).toEqual(["first"]);
  });

  it("flag_ghost flags only the applied job whose id was given", async () => {
    const applied = { company: "Acme", role: "Designer", status: "applied", date: "2026-01-01", salary: "", notes: "", url: "" };
    file.raw = JSON.stringify({ applied: [applied, { ...applied, notes: "second" }] });
    expect((await run("flag_ghost", { company: "Acme", role: "Designer" })).matches).toHaveLength(2);

    await run("flag_ghost", { company: "Acme", role: "Designer", id: await secondId("applied") });

    expect((await board()).applied.map((j) => !!(j as { isGhost?: boolean }).isGhost)).toEqual([false, true]);
  });

  it("flag_ghost refuses an id that is not an applied job", async () => {
    const result = await run("flag_ghost", { company: "Acme", role: "Designer", id: await secondId("prospect") });

    expect(result.error).toMatch(/applied/i);
    expect((await board()).prospect.every((j) => !(j as { isGhost?: boolean }).isGhost)).toBe(true);
  });

  it("add_job refuses a listing that is already tracked", async () => {
    const result = await run("add_job", { section: "prospect", company: "Acme", role: "Designer", fit: "good" });

    expect(result.error).toMatch(/already tracked/i);
    expect(await notes("prospect")).toHaveLength(2);
  });

  it("add_job returns the new job's id on the added object", async () => {
    const result = await run("add_job", { section: "prospect", company: "Acme", role: "Designer", fit: "good", url: "https://x.test/new" });

    expect(result.ok).toBe(true);
    expect(result.added.id).toEqual(expect.any(String));
    expect(result.added.id).toBe(new URL(result.detailUrl, "http://x").searchParams.get("id"));
  });

  it("offers an id on every tool that changes a job", async () => {
    const { ANTHROPIC_TOOLS } = await import("@/lib/chat-tools");
    const properties = (name: string) => (ANTHROPIC_TOOLS.find((t) => t.name === name)!.input_schema as unknown as { properties: Record<string, { items?: { properties: object } }> }).properties;

    const withoutId = ["update_job", "move_job", "flag_ghost", "delete_job"].filter((name) => !("id" in properties(name)));
    expect(withoutId).toEqual([]);
    expect(properties("update_jobs").jobs.items!.properties).toHaveProperty("id");
  });
});
