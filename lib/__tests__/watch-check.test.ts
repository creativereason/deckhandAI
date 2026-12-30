import { describe, expect, it, vi } from "vitest";
import { BoardError } from "@/lib/company-boards-fetch";
import type { Posting } from "@/lib/company-boards-parse";
import { checkWatched, type WatchDeps } from "@/lib/watch-check";
import { memoryWatchStore } from "@/lib/watch-store";
import type { AppConfig } from "@/lib/config";
import type { TrackedJob } from "@/lib/supabase-jobs";

const config: AppConfig = {
  preferences: { titles: ["Design Director"], avoid_companies: ["Tailspin"] },
  search_companies: [{ company: "Acme", careers_url: "https://jobs.lever.co/acme" }],
};
const posting = (title: string, n = 1): Posting => ({ id: String(n), title, url: `https://jobs.lever.co/acme/${n}`, places: ["Remote"], remote: true, salary: "", summary: "Lead the team." });
const tracked = (role: string, extra: Partial<TrackedJob> = {}): TrackedJob => ({ id: "1", section: "passed", company: "Acme", role, url: "", archived: false, ...extra });

function setup(options: { postings?: Posting[]; board?: TrackedJob[]; config?: AppConfig } = {}) {
  const added: Record<string, unknown>[] = [];
  let now = new Date("2026-06-01T12:00:00Z");
  const deps: WatchDeps = {
    readConfig: async () => options.config ?? config,
    store: memoryWatchStore(),
    fetchPostings: vi.fn(async () => options.postings ?? []),
    fetchDetail: vi.fn(async () => ({ summary: "Detail.", salary: "" })),
    listForMatching: vi.fn(async () => options.board ?? []),
    addJobs: vi.fn(async (jobs) => void added.push(...jobs)),
    now: () => now,
  };
  return { deps, added, later: (hours: number) => { now = new Date(now.getTime() + hours * 3_600_000); } };
}

describe("checkWatched", () => {
  // Z
  it("does nothing with no companies", async () => {
    const { deps } = setup({ config: {} });
    expect(await checkWatched({ force: false }, deps)).toEqual({ added: 0, companies: [], needsTitles: true });
    expect(deps.listForMatching).not.toHaveBeenCalled();
  });

  // O
  it("adds a matching role to the Inbox and records the check", async () => {
    const { deps, added } = setup({ postings: [posting("Design Director"), posting("Engineer", 2)] });
    const result = await checkWatched({ force: false }, deps);

    expect(added).toEqual([expect.objectContaining({ company: "Acme", role: "Design Director", url: "https://jobs.lever.co/acme/1", scrapeGroup: "remote", scrapeDate: "2026-06-01" })]);
    expect(added[0].notes).toContain("Lead the team.");
    expect(result.added).toBe(1);
    expect(result.companies[0]).toMatchObject({ company: "Acme", board: "Lever", openRoles: 2, matches: 1, checkedAt: "2026-06-01T12:00:00.000Z" });
  });

  // M
  it("leaves out roles already tracked, archived ones included, and reads the board once", async () => {
    const { deps, added } = setup({ postings: [posting("Design Director"), posting("Design Director, Brand", 2)], board: [tracked("Design Director", { archived: true })] });
    await checkWatched({ force: false }, deps);

    expect(added.map((j) => j.role)).toEqual(["Design Director, Brand"]);
    expect(deps.listForMatching).toHaveBeenCalledTimes(1);
  });

  it("adds a word-order match with a line saying so", async () => {
    const { deps, added } = setup({ postings: [posting("Director, Design")], board: [tracked("Design Director")] });
    await checkWatched({ force: false }, deps);
    expect(added[0].notes).toContain("Possible duplicate of Design Director at Acme.");
  });

  it("adds one of two openings with the same title", async () => {
    const { deps, added } = setup({ postings: [posting("Design Director", 1), posting("Design Director", 2)] });
    await checkWatched({ force: false }, deps);
    expect(added).toHaveLength(1);
  });

  // B
  it("checks a company at most once a day, unless asked", async () => {
    const { deps, later } = setup();
    await checkWatched({ force: false }, deps);
    later(23);
    await checkWatched({ force: false }, deps);
    expect(deps.fetchPostings).toHaveBeenCalledTimes(1);
    await checkWatched({ force: true }, deps);
    expect(deps.fetchPostings).toHaveBeenCalledTimes(2);
    later(25);
    await checkWatched({ force: false }, deps);
    expect(deps.fetchPostings).toHaveBeenCalledTimes(3);
  });

  it("adds a job once when two tabs check together", async () => {
    const { deps, added } = setup({ postings: [posting("Design Director")] });
    await Promise.all([checkWatched({ force: false }, deps), checkWatched({ force: true }, deps)]);
    expect(added).toHaveLength(1);
  });

  it("never brings back a role that has left the board", async () => {
    const { deps, added, later } = setup({ postings: [posting("Design Director")] });
    await checkWatched({ force: false }, deps);
    later(25);
    await checkWatched({ force: false }, deps);
    expect(added).toHaveLength(1);
  });

  it("asks for Greenhouse details only for roles it will add", async () => {
    const greenhouse: AppConfig = { ...config, search_companies: [{ company: "Acme", careers_url: "https://boards.greenhouse.io/acme" }] };
    const { deps, added } = setup({ config: greenhouse, postings: [{ ...posting("Design Director"), summary: "" }, { ...posting("Engineer", 2), summary: "" }] });
    await checkWatched({ force: false }, deps);
    expect(deps.fetchDetail).toHaveBeenCalledTimes(1);
    expect(added[0].notes).toContain("Detail.");
  });

  it("skips companies on the avoid list and companies with no board", async () => {
    const { deps } = setup({ config: { ...config, search_companies: [{ company: "Tailspin", careers_url: "https://jobs.lever.co/tailspin" }, { company: "Contoso" }] } });
    const result = await checkWatched({ force: true }, deps);
    expect(deps.fetchPostings).not.toHaveBeenCalled();
    expect(result.companies).toMatchObject([{ company: "Tailspin", avoided: true }, { company: "Contoso" }]);
    expect(result.companies[1].board).toBeUndefined();
  });

  // E
  it("records why a board could not be checked and keeps going", async () => {
    const two: AppConfig = { ...config, search_companies: [...config.search_companies!, { company: "Contoso", careers_url: "https://jobs.lever.co/contoso" }] };
    const { deps } = setup({ config: two });
    vi.mocked(deps.fetchPostings).mockImplementation(async (ref) => {
      if (ref.token === "acme") throw new BoardError("not-found");
      return [];
    });
    const { companies } = await checkWatched({ force: false }, deps);
    expect(companies[0].error).toBe("not-found");
    expect(companies[1]).toMatchObject({ openRoles: 0, matches: 0 });
  });

  it("says a save failed and tries those roles again next time", async () => {
    const { deps, added } = setup({ postings: [posting("Design Director")] });
    vi.mocked(deps.addJobs).mockRejectedValueOnce(new Error("down"));
    const failed = await checkWatched({ force: false }, deps);
    expect(failed.companies[0].error).toBe("save-failed");
    await checkWatched({ force: true }, { ...deps, now: () => new Date("2026-06-01T13:00:00Z") });
    expect(added).toHaveLength(1);
  });
});
