import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { executeTool } from "@/lib/chat-tools";
import { addJob, archiveJob, getJob, readJobs, saveJob, updateJobs } from "@/lib/jobs-repository";
import { searchWeb } from "@/lib/web-search";
import { fetchJobDetails } from "@/lib/job-fetcher";
import { generateAiSummary } from "@/lib/job-summary-server";
import type { JobsData } from "@/lib/jobs";

vi.mock("@/lib/jobs-repository", () => ({
  readJobs: vi.fn(),
  writeJobs: vi.fn(),
  addJob: vi.fn(),
  getJob: vi.fn(),
  saveJob: vi.fn(),
  archiveJob: vi.fn(),
  updateJobs: vi.fn(),
}));

vi.mock("@/lib/profile-server", () => ({
  readProfile: vi.fn(),
}));

vi.mock("@/lib/web-search", () => ({
  searchWeb: vi.fn(),
}));

vi.mock("@/lib/job-fetcher", () => ({
  fetchJobDetails: vi.fn(),
}));

vi.mock("@/lib/job-summary-server", () => ({
  generateAiSummary: vi.fn(),
}));

function emptyJobs(): JobsData {
  return { applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [] };
}

beforeEach(() => {
  vi.mocked(readJobs).mockReset().mockResolvedValue(emptyJobs());
  [addJob, getJob, saveJob, archiveJob, updateJobs].forEach((fn) => vi.mocked(fn).mockReset());
  vi.mocked(saveJob).mockResolvedValue(true);
  vi.mocked(archiveJob).mockResolvedValue(true);
  vi.mocked(generateAiSummary).mockReset();
});

describe("executeTool add_job", () => {
  it("fills aiSummary from the generator when the model omits it", async () => {
    vi.mocked(generateAiSummary).mockResolvedValue("Acme builds robots. The role owns UX.");

    const result = JSON.parse(await executeTool("add_job", {
      section: "prospect",
      company: "Acme",
      role: "Designer",
      notes: "Team of five, reports to VP.",
    })) as { ok: boolean };

    expect(result.ok).toBe(true);
    expect(addJob).toHaveBeenCalledWith("prospect", expect.objectContaining({ aiSummary: "Acme builds robots. The role owns UX." }));
  });

  it("keeps the model-provided aiSummary without calling the generator", async () => {
    await executeTool("add_job", { section: "prospect", company: "Acme", role: "Designer", aiSummary: "Provided summary." });

    expect(generateAiSummary).not.toHaveBeenCalled();
    expect(addJob).toHaveBeenCalledWith("prospect", expect.objectContaining({ aiSummary: "Provided summary." }));
  });

  // E — Exception
  it("rejects an unknown section without adding anything", async () => {
    const result = JSON.parse(await executeTool("add_job", { section: "nowhere", company: "A", role: "B" }));

    expect(result.error).toMatch(/unknown section/i);
    expect(addJob).not.toHaveBeenCalled();
  });

  // I — Interface: the link the chat shows must carry the new row's id
  it("returns a detail link carrying the id of the added job", async () => {
    vi.mocked(addJob).mockResolvedValue("new-id");

    const result = JSON.parse(await executeTool("add_job", { section: "prospect", company: "Acme", role: "Designer", aiSummary: "x" }));

    expect(new URL(result.detailUrl, "http://x").searchParams.get("id")).toBe("new-id");
  });
});

describe("executeTool single-job tools", () => {
  const found = (job: Record<string, unknown>, section = "prospect") =>
    vi.mocked(getJob).mockResolvedValue({ id: "job-1", section: section as never, job });
  const acme = { company: "Acme", role: "Designer", fit: "good", salary: "", notes: "", url: "" };

  // B — Boundary: none of these may read the whole board any more
  it("update_job saves the merged job and never reads the whole board", async () => {
    found(acme);

    const result = JSON.parse(await executeTool("update_job", { section: "prospect", company: "Acme", role: "Designer", updates: { notes: "n" } }));

    expect(result).toMatchObject({ ok: true, updated: { notes: "n", company: "Acme" } });
    expect(saveJob).toHaveBeenCalledWith(expect.objectContaining({ company: "Acme" }), { section: "prospect", job: expect.objectContaining({ notes: "n" }) });
    expect(readJobs).not.toHaveBeenCalled();
  });

  it("move_job moves to the target section, clears isNew and fills the section's defaults", async () => {
    found({ ...acme, isNew: true });

    await executeTool("move_job", { from_section: "prospect", to_section: "applied", company: "Acme", role: "Designer" });

    const [, next] = vi.mocked(saveJob).mock.calls[0];
    expect(next.section).toBe("applied");
    expect(next.job).not.toHaveProperty("isNew");
    expect(next.job).toMatchObject({ status: "applied", date: expect.any(String) });
  });

  it("flag_ghost marks an applied job", async () => {
    found({ ...acme, status: "applied" }, "applied");

    await executeTool("flag_ghost", { company: "Acme", role: "Designer" });

    expect(saveJob).toHaveBeenCalledWith(expect.anything(), { section: "applied", job: expect.objectContaining({ isGhost: true }) });
  });

  it("delete_job archives instead of deleting", async () => {
    const result = JSON.parse(await executeTool("delete_job", { section: "prospect", company: "Acme", role: "Designer" }));

    expect(result).toEqual({ ok: true });
    expect(archiveJob).toHaveBeenCalledWith(expect.objectContaining({ company: "Acme" }));
  });

  // E — Exception
  it.each([
    ["update_job", { section: "prospect", company: "X", role: "Y", updates: {} }],
    ["move_job", { from_section: "prospect", to_section: "passed", company: "X", role: "Y" }],
    ["flag_ghost", { company: "X", role: "Y" }],
  ])("%s reports not found and writes nothing", async (tool, input) => {
    vi.mocked(getJob).mockResolvedValue(undefined);

    const result = JSON.parse(await executeTool(tool, input));

    expect(result.error).toMatch(/not found/i);
    expect(saveJob).not.toHaveBeenCalled();
  });

  it("delete_job reports not found when nothing was archived", async () => {
    vi.mocked(archiveJob).mockResolvedValue(false);

    expect(JSON.parse(await executeTool("delete_job", { section: "prospect", company: "X", role: "Y" })).error).toMatch(/not found/i);
  });
});

describe("executeTool update_jobs", () => {
  const target = (company: string) => ({ company, role: "Designer" });
  const ref = (company: string) => ({ section: "applied" as const, ...target(company) });

  // M — Many: the case that exhausted the step limit one job at a time
  it("hands every listed job and the same updates to one batch update", async () => {
    vi.mocked(updateJobs).mockResolvedValue({ updated: 2, notFound: [], ambiguous: [] });

    const result = JSON.parse(await executeTool("update_jobs", {
      section: "applied", jobs: [target("A"), target("C")], updates: { status: "declined" },
    }));

    expect(result).toEqual({ ok: true, updated: 2, notFound: [], ambiguous: [] });
    expect(updateJobs).toHaveBeenCalledTimes(1);
    expect(updateJobs).toHaveBeenCalledWith({ targets: [ref("A"), ref("C")], updates: { status: "declined" } });
  });

  // B — Boundary: a job that cannot be found is reported, not silently skipped
  it("reports jobs the batch could not find", async () => {
    vi.mocked(updateJobs).mockResolvedValue({ updated: 1, notFound: [ref("Missing")], ambiguous: [] });

    const result = JSON.parse(await executeTool("update_jobs", {
      section: "applied", jobs: [target("A"), target("Missing")], updates: { status: "declined" },
    }));

    expect(result).toMatchObject({ updated: 1, notFound: [target("Missing")], ambiguous: [] });
  });

  // E — Exception: the write has happened, so nothing after it may turn the reply into a failure
  it("lists the candidates for an ambiguous name without reading the board again", async () => {
    const matches = [{ id: "a", section: "applied" as const, company: "A", role: "Designer", url: "", salary: "" }];
    vi.mocked(updateJobs).mockResolvedValue({ updated: 1, notFound: [], ambiguous: [{ ...ref("A"), matches }] });
    vi.mocked(readJobs).mockRejectedValue(new Error("read failed"));

    const result = JSON.parse(await executeTool("update_jobs", { section: "applied", jobs: [target("A")], updates: { status: "declined" } }));

    expect(result).toMatchObject({ ok: true, updated: 1, ambiguous: [{ company: "A", matches }] });
    expect(readJobs).not.toHaveBeenCalled();
  });

  it("is offered to the model alongside update_job", async () => {
    const { ANTHROPIC_TOOLS } = await import("@/lib/chat-tools");

    expect(ANTHROPIC_TOOLS.map((t) => t.name)).toContain("update_jobs");
  });
});

describe("executeTool list_jobs detail links", () => {
  const listed = async () => {
    const out = JSON.parse(await executeTool("list_jobs", { section: "prospect" })) as { detailUrl: string }[];
    return out.map((j) => new URL(j.detailUrl, "http://x").searchParams);
  };

  // B — Boundary: two jobs share a company and role, so each link must carry its own id
  it("gives each job a link with its own id", async () => {
    const job = (id: string) => ({ id, company: "Acme", role: "Designer", fit: "good" as const, salary: "", notes: "", url: "" });
    vi.mocked(readJobs).mockResolvedValue({ ...emptyJobs(), prospect: [job("a"), job("b")] });

    expect((await listed()).map((p) => p.get("id"))).toEqual(["a", "b"]);
  });

  // I — Interface: JSON-backed jobs have no id and still link by company + role
  it("links by company and role when a job has no id", async () => {
    vi.mocked(readJobs).mockResolvedValue({
      ...emptyJobs(),
      prospect: [{ company: "Acme", role: "Designer", fit: "good", salary: "", notes: "", url: "" }],
    });

    const [params] = await listed();
    expect([params.get("id"), params.get("company")]).toEqual([null, "Acme"]);
  });
});

describe("delete_job tool description", () => {
  // The model decides based on this text, and removal is no longer permanent
  it("does not tell the model the deletion is permanent", async () => {
    const { ANTHROPIC_TOOLS } = await import("@/lib/chat-tools");

    const description = ANTHROPIC_TOOLS.find((t) => t.name === "delete_job")!.description;

    expect(description).not.toMatch(/permanent/i);
    expect(description).toMatch(/archived/i);
  });
});

describe("executeTool web_search and fetch_job_description", () => {
  it("returns the web search results as JSON", async () => {
    vi.mocked(searchWeb).mockResolvedValue({ results: [{ title: "T", url: "https://x.test/1", snippet: "s" }] });
    const out = JSON.parse(await executeTool("web_search", { query: "Thrivent design director job" }));
    expect(searchWeb).toHaveBeenCalledWith({ query: "Thrivent design director job" });
    expect(out.results[0].url).toBe("https://x.test/1");
  });

  it("passes the role to the fetcher so blocked pages can be searched by title and company", async () => {
    vi.mocked(fetchJobDetails).mockResolvedValue({
      text: "", source_url: "", retrieval_method: "fetch_only", retrieval_limited: true,
    } as never);
    await executeTool("fetch_job_description", { url: "https://x.test/j", company: "Thrivent", role: "Director" });
    expect(fetchJobDetails).toHaveBeenCalledWith({ url: "https://x.test/j", company: "Thrivent", role: "Director" });
  });
});

describe("executeTool detect_ghost_jobs", () => {
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const applied = (id: string, status: "applied" | "screening", days: number) =>
    ({ id, company: id, role: "Designer", status, date: days < 0 ? "" : daysAgo(days), salary: "", notes: "", url: "" });
  const detect = async () => JSON.parse(await executeTool("detect_ghost_jobs", {})) as { flagged: { id: string; reason: string }[]; total: number };

  // Z — Zero
  it("flags nothing on an empty board", async () => {
    expect(await detect()).toEqual({ flagged: [], total: 0 });
  });

  // M — Many: each flag carries the id, so a follow-up tool call names the right job
  it("flags stale applications oldest first, each with its id", async () => {
    vi.mocked(readJobs).mockResolvedValue({ ...emptyJobs(), applied: [applied("worth", "applied", 70), applied("ghost", "applied", 100), applied("stuck", "screening", 40), applied("fresh", "applied", 1), applied("undated", "applied", -1)] });

    expect((await detect()).flagged.map((f) => f.id)).toEqual(["ghost", "worth", "stuck"]);
  });

  it("flags a company and role listed twice once, naming the later copy by id", async () => {
    const job = (id: string) => ({ id, company: "Acme", role: "Designer", fit: "good" as const, salary: "", notes: "", url: "" });
    vi.mocked(readJobs).mockResolvedValue({ ...emptyJobs(), prospect: [job("a"), job("b"), job("c")] });

    expect((await detect()).flagged).toEqual([expect.objectContaining({ id: "b", reason: expect.stringMatching(/^Duplicate/) })]);
  });
});

describe("executeTool lookup tools", () => {
  afterEach(() => vi.unstubAllGlobals());
  const run = async (name: string, input: Record<string, unknown> = {}) => JSON.parse(await executeTool(name, input));

  it("list_jobs returns every section when none is named", async () => {
    expect(Object.keys(await run("list_jobs"))).toEqual(Object.keys(emptyJobs()));
  });

  it("fetch_job_description reports thin retrievals", async () => {
    vi.mocked(fetchJobDetails).mockResolvedValue({ text: "short", retrieval_limited: true, retrieval_method: "fetch_only", source_url: "https://x.test" } as never);

    expect(await run("fetch_job_description", { url: "https://x.test" })).toMatchObject({ text: "short", thin: true });
  });

  it("search_remote_jobs skips the feed's metadata entry", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => [{}, { position: "Designer", company: "Acme", url: "u", tags: ["ux"] }] }));

    expect(await run("search_remote_jobs", { keywords: "design ux" })).toEqual([{ title: "Designer", company: "Acme", url: "u", tags: "ux" }]);
  });

  it.each([
    ["an error status", vi.fn().mockResolvedValue({ ok: false, status: 503 }), /503/],
    ["a network failure", vi.fn().mockRejectedValue(new Error("offline")), /offline/],
  ])("search_remote_jobs reports %s", async (_case, fetchMock, expected) => {
    vi.stubGlobal("fetch", fetchMock);

    expect((await run("search_remote_jobs", { keywords: "x" })).error).toMatch(expected);
  });

  it("rejects an unknown tool", async () => {
    expect((await run("nope")).error).toMatch(/unknown tool/i);
  });
});
