import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  jobSearchPlan, JobSearchUnavailableError, newPendingJobs, NO_SEARCHES_MESSAGE, NO_SOURCE_MESSAGE,
  runJobSearchStep, searchSource, type JobSearchDeps,
} from "@/lib/job-search";
import { createJsonRepository, type JobRepository } from "@/lib/job-repository";
import type { AppConfig } from "@/lib/config";
import type { JobsData } from "@/lib/jobs";
import { missingKeyMessage } from "@/lib/model";

vi.mock("@/lib/jobs-repository", () => ({ jobRepository: vi.fn() }));
vi.mock("@/lib/config-repository", () => ({ readConfig: vi.fn() }));
vi.mock("@/lib/ai-key", () => ({ hasAiKey: vi.fn(), resolveAiKey: vi.fn() }));

const usage = { record: vi.fn(), done: vi.fn() };
vi.mock("@/lib/usage-recorder", () => ({ startUsageRun: vi.fn(() => usage) }));

const emptyBoard = (): JobsData => ({ applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [] });
const listing = (role: string, url = `https://jobs.example.com/${role}`) => ({ company: "Acme", role, url, salary: "", notes: "" });
const answer = (jobs: unknown[], extra = {}) => ({ text: JSON.stringify(jobs), searches: 2, inputTokens: 900, outputTokens: 100, ...extra });

let board: JobsData;
let repo: JobRepository;

function memoryRepo(): JobRepository {
  return createJsonRepository({ read: async () => structuredClone(board), write: async (next) => { board = next; } });
}

function deps(overrides: Partial<JobSearchDeps> = {}, config: AppConfig = { preferences: { titles: ["Head of Design"] } }): JobSearchDeps {
  return {
    env: {},
    readConfig: async () => config,
    repository: () => repo,
    hasKey: async () => true,
    apiKey: async () => "sk-test",
    searchAnthropic: vi.fn().mockResolvedValue(answer([listing("Head of Design")])),
    searchOpenAi: vi.fn().mockResolvedValue(answer([listing("Design Lead", "https://jobs.example.com/lead?utm_source=openai")])),
    searchGrok: vi.fn().mockResolvedValue(answer([])),
    searchBrave: vi.fn().mockResolvedValue({ results: [{ title: "Acme", url: "https://acme.com/1", snippet: "" }] }),
    generate: vi.fn().mockResolvedValue(JSON.stringify([listing("Design Director")])),
    today: () => "2026-12-12",
    ...overrides,
  };
}

beforeEach(() => {
  board = emptyBoard();
  repo = memoryRepo();
  delete process.env.AI_PROVIDER;
  delete process.env.AI_MODEL;
});

describe("searchSource", () => {
  it("searches with the Anthropic key itself", () => {
    expect(searchSource({ ai: { provider: "anthropic" } }, {})).toBe("anthropic");
  });

  it("needs Brave for any other provider", () => {
    expect(searchSource({ ai: { provider: "openai" } }, {})).toBeNull();
    expect(searchSource({ ai: { provider: "openai" } }, { BRAVE_SEARCH_API_KEY: "b" })).toBe("brave");
  });

  it("keeps Anthropic's search when a Brave key is set but nobody chose Brave", () => {
    expect(searchSource({ ai: { provider: "anthropic" } }, { BRAVE_SEARCH_API_KEY: "b" })).toBe("anthropic");
  });

  it("uses Brave with an Anthropic key when the person chose it", () => {
    expect(searchSource({ ai: { provider: "anthropic" }, search_source: "brave" }, { BRAVE_SEARCH_API_KEY: "b" })).toBe("brave");
  });

  it("goes back to Anthropic's search when Brave was chosen but its key is gone", () => {
    expect(searchSource({ ai: { provider: "anthropic" }, search_source: "brave" }, {})).toBe("anthropic");
    expect(searchSource({ ai: { provider: "anthropic" }, search_source: "brave" }, { BRAVE_SEARCH_API_KEY: "  " })).toBe("anthropic");
  });

  it("ignores a saved Anthropic choice for a provider that can't use it", () => {
    expect(searchSource({ ai: { provider: "gemini" }, search_source: "anthropic" }, { BRAVE_SEARCH_API_KEY: "b" })).toBe("brave");
  });

  it("searches with an OpenAI or Grok key and a model that can search", () => {
    expect(searchSource({ ai: { provider: "openai", model: "gpt-6-luna" } }, {})).toBe("openai");
    expect(searchSource({ ai: { provider: "grok", model: "grok-4.3" } }, {})).toBe("grok");
  });

  it("doesn't use a provider's search when AI_BASE_URL points elsewhere", () => {
    expect(searchSource({ ai: { provider: "openai", model: "gpt-6-luna" } }, { AI_BASE_URL: "https://llm.acme.com/v1" })).toBeNull();
  });
});

describe("jobSearchPlan", () => {
  it("plans one Brave search per query when Brave is the saved choice", async () => {
    const config = { search_source: "brave" as const, preferences: { titles: ["VP Design"] } };
    const plan = await jobSearchPlan(config, { env: { BRAVE_SEARCH_API_KEY: "b" }, hasKey: async () => true });
    expect(plan).toMatchObject({ source: "brave", provider: "anthropic", searchesPerQuery: 1 });
  });

  it("lists the searches and how many web searches each one uses", async () => {
    const plan = await jobSearchPlan({ preferences: { titles: ["VP Design"] } }, { env: {}, hasKey: async () => true });

    expect(plan).toEqual({
      source: "anthropic", provider: "anthropic", needsKey: false, searchesPerQuery: 3,
      passes: [{ query: "\"VP Design\" job opening remote", scrapeGroup: "remote" }],
      titles: ["VP Design"],
    });
  });

  it("says a key is needed for a hosted provider without one, but not for Ollama", async () => {
    const noKey = { env: { BRAVE_SEARCH_API_KEY: "b" }, hasKey: async () => false };

    expect((await jobSearchPlan({ ai: { provider: "openai" } }, noKey)).needsKey).toBe(true);
    expect((await jobSearchPlan({ ai: { provider: "ollama" } }, noKey))).toMatchObject({ needsKey: false, source: "brave", searchesPerQuery: 1 });
    expect((await jobSearchPlan({ ai: { provider: "gemini" } }, { env: {}, hasKey: async () => true })).searchesPerQuery).toBe(0);
  });
});

describe("a provider's own search", () => {
  const openai: AppConfig = { ai: { provider: "openai", model: "gpt-6-luna" }, preferences: { titles: ["X"] } };

  it("searches with OpenAI and saves links without tracking codes", async () => {
    usage.record.mockClear();
    const searchOpenAi = vi.fn(async ({ onUsage }: { onUsage?: (u: never) => void }) => {
      onUsage?.({ inputTokens: 9, outputTokens: 1, cachedInputTokens: 0, cacheWriteTokens: 0, webSearches: 2 } as never);
      return answer([listing("Design Lead", "https://jobs.example.com/lead?utm_source=openai")]);
    });
    const d = deps({ searchOpenAi }, openai);

    expect(await runJobSearchStep(0, d)).toMatchObject({ added: 1, searches: 2, tokens: 1000 });
    expect(board.pending[0].url).toBe("https://jobs.example.com/lead");
    expect(d.searchAnthropic).not.toHaveBeenCalled();
    expect(usage.record).toHaveBeenCalledWith(expect.objectContaining({ provider: "openai", searchService: "openai", webSearches: 2 }));
  });

  it("searches with Grok for a Grok key", async () => {
    const d = deps({}, { ai: { provider: "grok", model: "grok-4.3" }, preferences: { titles: ["X"] } });

    await runJobSearchStep(0, d);

    expect(d.searchGrok).toHaveBeenCalledWith(expect.objectContaining({ model: "grok-4.3", apiKey: "sk-test" }));
  });

  it("says which model to pick when the chosen one can't search", async () => {
    const config: AppConfig = { ai: { provider: "openai", model: "gpt-4o" }, preferences: { titles: ["X"] } };

    expect(await jobSearchPlan(config, { env: {}, hasKey: async () => true })).toMatchObject({ source: null, pickModel: "GPT-6 Luna" });
    await expect(runJobSearchStep(0, deps({}, config))).rejects.toThrow("Pick GPT-6 Luna");
  });
});

describe("newPendingJobs", () => {
  const pass = { query: "q", scrapeGroup: "local" as const };

  // Z — Zero
  it("returns nothing when nothing was found", async () => {
    expect(await newPendingJobs([], pass, repo, "2026-12-12")).toEqual([]);
  });

  // M — Many: repeats in one batch and jobs already tracked are skipped
  it("skips repeats and jobs already on the board", async () => {
    board.applied.push({ company: "Acme", role: "Tracked", url: "https://jobs.example.com/Tracked" } as never);
    const found = [listing("New"), listing("New"), listing("Tracked")];

    const fresh = await newPendingJobs(found, pass, repo, "2026-12-12");

    expect(fresh).toEqual([{ ...listing("New"), scrapeGroup: "local", scrapeDate: "2026-12-12" }]);
  });
});

describe("newPendingJobs matching", () => {
  const pass = { query: "q", scrapeGroup: "remote" as const };
  const tracked = (role: string, section: "applied" | "passed" = "applied") =>
    board[section].push({ company: "Acme, Inc.", role, url: "https://board.example.com/1" } as never);

  // B — Boundary: the same opening found somewhere else, even one that was passed on
  it("leaves out the same company and role under another link", async () => {
    tracked("Sr. Product Designer", "passed");
    expect(await newPendingJobs([listing("Senior Product Designer")], pass, repo, "2026-12-12")).toEqual([]);
  });

  it("adds a role with the same words in another order, with a note", async () => {
    tracked("Director of Design");
    const [job] = await newPendingJobs([listing("Design Director")], pass, repo, "2026-12-12");
    expect(job.notes).toBe("Possible duplicate: Director of Design at Acme, Inc.");
  });
});

describe("runJobSearchStep", () => {
  // O — One: an Anthropic search adds what it finds and reports the cost
  it("searches with Anthropic and adds new jobs to the inbox", async () => {
    const d = deps();

    const step = await runJobSearchStep(0, d);

    expect(d.searchAnthropic).toHaveBeenCalledWith(expect.objectContaining({ apiKey: "sk-test", model: "claude-sonnet-4-6" }));
    expect(step).toEqual({
      query: "\"Head of Design\" job opening remote", index: 0, total: 1, next: null,
      found: 1, added: 1, searches: 2, tokens: 1000, error: undefined,
    });
    expect(board.pending.map((j) => j.role)).toEqual(["Head of Design"]);
  });

  // M — Many: the step says which search comes next
  it("points to the next search until the last one", async () => {
    const config: AppConfig = { preferences: { titles: ["A", "B"] } };

    expect((await runJobSearchStep(0, deps({}, config))).next).toBe(1);
    expect((await runJobSearchStep(1, deps({}, config))).next).toBeNull();
  });

  // I — Interface: another provider searches with Brave and reads results with its own model
  it("uses Brave and the configured model for other providers", async () => {
    const d = deps({ env: { BRAVE_SEARCH_API_KEY: "b" } }, { ai: { provider: "openai" }, preferences: { titles: ["X"] } });

    const step = await runJobSearchStep(0, d);

    expect(d.searchBrave).toHaveBeenCalledWith("\"X\" job opening remote", expect.any(Function));
    expect(d.generate).toHaveBeenCalledWith({ provider: "openai" }, expect.stringContaining("Search results:"), expect.anything());
    expect(step).toMatchObject({ added: 1, searches: 1, tokens: undefined });
  });

  // I — Interface: a target company's search stays on its careers site with either source
  it("keeps a company search on its careers site", async () => {
    const config: AppConfig = { search_companies: [{ company: "Acme", careers_url: "https://careers.acme.com/jobs" }] };
    const anthropic = deps({}, config);
    const brave = deps({ env: { BRAVE_SEARCH_API_KEY: "b" } }, { ...config, ai: { provider: "openai" } });

    await runJobSearchStep(0, anthropic);
    await runJobSearchStep(0, brave);

    expect(anthropic.searchAnthropic).toHaveBeenCalledWith(expect.objectContaining({ allowedDomains: ["careers.acme.com"] }));
    expect(brave.searchBrave).toHaveBeenCalledWith("job openings at Acme site:careers.acme.com", expect.any(Function));
  });

  // B — Boundary: Brave with no results skips the AI call
  it("does not call the AI when Brave finds nothing", async () => {
    const d = deps({ env: { BRAVE_SEARCH_API_KEY: "b" }, searchBrave: vi.fn().mockResolvedValue({ results: [] }) }, { ai: { provider: "openai" }, preferences: { titles: ["X"] } });

    expect(await runJobSearchStep(0, d)).toMatchObject({ found: 0, added: 0 });
    expect(d.generate).not.toHaveBeenCalled();
  });

  // E — Exceptions: a failed search is reported on the step, not thrown, so the next can run
  it("reports a provider failure on the step", async () => {
    const d = deps({ searchAnthropic: vi.fn().mockRejectedValue(new Error("AI provider error 401: bad key")) });

    expect(await runJobSearchStep(0, d)).toMatchObject({ added: 0, error: "AI provider error 401: bad key" });
  });

  it("reports a Brave error and a missing key", async () => {
    const brave = deps({ env: { BRAVE_SEARCH_API_KEY: "b" }, searchBrave: vi.fn().mockResolvedValue({ error: "Web search returned 429" }) }, { ai: { provider: "openai" }, preferences: { titles: ["X"] } });
    const noKey = deps({ apiKey: async () => "" });

    expect((await runJobSearchStep(0, brave)).error).toBe("Web search returned 429");
    expect((await runJobSearchStep(0, noKey)).error).toBe(missingKeyMessage);
  });

  it("refuses when there is no way to search, nothing to search for, or no such search", async () => {
    await expect(runJobSearchStep(0, deps({}, { ai: { provider: "gemini" }, preferences: { titles: ["X"] } }))).rejects.toThrow(NO_SOURCE_MESSAGE);
    await expect(runJobSearchStep(0, deps({}, {}))).rejects.toThrow(NO_SEARCHES_MESSAGE);
    await expect(runJobSearchStep(5, deps())).rejects.toBeInstanceOf(JobSearchUnavailableError);
  });

  // S — Simple: nothing new means nothing written
  it("writes nothing when every listing is already tracked", async () => {
    board.pending.push({ ...listing("Head of Design"), scrapeGroup: "remote", scrapeDate: "2026-12-01" });
    const before = structuredClone(board);

    expect((await runJobSearchStep(0, deps())).added).toBe(0);
    expect(board).toEqual(before);
  });
});

describe("recording what a search used", () => {
  const config = { ai: { provider: "openai" as const }, preferences: { titles: ["X"] } };

  it("records the Brave search in the same run as the AI call, and closes it", async () => {
    usage.record.mockClear();
    usage.done.mockClear();
    const searchBrave = vi.fn(async (_query: string, onBilled?: () => void) => {
      onBilled?.();
      return { results: [] };
    });
    await runJobSearchStep(0, deps({ env: { BRAVE_SEARCH_API_KEY: "b" }, searchBrave }, config));
    expect(usage.record).toHaveBeenCalledWith(expect.objectContaining({ searchService: "brave", webSearches: 1 }));
    expect(usage.done).toHaveBeenCalledTimes(1);
  });

  it("records each of Claude's search requests", async () => {
    usage.record.mockClear();
    const searchAnthropic = vi.fn(async ({ onUsage }: { onUsage?: (u: never) => void }) => {
      onUsage?.({ inputTokens: 9, outputTokens: 1, cachedInputTokens: 0, cacheWriteTokens: 0, webSearches: 2 } as never);
      return answer([]);
    });
    await runJobSearchStep(0, deps({ searchAnthropic }));
    expect(usage.record).toHaveBeenCalledWith(expect.objectContaining({ provider: "anthropic", model: "claude-sonnet-4-6", searchService: "anthropic", webSearches: 2 }));
  });
});
