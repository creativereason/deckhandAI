import { describe, expect, it } from "vitest";
import { buildSearchPasses, MAX_SEARCH_PASSES } from "@/lib/job-search-queries";
import type { AppConfig } from "@/lib/config";

describe("buildSearchPasses", () => {
  // Z — Zero
  it("returns no searches when there are no target titles and no saved searches", () => {
    expect(buildSearchPasses({})).toEqual([]);
  });

  // O — One
  it("builds a remote search from one target title", () => {
    const config: AppConfig = { preferences: { titles: ["Head of Design"] } };

    expect(buildSearchPasses(config)).toEqual([
      { query: "\"Head of Design\" job opening remote", scrapeGroup: "remote" },
    ]);
  });

  // M — Many
  it("adds a local search per title when a hub city is set", () => {
    const config: AppConfig = {
      preferences: { titles: ["Design Director", "VP Design"], locations: { remote: true, hub_city: "Austin", hub_state: "TX" } },
    };

    expect(buildSearchPasses(config)).toEqual([
      { query: "\"Design Director\" job opening remote", scrapeGroup: "remote" },
      { query: "\"Design Director\" job opening \"Austin, TX\"", scrapeGroup: "local" },
      { query: "\"VP Design\" job opening remote", scrapeGroup: "remote" },
      { query: "\"VP Design\" job opening \"Austin, TX\"", scrapeGroup: "local" },
    ]);
  });

  // B — Boundary: someone who only wants local work gets no remote searches
  it("skips remote searches when remote is turned off", () => {
    const config: AppConfig = {
      preferences: { titles: ["Design Director"], locations: { remote: false, hub_city: "Austin" } },
    };

    expect(buildSearchPasses(config)).toEqual([
      { query: "\"Design Director\" job opening \"Austin\"", scrapeGroup: "local" },
    ]);
  });

  // B — Boundary: blank titles are ignored
  it("ignores blank titles", () => {
    expect(buildSearchPasses({ preferences: { titles: ["  ", ""] } })).toEqual([]);
  });

  // B — Boundary: a long title list is capped, so one click never runs dozens of searches
  it("caps the number of searches", () => {
    const titles = Array.from({ length: 20 }, (_, i) => `Title ${i}`);

    expect(buildSearchPasses({ preferences: { titles } })).toHaveLength(MAX_SEARCH_PASSES);
  });

  // I — Interface: saved searches in config win over the ones built from titles
  it("uses saved websearch_passes when the config has them", () => {
    const config: AppConfig = {
      preferences: { titles: ["Ignored"] },
      websearch_passes: {
        boards: [{ query: "site:jobs.lever.co design director", scrapeGroup: "remote" }],
        local: [{ query: "design director Austin", scrapeGroup: "local" }],
      },
    };

    expect(buildSearchPasses(config)).toEqual([
      { query: "site:jobs.lever.co design director", scrapeGroup: "remote" },
      { query: "design director Austin", scrapeGroup: "local" },
    ]);
  });

  // E — Exceptions: a malformed saved search is dropped, and an unknown group reads as remote
  it("drops saved searches without a query and defaults the group to remote", () => {
    const config = {
      websearch_passes: { boards: [{ scrapeGroup: "local" }, { query: " design lead ", scrapeGroup: "elsewhere" }], bad: "nope" },
    } as unknown as AppConfig;

    expect(buildSearchPasses(config)).toEqual([{ query: "design lead", scrapeGroup: "remote" }]);
  });

  // S — Simple: saved searches that are all invalid fall back to the titles
  it("falls back to titles when no saved search is usable", () => {
    const config: AppConfig = { preferences: { titles: ["UX Lead"] }, websearch_passes: { empty: [] } };

    expect(buildSearchPasses(config)).toEqual([{ query: "\"UX Lead\" job opening remote", scrapeGroup: "remote" }]);
  });
});
