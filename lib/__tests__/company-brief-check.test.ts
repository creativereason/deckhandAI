// @vitest-environment node
import { describe, expect, it } from "vitest";
import { checkedBrief } from "@/lib/company-brief-check";
import { parseBriefAnswer, type BriefAnswer } from "@/lib/company-brief-text";

const question = { company: "Harborline", role: "Director of Product Design", site: null };
const funding = { url: "https://news.example/harborline-c", title: "Harborline raises Series C", text: "Oct 14, 2026. Harborline raised $60 million in a Series C round. It now has about 240 employees." };
const nothing: BriefAnswer = { about: null, stage: null, size: [], layoffs: null, news: [] };
const check = (over: Partial<BriefAnswer>, sources = [funding]) => checkedBrief({ ...nothing, ...over }, sources, question, new Date("2026-12-31T12:00:00Z"));
const claim = (value: string, over: object = {}) => ({ value, source: "1", ...over });

describe("checkedBrief", () => {
  it("returns nothing when the answer holds nothing", () => {
    expect(checkedBrief(nothing, [], question)).toEqual({ about: null, stage: null, size: null, layoffs: null, news: [] });
  });
  it("returns the fact with its link when the source says it", () => {
    expect(check({ stage: claim("Series C, $60M raised") }).stage).toEqual({ value: "Series C, $60M raised", sourceUrl: funding.url, sourceLabel: "news.example/harborline-c" });
  });
  it("returns every fact when each is in its source", () => {
    const found = check({ stage: claim("Series C"), size: [claim("About 240 people")] });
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
    expect(check({ size: [claim("240 people")] }, [{ ...funding, text: "Harborline serves 240 terminals." }]).size).toBeNull();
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
  it.each([["from before the last two years", "2024-11"], ["undated", undefined]])("returns no news item when it is %s", (_why, date) => {
    const page = { url: "https://news.example/n", title: "Harborline news", text: "Nov 2024: opened Boston office." };
    expect(check({ news: [{ headline: "Opened Boston office", source: "1", date }] }, [page]).news).toEqual([]);
  });
  it("returns news from exactly two years ago", () => {
    const page = { url: "https://news.example/n", title: "Harborline news", text: "Dec 2024: opened Boston office." };
    expect(check({ news: [{ headline: "Opened Boston office", source: "1", date: "2024-12" }] }, [page]).news).toHaveLength(1);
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

describe("checkedBrief when the AI copies the sentence it used", () => {
  const sentence = "Harborline, LLC is a software company and a subsidiary of Fernwood Health.";
  const page = { url: "https://wiki.example/h", title: "Harborline", text: `Intro.\n${sentence}\nIt opened in 1979.` };
  const stage = (value: string, quote: string, source = page) => check({ stage: claim(value, { quote }) }, [source]).stage?.value;
  it("returns a fact in other words when the quote carries its names", () => {
    expect(stage("Owned by Fernwood Health", sentence)).toBe("Owned by Fernwood Health");
  });
  it("returns it when only spacing and punctuation differ", () => {
    expect(stage("Owned by Fernwood Health", "Harborline LLC is a software company,  and a subsidiary of Fernwood Health")).toBe("Owned by Fernwood Health");
  });
  it.each([
    ["the quote isn't on the page", "Owned by Fernwood Health", "Harborline is owned by Fernwood Health."],
    ["the quote is too short to mean anything", "Owned by Fernwood Health", "Fernwood Health."],
    ["a name isn't in the quote", "Owned by Quillon", sentence],
    ["the name comes first", "Quillon software subsidiary", sentence],
    ["a number isn't in the quote", "Owned by Fernwood Health since 2011", sentence],
  ])("returns nothing when %s", (_why, value, quote) => {
    expect(stage(value, quote)).toBeUndefined();
  });
  it("returns nothing when the quoted sentence denies it", () => {
    const denial = "Harborline denied it was bought by Fernwood Health.";
    expect(stage("Owned by Fernwood Health", denial, { ...page, text: denial })).toBeUndefined();
  });
  it("returns nothing when the quote on a list page is about another company", () => {
    const text = "Harborline hired a chief.\nQuillon is now a subsidiary of Fernwood Health.";
    expect(stage("Owned by Fernwood Health", "Quillon is now a subsidiary of Fernwood Health.", { ...page, title: "This week", text })).toBeUndefined();
  });
});

describe("checkedBrief with several sizes", () => {
  const at = (url: string, count: string) => ({ url, title: "Harborline", text: `Harborline has ${count} employees.` });
  const sizes = (...sources: ReturnType<typeof at>[]) => {
    const size = sources.map(({ text }, i) => claim(text.slice(15, -1), { source: String(i + 1) }));
    const found = check({ size }, sources);
    return [found.size, found.otherSize].map((fact) => fact && `${fact.value}${fact.estimate ? " (estimate)" : ""}`);
  };
  it("returns a data site's size as an estimate", () => {
    expect(sizes(at("https://rocketreach.co/h", "648"))).toEqual(["648 employees (estimate)", undefined]);
  });
  it("returns only the company's own size when it gives one", () => {
    expect(sizes(at("https://www.zoominfo.com/h", "90"), at("https://harborline.example/about", "648"))).toEqual(["648 employees", undefined]);
  });
  it("returns both, the reported one first, when they are far apart", () => {
    expect(sizes(at("https://www.zoominfo.com/h", "90"), at("https://news.example/h", "1,200"))).toEqual(["1,200 employees", "90 employees (estimate)"]);
  });
  it("returns one when they nearly agree, up to half as many again", () => {
    expect(sizes(at("https://news.example/h", "200"), at("https://rocketreach.co/h", "300"))).toEqual(["200 employees", undefined]);
  });
});

describe("parseBriefAnswer", () => {
  it("returns the field when it has an extra key or lists its source", () => {
    const raw = '{"about":null,"stage":{"value":"Seed","source":["2"],"note":"x"},"size":null,"layoffs":null,"news":[]}';
    expect(parseBriefAnswer(raw)?.stage).toMatchObject({ value: "Seed", source: "2" });
  });
  it.each(["", "no json here", "[]", '{"about": null, "run": "rm"}'])("returns null when the answer is %j", (raw) => {
    expect(parseBriefAnswer(raw)).toBeNull();
  });
  it("returns the fields when the answer has text around it", () => {
    const raw = 'Here:\n{"about":null,"stage":{"value":"Seed","source":2},"size":null,"layoffs":null,"news":[]}';
    expect(parseBriefAnswer(raw)?.stage).toEqual({ value: "Seed", source: "2" });
  });
  it("returns the rest when one field or news item is malformed", () => {
    const raw = '{"about":7,"stage":{"value":""},"size":{"value":"9 people","source":"1"},"layoffs":null,"news":[{"headline":"","source":"1"},{"headline":"Opened","source":"1"}]}';
    expect(parseBriefAnswer(raw)).toEqual({ about: null, stage: null, size: [{ value: "9 people", source: "1" }], layoffs: null, news: [{ headline: "Opened", source: "1" }] });
  });
});
