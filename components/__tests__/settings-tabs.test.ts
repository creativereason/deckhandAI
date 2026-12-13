import { describe, expect, it } from "vitest";
import { settingsTabs } from "@/components/settings/settings-tabs";
import type { AppCapabilities } from "@/lib/capabilities";

const caps = (canScrape: boolean, webSearch: boolean): AppCapabilities => ({
  scraping: canScrape ? { canScrape: true } : { canScrape: false, reason: "serverless", message: "no browser" },
  braveSearch: false,
  webSearch,
  agentApi: true,
});
const labels = (c: AppCapabilities | null, path?: string) => settingsTabs(c, path).map((t) => t.label);

describe("settingsTabs", () => {
  // Z — Zero: before the capabilities load, neither Scraping nor Search shows
  it("leaves out Scraping and Search until it knows what the install can do", () => {
    expect(labels(null)).toEqual(["Profile", "AI Profile", "AI Model", "Export Style", "Agents"]);
  });

  // O — One: a Vercel install with an Anthropic key searches, so it gets Search and not Scraping
  it("shows Search and hides Scraping when the install can't scrape", () => {
    expect(labels(caps(false, true))).toEqual(["Profile", "Search", "AI Profile", "AI Model", "Export Style", "Agents"]);
  });

  // O — One: a scraping install without web search gets Scraping only
  it("shows Scraping alone when the install scrapes and can't search", () => {
    expect(labels(caps(true, false))).toContain("Scraping");
    expect(labels(caps(true, false))).not.toContain("Search");
  });

  // M — Many: an install that can do both shows both
  it("shows both when the install can scrape and search", () => {
    expect(labels(caps(true, true)).slice(1, 3)).toEqual(["Scraping", "Search"]);
  });

  // B — Boundary: with no scraper and no search, Search still shows so the company list has a home
  it("keeps Search when there is neither a scraper nor web search", () => {
    expect(labels(caps(false, false))).toContain("Search");
  });

  // I — Interface: the page open now keeps its tab, so a saved link doesn't lose its place in the rail
  it("keeps the open page's tab while loading or when it's hidden", () => {
    expect(labels(null, "/settings/scraping")).toContain("Scraping");
    expect(labels(caps(false, true), "/settings/scraping")).toContain("Scraping");
    expect(labels(null, "/settings/search")).toContain("Search");
  });
});
