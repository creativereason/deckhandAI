import { describe, expect, it } from "vitest";
import { findSameListing } from "@/lib/duplicate-listing";
import type { JobsData } from "@/lib/jobs";

const EMPTY: JobsData = { applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [] };
const stored = { id: "a", company: "Acme", role: "Designer", fit: "good" as const, salary: "", notes: "", url: "https://x.test/1" };
const board: JobsData = { ...EMPTY, passed: [stored] };

describe("findSameListing", () => {
  it("returns nothing on an empty board", () => {
    expect(findSameListing(EMPTY, stored)).toBeUndefined();
  });

  it("finds the same company, role and URL in any section", () => {
    expect(findSameListing(board, stored)).toEqual({ id: "a", section: "passed" });
  });

  it("ignores case and surrounding spaces in the name", () => {
    expect(findSameListing(board, { company: " acme ", role: "DESIGNER", url: " https://x.test/1 " })?.id).toBe("a");
  });

  it("treats a different URL as a different opening", () => {
    expect(findSameListing(board, { ...stored, url: "https://x.test/2" })).toBeUndefined();
  });

  it("treats two entries with no URL as the same listing", () => {
    const unlinked: JobsData = { ...EMPTY, prospect: [{ ...stored, url: "" }] };

    expect(findSameListing(unlinked, { company: "Acme", role: "Designer" })?.section).toBe("prospect");
  });
});
