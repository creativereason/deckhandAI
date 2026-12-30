import { describe, expect, it } from "vitest";
import { buildSearchPasses, careersDomain, COMPANIES_PER_RUN, MAX_SEARCH_PASSES } from "@/lib/job-search-queries";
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

describe("buildSearchPasses with target companies", () => {
  const titles = ["Design Director", "VP Design"];
  const companies = (n: number) => Array.from({ length: n }, (_, i) => ({ company: `Co ${i}`, careers_url: `https://jobs.co${i}.com/search` }));

  // Z — Zero: no companies leaves the title searches alone
  it("adds nothing when the company list is empty", () => {
    expect(buildSearchPasses({ preferences: { titles: ["UX Lead"] }, search_companies: [] }, 0)).toEqual([
      { query: "\"UX Lead\" job opening remote", scrapeGroup: "remote" },
    ]);
  });

  // O — One: one company gets one search for all titles, kept on its careers site
  it("searches one company's careers site for the target titles", () => {
    const config: AppConfig = { preferences: { titles }, search_companies: [{ company: "Acme", careers_url: "https://careers.acme.com/jobs?q=design" }] };

    expect(buildSearchPasses(config, 0).at(-1)).toEqual({
      query: "\"Design Director\" OR \"VP Design\" jobs at Acme",
      scrapeGroup: "remote",
      company: "Acme",
      domain: "careers.acme.com",
    });
  });

  // O — One: a company with no careers page is searched by name across the web
  it("searches by name alone when there is no careers page", () => {
    expect(buildSearchPasses({ search_companies: [{ company: "Acme" }] }, 0)).toEqual([
      { query: "job openings at Acme", scrapeGroup: "remote", company: "Acme" },
    ]);
  });

  // M — Many: title searches keep room, and companies get up to COMPANIES_PER_RUN slots
  it("keeps the run at the cap with titles first, then companies", () => {
    const config: AppConfig = { preferences: { titles: ["A", "B", "C", "D", "E", "F"] }, search_companies: companies(5) };
    const passes = buildSearchPasses(config, 0);

    expect(passes).toHaveLength(MAX_SEARCH_PASSES);
    expect(passes.filter((p) => p.company)).toHaveLength(COMPANIES_PER_RUN);
    expect(passes[0].query).toBe("\"A\" job opening remote");
  });

  // M — Many: with few title searches, companies fill the rest of the run
  it("lets companies use the slots titles leave free", () => {
    const passes = buildSearchPasses({ preferences: { titles: ["A"] }, search_companies: companies(10) }, 0);

    expect(passes.map((p) => p.company ?? "title")).toEqual(["title", "Co 0", "Co 1", "Co 2", "Co 3", "Co 4"]);
  });

  // B — Boundary: each day starts where the day before stopped, wrapping round the list
  it("rotates through a long company list by day", () => {
    const config: AppConfig = { preferences: { titles: ["A", "B", "C"] }, search_companies: companies(7) };
    const day = (n: number) => buildSearchPasses(config, n).filter((p) => p.company).map((p) => p.company);

    expect(day(0)).toEqual(["Co 0", "Co 1", "Co 2"]);
    expect(day(1)).toEqual(["Co 3", "Co 4", "Co 5"]);
    expect(day(2)).toEqual(["Co 6", "Co 0", "Co 1"]);
  });

  // I — Interface: saved searches still win over titles, and companies still join them
  it("adds companies after saved searches", () => {
    const config: AppConfig = { websearch_passes: { boards: [{ query: "design lead" }] }, search_companies: companies(1) };

    expect(buildSearchPasses(config, 0).map((p) => p.company ?? p.query)).toEqual(["design lead", "Co 0"]);
  });

  // E — Exceptions: blank company names are dropped and a bad careers URL leaves the search unlimited
  it("skips blank companies and ignores a careers URL it can't read", () => {
    const config = { search_companies: [{ company: "  " }, { company: "Acme", careers_url: "not a url at all" }, null] } as unknown as AppConfig;

    expect(buildSearchPasses(config, 0)).toEqual([{ query: "job openings at Acme", scrapeGroup: "remote", company: "Acme" }]);
  });
});

describe("careersDomain", () => {
  // S — Simple: the host of the careers page, without www, and a bare host works too
  it.each([
    ["https://www.acme.com/careers", "acme.com"],
    ["https://Acme.wd5.myworkdayjobs.com/en-US/External", "acme.wd5.myworkdayjobs.com"],
    ["boards.greenhouse.io/acme", "boards.greenhouse.io"],
    ["", undefined],
    ["not a url at all", undefined],
  ])("reads %s as %s", (url, domain) => {
    expect(careersDomain(url)).toBe(domain);
  });
});

describe("buildSearchPasses with watched boards", () => {
  // A board Deckhand checks for free is not also paid for.
  it("leaves out a company whose job board is known", () => {
    const config: AppConfig = { search_companies: [{ company: "Acme", careers_url: "https://jobs.lever.co/acme" }, { company: "Contoso" }] };
    expect(buildSearchPasses(config, 0).map((p) => p.company)).toEqual(["Contoso"]);
  });
});
