import { describe, expect, it } from "vitest";
import { buildLocalRegex, isLocalListing, isQualifyingAssumeLocal, isQualifyingLocal, isQualifyingRemoteOrLocal } from "@/lib/scrape-filters";

describe("buildLocalRegex", () => {
  // Z — Zero: missing hub config should not accidentally match every listing.
  it("returns a regex that does not match locations when hub city and state are missing", () => {
    const localRegex = buildLocalRegex();

    expect(localRegex.test("Chicago, IL")).toBe(false);
  });
});

describe("isQualifyingRemoteOrLocal", () => {
  // O — One: common seniority shorthand should qualify like the full word.
  it("returns true for a remote Sr. UX Designer listing", () => {
    const localRegex = buildLocalRegex("Chicago", "IL");

    const qualifies = isQualifyingRemoteOrLocal("Sr. UX Designer", "Remote", localRegex);

    expect(qualifies).toBe(true);
  });
});

const AUSTIN = buildLocalRegex("Austin", "TX");

describe("isQualifyingLocal", () => {
  it.each([
    ["a senior design role in the hub city", "Senior Product Designer", "Austin, TX", true],
    ["a remote role that names the hub city", "Senior Product Designer", "Remote, Austin", false],
    ["a role somewhere else", "Senior Product Designer", "Denver, CO", false],
    ["a junior role", "Junior Product Designer", "Austin, TX", false],
    ["another profession", "Senior Accountant", "Austin, TX", false],
  ])("answers for %s", (_case, title, location, expected) => {
    expect(isQualifyingLocal(title, location, AUSTIN)).toBe(expected);
  });
});

describe("isLocalListing", () => {
  it("reads the title when there is no location", () => {
    expect(isLocalListing("Designer, Austin", "", AUSTIN)).toBe(true);
  });
  it("returns false for a remote listing", () => {
    expect(isLocalListing("Designer", "Austin or remote", AUSTIN)).toBe(false);
  });
});

describe("isQualifyingAssumeLocal", () => {
  it("returns true without a location when the page already filters to the metro", () => {
    expect(isQualifyingAssumeLocal("Senior UX Designer", "", AUSTIN, "", true)).toBe(true);
  });
  it("returns false without a location when it doesn't", () => {
    expect(isQualifyingAssumeLocal("Senior UX Designer", "", AUSTIN)).toBe(false);
  });
  it("finds the city in the link", () => {
    expect(isQualifyingAssumeLocal("Senior UX Designer", "", AUSTIN, "/jobs/austin/12")).toBe(true);
  });
  it("returns false for a remote role elsewhere, even on a filtered page", () => {
    expect(isQualifyingAssumeLocal("Senior UX Designer", "Remote", AUSTIN, "", true)).toBe(false);
  });
});
