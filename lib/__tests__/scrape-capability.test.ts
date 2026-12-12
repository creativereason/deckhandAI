import { describe, expect, it, vi } from "vitest";
import {
  detectScrapeCapability,
  hasChromium,
  knownScrapeCapability,
  SCRAPE_UNAVAILABLE_MESSAGES,
  scrapeOverride,
} from "@/lib/scrape-capability";

const chromiumAt = (path: string) => async () => ({ chromium: { executablePath: () => path } });

describe("scrapeOverride", () => {
  // Z — Zero: unset leaves the decision to detection
  it("returns null when DECKHAND_SCRAPING is unset or blank", () => {
    expect(scrapeOverride({})).toBeNull();
    expect(scrapeOverride({ DECKHAND_SCRAPING: "  " })).toBeNull();
  });

  // O — One
  it("reads on and off, ignoring case and spaces", () => {
    expect(scrapeOverride({ DECKHAND_SCRAPING: "on" })).toBe(true);
    expect(scrapeOverride({ DECKHAND_SCRAPING: " OFF " })).toBe(false);
  });

  // E — Exceptions: anything else is not an override
  it("ignores values other than on and off", () => {
    expect(scrapeOverride({ DECKHAND_SCRAPING: "true" })).toBeNull();
  });
});

describe("knownScrapeCapability", () => {
  // Z — Zero: a plain local env needs the browser probe
  it("returns null when nothing in the environment settles it", () => {
    expect(knownScrapeCapability({})).toBeNull();
  });

  // O — One: Vercel can't run Chromium
  it("reports serverless on Vercel, with a message that says what still works", () => {
    const capability = knownScrapeCapability({ VERCEL: "1" });
    expect(capability).toEqual({ canScrape: false, reason: "serverless", message: SCRAPE_UNAVAILABLE_MESSAGES.serverless });
    expect(SCRAPE_UNAVAILABLE_MESSAGES.serverless).toContain("Settings > Agents");
  });

  // B — Boundary: the override beats the Vercel check both ways
  it("lets DECKHAND_SCRAPING=on win over VERCEL", () => {
    expect(knownScrapeCapability({ VERCEL: "1", DECKHAND_SCRAPING: "on" })).toEqual({ canScrape: true });
  });

  it("reports disabled for DECKHAND_SCRAPING=off, even off Vercel", () => {
    expect(knownScrapeCapability({ DECKHAND_SCRAPING: "off" })).toMatchObject({ canScrape: false, reason: "disabled" });
  });
});

describe("hasChromium", () => {
  // Z — Zero: no playwright package
  it("is false when playwright doesn't load", async () => {
    expect(await hasChromium(async () => null, () => true)).toBe(false);
  });

  // O — One
  it("is true when the Chromium binary exists", async () => {
    const exists = vi.fn(() => true);
    expect(await hasChromium(chromiumAt("/browsers/chromium"), exists)).toBe(true);
    expect(exists).toHaveBeenCalledWith("/browsers/chromium");
  });

  // B — Boundary: the package loads but the browser was never installed
  it("is false when the binary is missing", async () => {
    expect(await hasChromium(chromiumAt("/browsers/chromium"), () => false)).toBe(false);
  });

  // E — Exceptions: a throwing loader or path lookup counts as missing
  it("is false when loading or locating the browser throws", async () => {
    expect(await hasChromium(async () => { throw new Error("boom"); }, () => true)).toBe(false);
    const broken = async () => ({ chromium: { executablePath: (): string => { throw new Error("no registry"); } } });
    expect(await hasChromium(broken, () => true)).toBe(false);
  });
});

describe("detectScrapeCapability", () => {
  // O — One: a local install with the browser can scrape
  it("can scrape when the probe finds Chromium", async () => {
    expect(await detectScrapeCapability({ env: {}, probe: async () => true })).toEqual({ canScrape: true });
  });

  // S — Simple: a local install without the browser gets the install command
  it("reports browser-missing with the install command when the probe fails", async () => {
    const capability = await detectScrapeCapability({ env: {}, probe: async () => false });
    expect(capability).toMatchObject({ canScrape: false, reason: "browser-missing" });
    expect(capability.canScrape === false && capability.message).toContain("pnpm exec playwright install chromium");
  });

  // I — Interface: the environment answer skips the probe
  it("doesn't probe when the environment already settles it", async () => {
    const probe = vi.fn(async () => true);
    expect(await detectScrapeCapability({ env: { VERCEL: "1" }, probe })).toMatchObject({ reason: "serverless" });
    expect(probe).not.toHaveBeenCalled();
  });

  it("reads process.env by default", async () => {
    vi.stubEnv("DECKHAND_SCRAPING", "off");
    expect(await detectScrapeCapability()).toMatchObject({ reason: "disabled" });
    vi.unstubAllEnvs();
  });
});
