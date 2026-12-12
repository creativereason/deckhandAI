import { existsSync } from "node:fs";
import { loadPlaywright } from "@/lib/scrape-run";

export type ScrapeUnavailableReason = "serverless" | "browser-missing" | "disabled";

export type ScrapeCapability =
  | { canScrape: true }
  | { canScrape: false; reason: ScrapeUnavailableReason; message: string };

type Env = Record<string, string | undefined>;
type ChromiumHost = { chromium: { executablePath(): string } };

export const SCRAPE_UNAVAILABLE_MESSAGES: Record<ScrapeUnavailableReason, string> = {
  serverless:
    "Scraping needs a browser, and Vercel can't run one. You can still add a job by pasting its link into the assistant, or let a bot add jobs from Settings > Agents.",
  "browser-missing": "Scraping needs Playwright's browser. Run: pnpm exec playwright install chromium",
  disabled: "Scraping is turned off for this install with DECKHAND_SCRAPING=off.",
};

export function scrapeUnavailable(reason: ScrapeUnavailableReason): ScrapeCapability {
  return { canScrape: false, reason, message: SCRAPE_UNAVAILABLE_MESSAGES[reason] };
}

/** DECKHAND_SCRAPING=on|off wins over detection, for hosts the checks below get wrong. */
export function scrapeOverride(env: Env): boolean | null {
  const value = env.DECKHAND_SCRAPING?.trim().toLowerCase();
  if (value === "on") return true;
  if (value === "off") return false;
  return null;
}

/** What the environment alone settles, or null when only a browser probe can tell. */
export function knownScrapeCapability(env: Env): ScrapeCapability | null {
  const override = scrapeOverride(env);
  if (override === true) return { canScrape: true };
  if (override === false) return scrapeUnavailable("disabled");
  // Vercel sets VERCEL=1 on every build and function, and its functions can't launch Chromium.
  if (env.VERCEL) return scrapeUnavailable("serverless");
  return null;
}

/** True when the playwright package loads and its Chromium binary is on disk. Launches nothing. */
export async function hasChromium(
  load: () => Promise<ChromiumHost | null> = loadPlaywright,
  exists: (path: string) => boolean = existsSync,
): Promise<boolean> {
  try {
    const playwright = await load();
    return playwright ? exists(playwright.chromium.executablePath()) : false;
  } catch {
    return false;
  }
}

export async function detectScrapeCapability({
  env = process.env,
  probe = hasChromium,
}: { env?: Env; probe?: () => Promise<boolean> } = {}): Promise<ScrapeCapability> {
  const known = knownScrapeCapability(env);
  if (known) return known;
  return (await probe()) ? { canScrape: true } : scrapeUnavailable("browser-missing");
}
