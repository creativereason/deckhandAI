import { describe, expect, it } from "vitest";
import { MAX_POSTINGS, parseAshby, parseGreenhouse, parseGreenhouseDetail, parseLever, plainSummary, SUMMARY_LIMIT } from "@/lib/company-boards-parse";

describe("board parsers", () => {
  // Z
  it("reads an empty board", () => {
    expect(parseGreenhouse({ jobs: [] })).toEqual([]);
    expect(parseLever([])).toEqual([]);
    expect(parseAshby({ jobs: [] })).toEqual([]);
  });

  // O
  it("reads a Greenhouse posting", () => {
    const body = { jobs: [{ id: 12, title: " Design Director ", absolute_url: "https://boards.greenhouse.io/acme/jobs/12", location: { name: "Austin, TX" } }] };
    expect(parseGreenhouse(body)).toEqual([{ id: "12", title: "Design Director", url: "https://boards.greenhouse.io/acme/jobs/12", places: ["Austin, TX"], remote: false, salary: "", summary: "" }]);
  });

  it("reads Greenhouse's escaped description and pay range", () => {
    const detail = parseGreenhouseDetail({ content: "&lt;p&gt;Lead the team.&lt;/p&gt;", pay_input_ranges: [{ min_cents: 18000000, max_cents: 21000000, currency_type: "USD" }] });
    expect(detail).toEqual({ summary: "Lead the team.", salary: "USD 180,000 to 210,000" });
  });

  it("reads a Lever posting", () => {
    const [posting] = parseLever([{ text: "Design Director", hostedUrl: "https://jobs.lever.co/acme/1", categories: { location: "Austin", allLocations: ["Austin", "Denver"] }, workplaceType: "remote", salaryRange: { currency: "USD", interval: "per-year-salary", min: 180000, max: 210000 }, descriptionPlain: "Lead the team." }]);
    expect(posting).toMatchObject({ title: "Design Director", places: ["Austin", "Denver"], remote: true, salary: "USD 180,000 to 210,000 per year", summary: "Lead the team." });
  });

  it("reads an Ashby posting", () => {
    const [posting] = parseAshby({ jobs: [{ title: "Design Director", jobUrl: "https://jobs.ashbyhq.com/acme/1", location: "Austin", secondaryLocations: [{ location: "Denver" }], isRemote: true, descriptionHtml: "<p>Lead &amp; hire.</p>", compensation: { compensationTierSummary: "$180K - $210K" } }] });
    expect(posting).toMatchObject({ places: ["Austin", "Denver"], remote: true, salary: "$180K - $210K", summary: "Lead & hire." });
  });

  // M: a bad entry is skipped, the rest are kept
  it("skips entries it can't use", () => {
    const jobs = [null, { title: "" , jobUrl: "https://x.example/1" }, { title: "A", jobUrl: "javascript:alert(1)" }, { title: "Hidden", jobUrl: "https://x.example/2", isListed: false }, { title: "Kept", jobUrl: "https://x.example/3", location: 7 }];
    expect(parseAshby({ jobs }).map((p) => p.title)).toEqual(["Kept"]);
  });

  // B
  it("caps how many postings it reads and how long a summary is", () => {
    const jobs = Array.from({ length: MAX_POSTINGS + 5 }, (_, i) => ({ title: `Role ${i}`, jobUrl: `https://x.example/${i}` }));
    expect(parseAshby({ jobs })).toHaveLength(MAX_POSTINGS);
    expect(plainSummary("word ".repeat(2000)).length).toBeLessThanOrEqual(SUMMARY_LIMIT + 3);
  });

  it("drops scripts, tags and control characters from text", () => {
    expect(plainSummary("<script>steal()</script><style>a{}</style><ul><li>One</li><li>Two\u0007</li></ul>")).toBe("One\nTwo");
  });

  // E
  it("refuses an answer that isn't a job list", () => {
    expect(() => parseGreenhouse({ error: "nope" })).toThrow();
    expect(() => parseLever({ ok: false })).toThrow();
    expect(() => parseAshby("<html>")).toThrow();
  });
});
