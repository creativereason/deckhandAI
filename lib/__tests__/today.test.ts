import { describe, expect, it } from "vitest";
import { buildFunnel, buildNextSteps } from "@/lib/today";
import type { AppliedJob, JobsData, ProspectJob } from "@/lib/jobs";

const empty = (): JobsData => ({ applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [] }) as JobsData;
const applied = (over: Partial<AppliedJob>): AppliedJob => ({ company: "Acme", role: "Lead", status: "applied", date: "2026-11-01", salary: "", notes: "", url: "", ...over });
const prospect = (over: Partial<ProspectJob>): ProspectJob => ({ company: "Bravo", role: "Head", fit: "good", salary: "", notes: "", url: "", ...over });
const NOW = new Date("2026-11-16");

describe("buildFunnel", () => {
  // Z
  it("returns five stages with zero counts for an empty board", () => {
    expect(buildFunnel(empty()).map((s) => s.count)).toEqual([0, 0, 0, 0, 0]);
  });
  // M
  it("counts all three prospect sections together and applications by status", () => {
    const jobs = { ...empty(), prospect: [prospect({})], local: [prospect({})], staffing: [prospect({})], applied: [applied({ status: "interview" }), applied({ status: "interview" }), applied({ status: "offer" })] };
    const counts = Object.fromEntries(buildFunnel(jobs).map((s) => [s.id, s.count]));
    expect(counts).toMatchObject({ prospect: 3, applied: 0, interview: 2, offer: 1 });
  });
});

describe("buildNextSteps", () => {
  // Z
  it("returns nothing for an empty board", () => {
    expect(buildNextSteps(empty(), NOW)).toEqual([]);
  });
  // O
  it("flags an open offer", () => {
    const items = buildNextSteps({ ...empty(), applied: [applied({ status: "offer", company: "Loom" })] }, NOW);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: "offer", title: "Loom offer is open" });
  });
  // M
  it("summarises the inbox as one item with the count", () => {
    const pending = [{}, {}] as JobsData["pending"];
    expect(buildNextSteps({ ...empty(), pending }, NOW)[0].title).toBe("2 new jobs to triage");
  });
  // B — boundary: exactly 14 days is not stale yet, 15 is
  it("calls an application stale only after 14 days", () => {
    const at14 = applied({ date: "2026-11-02" });
    const at15 = applied({ date: "2026-11-01", company: "Old" });
    const items = buildNextSteps({ ...empty(), applied: [at14, at15] }, NOW);
    expect(items.map((i) => i.title)).toEqual(["No news from Old"]);
  });
  it("does not nag about ghost jobs or applications past the first stage", () => {
    const items = buildNextSteps({ ...empty(), applied: [applied({ date: "2026-01-01", isGhost: true }), applied({ date: "2026-01-01", status: "screening" })] }, NOW);
    expect(items.filter((i) => i.kind === "stale")).toEqual([]);
  });
  // E — a bad date never throws or counts as stale
  it("ignores applications with an unreadable date", () => {
    expect(buildNextSteps({ ...empty(), applied: [applied({ date: "soon" })] }, NOW)).toEqual([]);
  });
  it("only surfaces new strong-fit prospects", () => {
    const items = buildNextSteps({ ...empty(), prospect: [prospect({ fit: "strong", isNew: true }), prospect({ fit: "strong" }), prospect({ fit: "good", isNew: true })] }, NOW);
    expect(items.map((i) => i.kind)).toEqual(["strong-fit"]);
  });
  // B — duplicate company+role openings must not collide on React keys
  it("gives duplicate company+role jobs distinct item ids when they carry job ids", () => {
    const jobs: JobsData = {
      ...empty(),
      applied: [
        applied({ id: "o1", status: "offer" }), applied({ id: "o2", status: "offer" }),
        applied({ id: "i1", status: "interview" }), applied({ id: "i2", status: "interview" }),
        applied({ id: "s1", status: "applied", date: "2026-10-01" }), applied({ id: "s2", status: "applied", date: "2026-10-01" }),
      ],
      prospect: [prospect({ id: "p1", fit: "strong", isNew: true }), prospect({ id: "p2", fit: "strong", isNew: true })],
    };

    const ids = buildNextSteps(jobs, NOW).map((item) => item.id);

    expect(ids).toHaveLength(8);
    expect(new Set(ids).size).toBe(8);
  });
});
