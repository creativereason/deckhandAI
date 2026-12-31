import { describe, expect, it } from "vitest";
import { settingsTabs } from "@/components/settings/settings-tabs";
import type { AppCapabilities } from "@/lib/capabilities";

const caps = (canScrape: boolean, webSearch: boolean): AppCapabilities => ({
  scraping: canScrape ? { canScrape: true } : { canScrape: false, reason: "serverless", message: "no browser" },
  braveSearch: false,
  webSearch,
  agentApi: true,
  deletedJobs: true,
  aiModel: "claude-sonnet-5-6",
  aiModelFromEnv: false,
});
const labels = (c: AppCapabilities | null, path?: string) => settingsTabs(c, path).map((t) => t.label);

describe("settingsTabs", () => {
  // Z — Zero: before the capabilities load, Scraping does not show
  it("leaves out Scraping until it knows what the install can do", () => {
    expect(labels(null)).toEqual(["Profile", "Experience", "Export Style"]);
  });

  // O — One: an install that can scrape gets the Scraping tab
  it("adds Scraping when the install can scrape", () => {
    expect(labels(caps(true, false))).toEqual(["Profile", "Scraping", "Experience", "Export Style"]);
  });

  // B — Boundary: AI, bots and search moved to the AI & bots page
  it("has no AI, bot or search tabs", () => {
    expect(labels(caps(false, true))).toEqual(["Profile", "Experience", "Export Style"]);
  });

  // I — Interface: the page open now keeps its tab, so a saved link doesn't lose its place in the rail
  it("keeps the Scraping tab while its page is open", () => {
    expect(labels(null, "/settings/scraping")).toContain("Scraping");
    expect(labels(caps(false, true), "/settings/scraping")).toContain("Scraping");
  });
});
