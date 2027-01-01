/**
 * The screenshots in the README and the setup guide, as data. `pnpm screenshots:readme` walks this list with
 * Playwright (scripts/readme-screenshots/readme.shots.ts) and writes each file to
 * docs/screenshots/, so both always show the app as it is today.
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
  /** Show the setup window at this step (1 to 8), as someone with a new Deckhand sees it. Pictures only the window. */
  setupStep?: number;
  /** Answer the searching requests as if an Anthropic key is saved, since a demo has none. */
  canSearch?: boolean;
  /** Show a finished company brief and saved contacts for the made-up company. */
  researched?: boolean;
  /** Show two made-up bots at work. */
  botsConnected?: boolean;
  /** A shorter window than usual, in pixels, for a page with little on it. */
  height?: number;
};

export const README_SHOT_DIR = "docs/screenshots";
export const LOCAL_SCREENSHOT_PORT = 3791;

const PIPELINE = JSON.stringify({ layout: "pipeline", hiddenStatuses: ["declined"] });
const CLOSED = { "assistant-open": "false" };
const BOARD = { ...CLOSED, "board-filters": PIPELINE };

const SETUP = { path: "/", device: "desktop", theme: "light", storage: CLOSED, heading: "Board" } as const;

const CEDAR_VALE = "/job?company=Cedar%20%26%20Vale&role=Head%20of%20Product%20Design&section=prospect";

/** The day the pictures are taken on, so the sample dates read the same every time. */
export const SHOT_DATE = "2027-01-12T10:00:00";

export const README_SHOTS: ReadmeShot[] = [
  { file: "board-pipeline--desktop.png", path: "/", device: "desktop", theme: "light", storage: BOARD, heading: "Board" },
  { file: "board-pipeline-dark--desktop.png", path: "/", device: "desktop", theme: "dark", storage: BOARD, heading: "Board" },
  { file: "board-pipeline--mobile.png", path: "/", device: "mobile", theme: "light", storage: BOARD, heading: "Board" },
  { file: "today--desktop.png", path: "/?view=today", device: "desktop", theme: "light", storage: { "assistant-open": "true" }, heading: "Today" },
  { file: "inbox-triage--desktop.png", path: "/?view=inbox", device: "desktop", theme: "light", storage: { ...CLOSED, "inbox-mode": "triage" }, heading: "Inbox" },
  {
    file: "job-detail--desktop.png",
    path: CEDAR_VALE,
    device: "desktop",
    theme: "light",
    storage: CLOSED,
    heading: "Cedar & Vale",
  },
  { ...SETUP, file: "setup-sign-in--desktop.png", path: "/login", heading: "DeckhandAI", height: 600 },
  { ...SETUP, file: "setup-ai-key--desktop.png", setupStep: 1 },
  { ...SETUP, file: "setup-resume--desktop.png", setupStep: 2 },
  { ...SETUP, file: "setup-contact--desktop.png", setupStep: 3 },
  { ...SETUP, file: "setup-location--desktop.png", setupStep: 4 },
  { ...SETUP, file: "setup-target-jobs--desktop.png", setupStep: 5 },
  { ...SETUP, file: "setup-check--desktop.png", setupStep: 8 },
  { ...SETUP, file: "find-jobs--desktop.png", path: "/?view=inbox&tab=find", heading: "Inbox", canSearch: true },
  {
    ...SETUP,
    file: "resume-and-letter--desktop.png",
    path: `${CEDAR_VALE}&tab=documents`,
    heading: "Cedar & Vale",
  },
  { ...SETUP, file: "company-brief--desktop.png", path: `${CEDAR_VALE}&tab=company`, heading: "Cedar & Vale", researched: true },
  { ...SETUP, file: "people--desktop.png", path: `${CEDAR_VALE}&tab=people`, heading: "Cedar & Vale", researched: true },
  { ...SETUP, file: "bots--desktop.png", path: "/ai/bots", heading: "AI & bots", botsConnected: true },
];

/** The docs/screenshots/ file names a README or docs page shows, each once, in order. */
export function readmeImages(markdown: string): string[] {
  const found = markdown.matchAll(/(?:docs\/|\.\.\/|\()screenshots\/([\w.-]+\.png)/g);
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
