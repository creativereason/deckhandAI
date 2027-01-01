// @vitest-environment node
import { describe, expect, it } from "vitest";
import { checkedBrief } from "@/lib/company-brief-check";
import { parseBriefAnswer, type BriefAnswer } from "@/lib/company-brief-text";

const question = { company: "Harborline", role: "Director of Product Design", site: null };
const funding = { url: "https://news.example/harborline-c", title: "Harborline raises Series C", text: "Oct 14, 2026. Harborline raised $60 million in a Series C round. It now has about 240 employees." };
const nothing: BriefAnswer = { about: null, stage: null, size: null, layoffs: null, news: [] };
const check = (over: Partial<BriefAnswer>, sources = [funding]) => checkedBrief({ ...nothing, ...over }, sources, question);
const claim = (value: string, over: object = {}) => ({ value, source: "1", ...over });

describe("checkedBrief", () => {
  it("returns nothing when the answer holds nothing", () => {
    expect(checkedBrief(nothing, [], question)).toEqual({ about: null, stage: null, size: null, layoffs: null, news: [] });
  });
  it("returns the fact with its link when the source says it", () => {
    expect(check({ stage: claim("Series C, $60M raised") }).stage).toEqual({ value: "Series C, $60M raised", sourceUrl: funding.url, sourceLabel: "news.example/harborline-c" });
  });
  it("returns every fact when each is in its source", () => {
    const found = check({ stage: claim("Series C"), size: claim("About 240 people") });
    expect([found.stage?.value, found.size?.value]).toEqual(["Series C", "About 240 people"]);
  });
  it.each([
    ["the amount differs", "Series C, $90M raised"],
    ["the series differs", "Series D"],
    ["the scale differs", "Series C, $60B raised"],
    ["the currency differs", "Series C, €60M raised"],
    ["a name isn't there", "Acquired by Fernwood Health"],
  ])("returns no stage when %s", (_why, value) => {
    expect(check({ stage: claim(value) }).stage).toBeNull();
  });
  it.each(["2", "0", "https://other.example/x"])("returns no fact when its source %s was never read", (source) => {
    expect(check({ stage: claim("Series C", { source }) }).stage).toBeNull();
  });
  it("returns the fact when the source is given by its address", () => {
    expect(check({ stage: claim("Series C", { source: funding.url }) }).stage?.value).toBe("Series C");
  });
  it("returns no fact when the source doesn't name the company", () => {
    const other = { ...funding, url: "https://news.example/x", title: "A funding round", text: "Harbor Lane raised a Series C." };
    expect(check({ stage: claim("Series C") }, [other]).stage).toBeNull();
  });
  it("returns no fact when another company on a list page is the one it describes", () => {
    const list = { url: "https://news.example/list", title: "This week's rounds", text: "Harborline hired a new chief.\nFernwood Health did too.\nQuillon raised a Series C." };
    expect(check({ stage: claim("Series C") }, [list]).stage).toBeNull();
  });
  it("returns no fact when its parts sit far apart on the page", () => {
    const page = { ...funding, text: "Harborline raised a Series C.\nOne.\nTwo.\nThe market raised $60 million." };
    expect(check({ stage: claim("Series C, $60M") }, [page]).stage).toBeNull();
  });
  it("returns no size when the number counts something else", () => {
    expect(check({ size: claim("240 people") }, [{ ...funding, text: "Harborline serves 240 terminals." }]).size).toBeNull();
  });
  it("returns no public stage when the page only says public in passing", () => {
    expect(check({ stage: claim("Public company") }, [{ ...funding, text: "Harborline has a public API." }]).stage).toBeNull();
  });
  it("returns layoffs when the source reports them", () => {
    const cut = { ...funding, title: "Harborline layoffs", text: "Harborline laid off 30 people in March." };
    expect(check({ layoffs: claim("Laid off 30 people") }, [cut]).layoffs?.value).toBe("Laid off 30 people");
  });
  it.each([
    ["the source says there were none", "Laid off staff", "Harborline has had no layoffs. Its staff grew."],
    ["the source never mentions them", "No layoffs", "Harborline has no office in Boston."],
  ])("returns no layoffs when %s", (_why, value, text) => {
    expect(check({ layoffs: claim(value) }, [{ ...funding, title: "Harborline", text }]).layoffs).toBeNull();
  });
  it("returns no fact when its value claims nothing a source could confirm", () => {
    expect(check({ stage: claim("Raised funding") }).stage).toBeNull();
  });
  it.each(["Harborline denied it was acquired by Fernwood.", "Harborline wasn't acquired by Fernwood."])("returns no fact when the source says the opposite: %s", (text) => {
    const page = { ...funding, title: "Harborline", text };
    const found = check({ stage: claim("Acquired by Fernwood"), news: [{ headline: "Acquired by Fernwood", source: "1" }] }, [page]);
    expect([found.stage, found.news]).toEqual([null, []]);
  });
  it("returns the date only when the source text has it", () => {
    expect(check({ stage: claim("Series C", { date: "2026-10-14" }) }).stage?.date).toBe("2026-10-14");
    expect(check({ stage: claim("Series C", { date: "2026-10-02" }) }).stage?.date).toBe("2026-10");
    expect(check({ stage: claim("Series C", { date: "2026-11" }) }).stage).not.toHaveProperty("date");
  });
  it("returns no more than four news items, newest first, leaving out unchecked ones", () => {
    const page = { url: "https://news.example/n", title: "Harborline news", text: ["Jan 2026: opened Boston office.", "Feb 2026: opened Denver office.", "Mar 2026: opened Austin office.", "Apr 2026: opened Miami office.", "May 2026: opened Tulsa office."].join("\n\n") };
    const cities = ["Boston", "Denver", "Austin", "Miami", "Tulsa"];
    const news = cities.map((city, i) => ({ headline: `Opened ${city} office`, source: "1", date: `2026-0${i + 1}` }));
    const found = check({ news: [{ headline: "Opened Paris office", source: "1" }, ...news] }, [page]).news;
    expect(found.map((item) => item.value)).toEqual(["Opened Tulsa office", "Opened Miami office", "Opened Austin office", "Opened Denver office"]);
  });
  it("returns the about text with its sources when they support it", () => {
    const page = { url: "https://harborline.example/about", title: "About Harborline", text: "Harborline makes scheduling software for ports and freight terminals." };
    const about = { text: "Harborline makes scheduling software for ports. It has offices in Lisbon and 900 staff.", sources: ["1", "7"] };
    expect(check({ about }, [page]).about).toEqual({ text: "Harborline makes scheduling software for ports.", sources: [{ url: page.url, label: "harborline.example/about" }] });
  });
  it("returns no about text when nothing it says is in the sources", () => {
    expect(check({ about: { text: "A leading maker of rockets.", sources: ["1"] } }).about).toBeNull();
  });
  it("returns no fact from another company's own site when the website is known", () => {
    const twin = { ...funding, url: "https://harborline.co.example/news" };
    expect(checkedBrief({ ...nothing, stage: claim("Series C") }, [twin], { ...question, site: "harborline.example" }).stage).toBeNull();
  });
});

describe("parseBriefAnswer", () => {
  it.each(["", "no json here", "[]", '{"about": null, "run": "rm"}'])("returns null when the answer is %j", (raw) => {
    expect(parseBriefAnswer(raw)).toBeNull();
  });
  it("returns the fields when the answer has text around it", () => {
    const raw = 'Here:\n{"about":null,"stage":{"value":"Seed","source":2},"size":null,"layoffs":null,"news":[]}';
    expect(parseBriefAnswer(raw)?.stage).toEqual({ value: "Seed", source: "2" });
  });
  it("returns the rest when one field or news item is malformed", () => {
    const raw = '{"about":7,"stage":{"value":""},"size":{"value":"9 people","source":"1"},"layoffs":null,"news":[{"headline":"x","source":"1","run":true},{"headline":"Opened","source":"1"}]}';
    expect(parseBriefAnswer(raw)).toEqual({ about: null, stage: null, size: { value: "9 people", source: "1" }, layoffs: null, news: [{ headline: "Opened", source: "1" }] });
  });
});
