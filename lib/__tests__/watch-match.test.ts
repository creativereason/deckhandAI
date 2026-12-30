import { describe, expect, it } from "vitest";
import { isAvoided, matchPosting, UNKNOWN_LOCATION_NOTE } from "@/lib/watch-match";
import type { PreferencesConfig } from "@/lib/config";

const prefs: PreferencesConfig = { titles: ["Director of Product Design"], locations: { remote: true, hub_city: "Austin", hub_state: "TX" } };
const posting = (title: string, places: string[] = ["Austin, TX"], remote = false) => ({ title, places, remote });

describe("matchPosting", () => {
  // Z
  it("matches nothing without target titles", () => {
    expect(matchPosting(posting("Design Director"), {})).toBeUndefined();
  });

  // O
  it("matches a title holding every word of a target title", () => {
    expect(matchPosting(posting("Sr. Director, Product Design"), prefs)).toEqual({ group: "local", note: "" });
  });

  // M
  it.each(["Product Designer", "Director of Engineering", "Director of Product Design Intern"])("leaves out %s", (title) => {
    expect(matchPosting(posting(title), prefs)).toBeUndefined();
  });

  it("keeps a remote role anywhere, and drops it when remote is off", () => {
    const role = posting("Director of Product Design", ["Remote - US"]);
    expect(matchPosting(role, prefs)?.group).toBe("remote");
    expect(matchPosting(role, { ...prefs, locations: { ...prefs.locations, remote: false } })).toBeUndefined();
  });

  // B
  it("drops another city, unless one of the listed places is the hub", () => {
    expect(matchPosting(posting("Director of Product Design", ["Denver, CO"]), prefs)).toBeUndefined();
    expect(matchPosting(posting("Director of Product Design", ["Denver", "Austin"]), prefs)?.group).toBe("local");
  });

  it.each([[[]], [["2 Locations"]], [["Hybrid"]]])("keeps a location it can't read (%j) and says so", (places) => {
    expect(matchPosting(posting("Director of Product Design", places), prefs)).toEqual({ group: "remote", note: UNKNOWN_LOCATION_NOTE });
  });

  it("keeps every place when no location preference is set", () => {
    expect(matchPosting(posting("Director of Product Design", ["Denver"]), { titles: prefs.titles })).toBeDefined();
  });
});

describe("isAvoided", () => {
  it("matches the avoid list on tidied names", () => {
    expect(isAvoided("Acme, Inc.", { avoid_companies: ["acme"] })).toBe(true);
    expect(isAvoided("Contoso", { avoid_companies: ["acme"] })).toBe(false);
    expect(isAvoided("Contoso", undefined)).toBe(false);
  });
});
