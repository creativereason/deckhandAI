import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { README_SHOT_DIR, README_SHOTS, type ReadmeShot } from "../../lib/readme-shots";

// Run with `pnpm screenshots:readme`. Each shot in lib/readme-shots.ts becomes one test
// that loads its page and writes the picture over the file in docs/screenshots/.

const DEVICES = {
  desktop: { viewport: { width: 1280, height: 800 }, isMobile: false },
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true },
} as const;

// The Next.js dev indicator and error overlay don't belong in a README picture.
const HIDE_DEV_UI = "nextjs-portal, #__next-build-watcher { display: none !important; }";

async function openWizard(page: Page) {
  await page.getByRole("button", { name: "Run setup again" }).click();
  await expect(page.getByRole("dialog")).toContainText("Welcome to deckhandAI");
  for (let step = 0; step < 2; step++) {
    await page.getByRole("dialog").getByRole("button", { name: /^(Continue|Skip for now)$/ }).click();
  }
  await expect(page.getByRole("dialog")).toContainText("Contact details");
}

async function settle(page: Page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.addStyleTag({ content: HIDE_DEV_UI });
  await page.waitForTimeout(600);
}

async function capture(page: Page, shot: ReadmeShot) {
  await page.goto(shot.path);
  await expect(page.getByRole("heading", { level: 1, name: shot.heading })).toBeVisible({ timeout: 90_000 });
  if (shot.wizard) await openWizard(page);
  await settle(page);
  await page.screenshot({ path: resolve(process.cwd(), README_SHOT_DIR, shot.file) });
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
