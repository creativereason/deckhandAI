import { describe, expect, it, vi } from "vitest";
import { runScrape } from "@/lib/scrape-run";

vi.mock("@/lib/jobs-repository", () => ({
  readJobs: vi.fn().mockResolvedValue({ applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [] }),
  jobRepository: vi.fn(() => ({ addMany: vi.fn() })),
}));
vi.mock("@/lib/score", () => ({ scoreNewPendingJobs: vi.fn() }));

/** A results page whose pager names buttons the way Playwright matches them: by substring unless `exact`. */
function pagedSite(buttons: string[]) {
  const clicked: string[] = [];
  const page = {
    goto: async () => {},
    waitForTimeout: async () => {},
    close: async () => {},
    locator: () => ({ count: async () => 0 }),
    getByRole: (_role: string, { name, exact }: { name: string; exact?: boolean }) => {
      const matches = clicked.includes(name) ? [] : buttons.filter((b) => (exact ? b === name : b.includes(name)));
      return {
        count: async () => matches.length,
        evaluate: async () => {
          if (matches.length > 1) throw new Error(`strict mode violation: ${matches.length} elements`);
          clicked.push(name);
        },
      };
    },
  };
  const playwright = { chromium: { launch: async () => ({ newPage: async () => page, close: async () => {} }) } };
  return { playwright, clicked };
}

describe("runScrape pagination", () => {
  // B — Boundary: "Page 2" is also the start of "Page 21"
  it("clicks only the next page's button when a later page number begins with it", async () => {
    const { playwright, clicked } = pagedSite(["Page 2", "Page 21"]);

    const { log } = await runScrape(playwright, { targets: [{ company: "Acme", url: "https://x.test", paginateByRole: true }] });

    expect(log[0]).toMatchObject({ status: "ok" });
    expect(clicked).toEqual(["Page 2"]);
  });
});
