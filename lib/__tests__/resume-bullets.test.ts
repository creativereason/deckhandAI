import { describe, expect, it } from "vitest";
import { bulletRanges, defaultBullets, fitToRanges } from "@/lib/resume-bullets";

const NOW = new Date("2026-12-30T12:00:00Z");
const pool = (n: number) => Array.from({ length: n }, (_, i) => `Bullet ${i + 1}`);
const role = (company: string, start: string, end: string | null, bullets = 10) => ({ company, role: "Lead", start, end, bullets: pool(bullets) });
const ranges = (...roles: ReturnType<typeof role>[]) => bulletRanges(roles, NOW).map(({ min, max }) => [min, max]);

describe("bulletRanges", () => {
  // Z
  it("returns nothing for no work history", () => expect(bulletRanges([], NOW)).toEqual([]));
  // O
  it("gives the current role 4 to 5", () => expect(ranges(role("Now", "2024-10", null))).toEqual([[4, 5]]));
  // M
  it("gives past roles 2 to 3, and ones that ended over 10 years ago 1 to 2", () => {
    expect(ranges(role("Now", "2024-10", null), role("Past", "2017-05", "2022-11"), role("Old", "2007-09", "2011-12"))).toEqual([[4, 5], [2, 3], [1, 2]]);
  });
  // B
  it("goes by dates, not by the order in the profile", () => {
    expect(ranges(role("Old", "2007", "2011"), role("Now", "2024-10", null))).toEqual([[1, 2], [4, 5]]);
  });
  it("treats the latest role as current between jobs", () => {
    expect(ranges(role("Past", "2017-05", "2022-11"), role("Last", "2022-11", "2026-10"))).toEqual([[2, 3], [4, 5]]);
  });
  it("never asks for more bullets than a role has", () => expect(ranges(role("Now", "2024-10", null, 3), role("New", "2026-09", null, 0))).toEqual([[3, 3], [0, 0]]));
  // E
  it("doesn't mistake a role with no dates for a current one", () => expect(ranges(role("Now", "2024", null), role("Unknown", "", null))).toEqual([[4, 5], [2, 3]]));
});

describe("defaultBullets", () => {
  it("takes the first ones, up to each role's most", () => {
    expect(defaultBullets([role("Now", "2024-10", null), role("Old", "2007", "2011")], NOW).map((b) => b.length)).toEqual([5, 2]);
  });
});

describe("fitToRanges", () => {
  const experience = [role("Now", "2024-10", null), role("Past", "2017-05", "2022-11")];
  const pick = (company: string, bullets: string[]) => ({ company, role: "Lead", bullets });

  it("trims a role that got too many, keeping the most relevant, which come first", () => {
    const [now, past] = fitToRanges([pick("Now", pool(9)), pick("Past", ["Best", "Good", "Fine", "Extra"])], experience, NOW);
    expect(now.bullets).toHaveLength(5);
    expect(past.bullets).toEqual(["Best", "Good", "Fine"]);
  });
  it("fills in a role the AI left out, and drops one that isn't in the profile", () => {
    const fitted = fitToRanges([pick("Made up", ["No"]), pick("now ", ["Yes"])], experience, NOW);
    expect(fitted.map((r) => [r.company, r.bullets[0]])).toEqual([["Now", "Yes"], ["Past", "Bullet 1"]]);
  });
  it("adds no bullets to a role that has none saved", () => {
    expect(fitToRanges([pick("New", ["Invented"])], [role("New", "2026-09", null, 0)], NOW)[0].bullets).toEqual([]);
  });
});
