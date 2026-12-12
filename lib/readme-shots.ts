/**
 * The README's screenshots, as data. `pnpm screenshots:readme` walks this list with
 * Playwright (scripts/readme-screenshots/readme.shots.ts) and writes each file to
 * docs/screenshots/, so the README always shows the app as it is today.
 */

export type ReadmeShot = {
  /** File name in docs/screenshots/. Ends with `--desktop.png` or `--mobile.png`. */
  file: string;
  path: string;
  device: "desktop" | "mobile";
  theme: "light" | "dark";
  /** localStorage entries set before the page loads (board layout, assistant panel, inbox mode). */
  storage: Record<string, string>;
  /** The page's h1, which shows once its data has loaded. */
  heading: string;
  /** Open the setup wizard from Settings and go to its contact step. */
  wizard?: boolean;
};

export const README_SHOT_DIR = "docs/screenshots";
export const LOCAL_SCREENSHOT_PORT = 3791;

const PIPELINE = JSON.stringify({ layout: "pipeline", hiddenStatuses: ["declined"] });
const CLOSED = { "assistant-open": "false" };
const BOARD = { ...CLOSED, "board-filters": PIPELINE };

export const README_SHOTS: ReadmeShot[] = [
  { file: "board-pipeline--desktop.png", path: "/", device: "desktop", theme: "light", storage: BOARD, heading: "Board" },
  { file: "board-pipeline-dark--desktop.png", path: "/", device: "desktop", theme: "dark", storage: BOARD, heading: "Board" },
  { file: "board-pipeline--mobile.png", path: "/", device: "mobile", theme: "light", storage: BOARD, heading: "Board" },
  { file: "today--desktop.png", path: "/?view=today", device: "desktop", theme: "light", storage: { "assistant-open": "true" }, heading: "Today" },
  { file: "inbox-triage--desktop.png", path: "/?view=inbox", device: "desktop", theme: "light", storage: { ...CLOSED, "inbox-mode": "triage" }, heading: "Inbox" },
  {
    file: "job-detail--desktop.png",
    path: "/job?company=Anthropic&role=Head%20of%20Product%20Design&section=prospect",
    device: "desktop",
    theme: "light",
    storage: CLOSED,
    heading: "Anthropic",
  },
  { file: "onboarding-step1-filled--desktop.png", path: "/settings", device: "desktop", theme: "light", storage: CLOSED, heading: "Settings", wizard: true },
];

/** The docs/screenshots/ file names the README shows, each once, in order. */
export function readmeImages(markdown: string): string[] {
  const found = markdown.matchAll(/docs\/screenshots\/([\w.-]+\.png)/g);
  return [...new Set(Array.from(found, (match) => match[1]))];
}

/**
 * Where to take the screenshots. With no SCREENSHOT_URL, Playwright starts a local demo
 * server with the sample data. With one, it shoots that running demo instead.
 */
export function screenshotTarget(env: Record<string, string | undefined>): { baseURL: string; startServer: boolean } {
  const url = env.SCREENSHOT_URL?.trim();
  if (!url) return { baseURL: `http://localhost:${LOCAL_SCREENSHOT_PORT}`, startServer: true };
  if (!/^https?:\/\/[^/\s]+/.test(url)) {
    throw new Error(`SCREENSHOT_URL must start with http:// or https://, got "${url}"`);
  }
  return { baseURL: url.replace(/\/+$/, ""), startServer: false };
}
