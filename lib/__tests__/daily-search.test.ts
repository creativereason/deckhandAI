import { describe, expect, it, vi } from "vitest";
import type { AppConfig } from "@/lib/config";
import { runDailySearch, type DailyDeps } from "@/lib/daily-search";
import { memoryDailySearchStore } from "@/lib/daily-search-store";
import { JobSearchUnavailableError, type JobSearchPlan, type JobSearchStep } from "@/lib/job-search";

const ON: AppConfig = { daily_search: true };
const AT = new Date("2030-03-04T12:00:00.000Z");

function plan(count: number, extra: Partial<JobSearchPlan> = {}): JobSearchPlan {
  const passes = Array.from({ length: count }, (_, i) => ({ query: `search ${i}`, scrapeGroup: "remote" as const }));
  return { source: "anthropic", provider: "anthropic", needsKey: false, searchesPerQuery: 3, passes, titles: [], ...extra };
}

const step = (index: number, extra: Partial<JobSearchStep> = {}): JobSearchStep =>
  ({ query: `search ${index}`, index, total: 3, next: null, found: 1, added: 1, searches: 1, ...extra });

/** `passMs` is how long each search appears to take. */
function setup(options: { config?: AppConfig | null; plan?: JobSearchPlan; passMs?: number; demo?: boolean } = {}) {
  let clock = AT.getTime();
  const runStep = vi.fn(async (index: number) => {
    clock += options.passMs ?? 1000;
    return step(index);
  });
  const deps = {
    demo: options.demo ?? false,
    readSavedConfig: vi.fn(async () => (options.config === undefined ? ON : options.config)),
    plan: vi.fn(async () => options.plan ?? plan(3)),
    runStep,
    store: memoryDailySearchStore(),
    now: () => new Date(clock),
  } satisfies DailyDeps;
  return deps;
}

const ranIndexes = (deps: ReturnType<typeof setup>) => deps.runStep.mock.calls.map(([index]) => index);

describe("runDailySearch", () => {
  // Z — Zero: nothing is spent and nothing is recorded
  it.each<[string, Parameters<typeof setup>[0]]>([
    ["demo", { demo: true }],
    ["unreadable", { config: null }],
    ["off", { config: {} }],
    ["off", { config: { daily_search: false } }],
    ["off", { config: { daily_search: true, ai_features: { "find-jobs": "bots" } } }],
    ["off", { config: { daily_search: true, ai_features: { "find-jobs": "off" } } }],
  ])("returns %s when run with %o", async (outcome, options) => {
    const deps = setup(options);
    expect(await runDailySearch(AT, deps)).toBe(outcome);
    expect(deps.runStep).not.toHaveBeenCalled();
    expect(await deps.store.latest()).toBeNull();
  });

  // O — One
  it("records what was added when every search runs", async () => {
    const deps = setup({ plan: plan(1) });
    expect(await runDailySearch(AT, deps)).toBe("ran");
    expect(await deps.store.latest()).toMatchObject({ day: "2030-03-04", ran: 1, total: 1, added: 1, nextIndex: 0, error: "" });
    expect((await deps.store.latest())?.finishedAt).not.toBeNull();
  });

  // M — Many
  it("runs every search in order when there is time", async () => {
    const deps = setup();
    await runDailySearch(AT, deps);
    expect(ranIndexes(deps)).toEqual([0, 1, 2]);
    expect(await deps.store.latest()).toMatchObject({ ran: 3, added: 3, nextIndex: 0 });
  });

  // B — Boundaries
  it("returns late when the run arrives more than 6 hours after its time", async () => {
    const deps = setup();
    expect(await runDailySearch(new Date(AT.getTime() - 6 * 3_600_000 - 1), deps)).toBe("late");
    expect(deps.runStep).not.toHaveBeenCalled();
  });

  it("returns ran when the run arrives exactly 6 hours late", async () => {
    expect(await runDailySearch(new Date(AT.getTime() - 6 * 3_600_000), setup())).toBe("ran");
  });

  it("returns claimed when the same run is delivered twice", async () => {
    const deps = setup();
    await runDailySearch(AT, deps);
    expect(await runDailySearch(AT, deps)).toBe("claimed");
    expect(deps.runStep).toHaveBeenCalledTimes(3);
  });

  it("returns claimed to one of two deliveries that arrive together", async () => {
    const deps = setup();
    const outcomes = await Promise.all([runDailySearch(AT, deps), runDailySearch(AT, deps)]);
    expect(outcomes.sort()).toEqual(["claimed", "ran"]);
    expect(deps.runStep).toHaveBeenCalledTimes(3);
  });

  it("records the day in Eastern time when the scheduled time is past midnight UTC", async () => {
    const deps = setup();
    await runDailySearch(new Date("2030-03-05T03:00:00.000Z"), { ...deps, now: () => new Date("2030-03-05T03:00:00.000Z") });
    expect((await deps.store.latest())?.day).toBe("2030-03-04");
  });

  it("starts no new search when 180 seconds have passed", async () => {
    const deps = setup({ plan: plan(6), passMs: 90_000 });
    await runDailySearch(AT, deps);
    expect(ranIndexes(deps)).toEqual([0, 1]);
    expect(await deps.store.latest()).toMatchObject({ ran: 2, total: 6, nextIndex: 2 });
  });

  it("starts where the last run stopped and wraps round when searches were left over", async () => {
    const deps = setup({ plan: plan(3), passMs: 90_000 });
    await runDailySearch(AT, deps);
    const tomorrow = new Date(AT.getTime() + 86_400_000);
    await runDailySearch(tomorrow, { ...deps, now: () => tomorrow });
    expect(ranIndexes(deps)).toEqual([0, 1, 2, 0, 1]);
  });

  it("returns to the start of the list when the saved position is past the end", async () => {
    const deps = setup({ plan: plan(2) });
    await deps.store.claim("2030-03-01", 5, AT);
    await runDailySearch(AT, deps);
    expect(ranIndexes(deps)).toEqual([1, 0]);
  });

  // E — Exceptions
  it("returns blocked and records why when the plan can't run", async () => {
    const cases: [Partial<JobSearchPlan>, RegExp][] = [
      [{ source: null }, /can't search with this AI provider/],
      [{ passes: [] }, /Add target titles/],
      [{ needsKey: true }, /Add an AI key/],
    ];
    for (const [extra, reason] of cases) {
      const deps = setup({ plan: plan(3, extra) });
      expect(await runDailySearch(AT, deps)).toBe("blocked");
      expect(deps.runStep).not.toHaveBeenCalled();
      expect((await deps.store.latest())?.error).toMatch(reason);
    }
  });

  it("keeps the saved position when the plan can't run", async () => {
    const deps = setup({ plan: plan(3, { needsKey: true }) });
    await deps.store.claim("2030-03-01", 2, AT);
    await runDailySearch(AT, deps);
    expect((await deps.store.latest())?.nextIndex).toBe(2);
  });

  it("records the first error and runs the rest when a search fails", async () => {
    const deps = setup();
    deps.runStep.mockResolvedValueOnce(step(0, { added: 0, error: "Rate limited" })).mockRejectedValueOnce(new Error("secret query text"));
    await runDailySearch(AT, deps);
    expect(await deps.store.latest()).toMatchObject({ ran: 3, added: 1, error: "Rate limited" });
  });

  it("records plain words when a search throws", async () => {
    const deps = setup({ plan: plan(1) });
    deps.runStep.mockRejectedValueOnce(new Error("duplicate key value violates constraint"));
    await runDailySearch(AT, deps);
    expect((await deps.store.latest())?.error).toBe("A search couldn't be finished.");
  });

  it("records the reason when a search says it can't run", async () => {
    const deps = setup({ plan: plan(1) });
    deps.runStep.mockRejectedValueOnce(new JobSearchUnavailableError("No search to run.", 409));
    await runDailySearch(AT, deps);
    expect((await deps.store.latest())?.error).toBe("No search to run.");
  });

  it("spends nothing when the day can't be claimed", async () => {
    const deps = setup();
    deps.store.claim = vi.fn().mockRejectedValue(new Error("offline"));
    await expect(runDailySearch(AT, deps)).rejects.toThrow("offline");
    expect(deps.runStep).not.toHaveBeenCalled();
  });
});
