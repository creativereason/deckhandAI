import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/job-search/route";
import { readConfig } from "@/lib/config-repository";
import { jobSearchPlan, JobSearchUnavailableError, runJobSearchStep } from "@/lib/job-search";

vi.mock("@/lib/ai-feature-gate", () => ({ refuseIfOff: vi.fn().mockResolvedValue(null), mayRunByItself: vi.fn().mockResolvedValue(true) }));
vi.mock("@/lib/config-repository", () => ({ readConfig: vi.fn() }));
vi.mock("@/lib/job-search", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/job-search")>();
  return { ...actual, jobSearchPlan: vi.fn(), runJobSearchStep: vi.fn() };
});

const post = (body: unknown) =>
  POST(new NextRequest("http://localhost/api/job-search", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

beforeEach(() => {
  vi.mocked(readConfig).mockResolvedValue({});
  vi.mocked(runJobSearchStep).mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/job-search", () => {
  it("returns the search plan for the saved config", async () => {
    const plan = { source: "anthropic", provider: "anthropic", needsKey: false, searchesPerQuery: 3, passes: [], titles: [] } as const;
    vi.mocked(jobSearchPlan).mockResolvedValue({ ...plan, passes: [], titles: [] });

    const res = await GET();

    expect(await res.json()).toEqual(plan);
  });
});

describe("POST /api/job-search", () => {
  // O — One step runs and comes back
  it("runs the numbered search", async () => {
    vi.mocked(runJobSearchStep).mockResolvedValue({ query: "q", index: 1, total: 2, next: null, found: 0, added: 0, searches: 1 });

    const res = await post({ index: 1 });

    expect(res.status).toBe(200);
    expect(runJobSearchStep).toHaveBeenCalledWith(1);
  });

  // E — Exceptions: bad bodies never reach the search
  it("rejects a missing, negative or too large number", async () => {
    for (const body of ["not json", {}, { index: -1 }, { index: 99 }, { index: 1.5 }]) {
      expect((await post(body)).status).toBe(400);
    }
    expect(runJobSearchStep).not.toHaveBeenCalled();
  });

  it("passes on why a search can't run", async () => {
    vi.mocked(runJobSearchStep).mockRejectedValue(new JobSearchUnavailableError("no source", 409));

    const res = await post({ index: 0 });

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "no source" });
  });

  it("returns 500 on anything else", async () => {
    vi.mocked(runJobSearchStep).mockRejectedValue(new Error("boom"));

    const res = await post({ index: 0 });

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "boom" });
  });
});
