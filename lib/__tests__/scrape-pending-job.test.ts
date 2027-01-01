import { describe, expect, it } from "vitest";
import { allTrackedJobs, pendingJob } from "../../scripts/lib/pending-job.mjs";

const base = { company: "Acme", role: "Sr. UX Designer", url: "https://example.com/jobs/1", scrapeDate: "2026-12-31" };

describe("pendingJob", () => {
  // Z — Zero: empty text fields stay empty strings, never undefined
  it("defaults salary and notes to empty strings", () => {
    const job = pendingJob({ ...base, scrapeGroup: "remote" });
    expect(job.salary).toBe("");
    expect(job.notes).toBe("");
  });

  // O — One: a remote listing gets the pending shape
  it("returns the pending shape for a remote listing", () => {
    expect(pendingJob({ ...base, scrapeGroup: "remote", notes: "Scraped today" })).toEqual({
      company: "Acme",
      role: "Sr. UX Designer",
      url: "https://example.com/jobs/1",
      salary: "",
      notes: "Scraped today",
      scrapeGroup: "remote",
      scrapeDate: "2026-12-31",
    });
  });

  // M — Many: a local listing keeps the local group
  it("keeps the local group for a local listing", () => {
    expect(pendingJob({ ...base, scrapeGroup: "local" }).scrapeGroup).toBe("local");
  });

  // B — Boundary: any value other than local falls back to remote
  it("falls back to remote for an unknown group", () => {
    expect(pendingJob({ ...base, scrapeGroup: "staffing" }).scrapeGroup).toBe("remote");
    expect(pendingJob({ ...base, scrapeGroup: undefined }).scrapeGroup).toBe("remote");
  });

  // B — Boundary: a fit the scraper computed is kept; a missing one is left out
  it("keeps a fit the scraper computed", () => {
    expect(pendingJob({ ...base, scrapeGroup: "remote", fit: "good" }).fit).toBe("good");
  });

  it("leaves fit out when the scraper did not compute one", () => {
    expect("fit" in pendingJob({ ...base, scrapeGroup: "remote" })).toBe(false);
  });
});

describe("allTrackedJobs", () => {
  // Z — Zero: an empty board has no tracked jobs
  it("returns an empty list for an empty board", () => {
    expect(allTrackedJobs({})).toEqual([]);
  });

  // O — One: a single job in one section is returned
  it("returns the jobs from one section", () => {
    const job = { company: "Acme", role: "Designer", url: "u1" };
    expect(allTrackedJobs({ prospect: [job] })).toEqual([job]);
  });

  // M — Many: jobs from every section are returned, pending and passed included
  it("returns jobs from all six sections, including pending and passed", () => {
    const board = {
      applied: [{ company: "A", role: "r", url: "a" }],
      prospect: [{ company: "P", role: "r", url: "p" }],
      local: [{ company: "L", role: "r", url: "l" }],
      staffing: [{ company: "S", role: "r", url: "s" }],
      passed: [{ company: "X", role: "r", url: "x" }],
      pending: [{ company: "N", role: "r", url: "n" }],
    };
    expect(allTrackedJobs(board).map((j) => j.company).sort()).toEqual(["A", "L", "N", "P", "S", "X"]);
  });

  // E — Exception: a JSON board with no pending key (older files) does not throw
  it("ignores a section that is missing from the board", () => {
    expect(allTrackedJobs({ applied: [{ company: "A", role: "r", url: "a" }] })).toHaveLength(1);
  });
});
