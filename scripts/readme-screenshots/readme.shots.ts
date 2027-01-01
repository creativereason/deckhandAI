import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { README_SHOT_DIR, README_SHOTS, SHOT_DATE, type ReadmeShot } from "../../lib/readme-shots";
import { goToSetupStep, pretendItCanSearch, pretendNewInstall } from "./new-install";
import { pretendBotsConnected } from "./sample-bots";
import { pretendResearched } from "./sample-research";

// Run with `pnpm screenshots:readme`. Each shot in lib/readme-shots.ts becomes one test
// that loads its page and writes the picture over the file in docs/screenshots/.

const DEVICES = {
  desktop: { viewport: { width: 1280, height: 800 }, isMobile: false },
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true },
} as const;

// The Next.js dev indicator and error overlay don't belong in a README picture.
const HIDE_DEV_UI = "nextjs-portal, #__next-build-watcher { display: none !important; }";

async function settle(page: Page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.addStyleTag({ content: HIDE_DEV_UI });
  await page.waitForTimeout(600);
}

const MARGIN = 24;

/** The part of the page to picture: the setup window with a little of the page around it, or the whole window. */
async function areaOf(page: Page, shot: ReadmeShot) {
  if (!shot.setupStep) return undefined;
  const box = await page.getByRole("dialog").boundingBox();
  if (!box) throw new Error(`${shot.file}: the setup window isn't open`);
  return { x: box.x - MARGIN, y: box.y - MARGIN, width: box.width + 2 * MARGIN, height: box.height + 2 * MARGIN };
}

async function open(page: Page, shot: ReadmeShot) {
  if (shot.setupStep) {
    await page.setViewportSize({ width: 1000, height: 1000 });
    await pretendNewInstall(page);
  }
  if (shot.height) await page.setViewportSize({ width: DEVICES[shot.device].viewport.width, height: shot.height });
  if (shot.researched) await pretendResearched(page);
  if (shot.botsConnected) await pretendBotsConnected(page);
  if (shot.canSearch) await pretendItCanSearch(page);
  await page.goto(shot.path);
  if (shot.setupStep) return void (await goToSetupStep(page, shot.setupStep));
  await expect(page.getByRole("heading", { level: 1, name: shot.heading })).toBeVisible({ timeout: 90_000 });
}

async function capture(page: Page, shot: ReadmeShot) {
  await page.clock.setFixedTime(new Date(SHOT_DATE));
  await open(page, shot);
  await settle(page);
  await page.screenshot({ path: resolve(process.cwd(), README_SHOT_DIR, shot.file), clip: await areaOf(page, shot) });
}

for (const shot of README_SHOTS) {
  test(shot.file, async ({ browser }) => {
    const context = await browser.newContext({ ...DEVICES[shot.device], deviceScaleFactor: 2, colorScheme: shot.theme });
    await context.addInitScript((items) => {
      for (const [key, value] of Object.entries(items)) localStorage.setItem(key, value);
    }, { ...shot.storage, theme: shot.theme });
    try {
      await capture(await context.newPage(), shot);
    } finally {
      await context.close();
    }
  });
}
