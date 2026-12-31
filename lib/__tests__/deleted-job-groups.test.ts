import { describe, expect, it } from "vitest";
import { groupDeletedJobs, type DeletedBy, type DeletedJob } from "@/lib/deleted-job-groups";

// Local-time constructors, so the calendar-day assertions hold in any time zone.
const at = (year: number, month: number, day: number, hour = 12) => new Date(year, month - 1, day, hour).toISOString();
const now = new Date(2026, 11, 30, 15);
const you: DeletedBy = { kind: "you" };
const job = (id: string, deletedAt: string, deletedBy: DeletedBy = you): DeletedJob => ({
  id, section: "prospect", company: id, role: "Designer", deletedAt, deletedBy,
});

describe("groupDeletedJobs", () => {
  // Z — Zero
  it("returns no groups when there are no jobs", () => {
    expect(groupDeletedJobs([], now)).toEqual([]);
  });

  // O — One
  it("returns one group labelled today", () => {
    expect(groupDeletedJobs([job("a", at(2026, 12, 30))], now)).toMatchObject([{ by: you, day: "today", jobs: [{ id: "a" }] }]);
  });

  // M — Many
  it("returns separate groups for different deleters, newest group first", () => {
    const duet: DeletedBy = { kind: "named", name: "Duet" };
    const groups = groupDeletedJobs([job("a", at(2026, 12, 30, 9)), job("b", at(2026, 12, 30, 10), duet), job("c", at(2026, 12, 30, 8))], now);
    expect(groups.map((g) => g.jobs.map((j) => j.id))).toEqual([["b"], ["a", "c"]]);
    expect(new Set(groups.map((g) => g.key)).size).toBe(2);
  });

  // B — Boundary
  it("returns two groups for deletions either side of midnight", () => {
    const groups = groupDeletedJobs([job("a", at(2026, 12, 30, 0)), job("b", at(2026, 12, 29, 23))], now);
    expect(groups.map((g) => g.day)).toEqual(["today", "yesterday"]);
  });

  it("returns a month and day for older jobs, and adds the year when it differs", () => {
    const groups = groupDeletedJobs([job("a", at(2026, 12, 22)), job("b", at(2025, 12, 22))], now);
    expect(groups.map((g) => g.day)).toEqual(["Dec 22", "Dec 22, 2025"]);
  });

  it("returns yesterday across a year boundary", () => {
    expect(groupDeletedJobs([job("a", at(2026, 12, 31))], new Date(2027, 0, 1, 9))[0].day).toBe("yesterday");
  });
});
