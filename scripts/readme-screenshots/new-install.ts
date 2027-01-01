import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, type Page, type Route } from "@playwright/test";
import type { AppConfig } from "../../lib/config";
import type { Profile } from "../../lib/profile";

// Stands in for a Deckhand someone just deployed: nothing saved yet, then an AI key and a resume
// that fill in the setup window. Nothing is sent to an AI provider and nothing is saved.

const sample = <T>(name: string): T => JSON.parse(readFileSync(resolve(process.cwd(), `data/${name}.sample.json`), "utf-8")) as T;
const json = (body: unknown) => (route: Route) => route.fulfill({ json: body });

const config = sample<AppConfig>("config");
const profile = sample<Profile>("profile");
const titles = ["Director of Product Design", "Head of Design", "Design Director"];

const resume = {
  candidate: { ...config.candidate, website: "alexchendesign.example", linkedin: "" },
  location: { city: "Austin", state: "TX" },
  titles,
  profile: { ...profile, portfolio_url: "", portfolio_password: undefined },
};

const SAVED_KEY = { configured: true, source: "stored", storable: true };
const NO_KEY = { configured: false, source: null, storable: true };

/** Called before the page loads, so the app's first request already sees a new install. */
export async function pretendNewInstall(page: Page) {
  await page.route("**/api/jobs", json({ applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [] }));
  await page.route("**/api/config", json({}));
  await page.route("**/api/profile", json({}));
  await page.route("**/api/profile/import", json(resume));
  // The first answer is "no key". Checking one saves it, as it would for a real person.
  let key: object = NO_KEY;
  await page.route("**/api/ai-key", (route) => {
    if (route.request().method() === "POST") key = SAVED_KEY;
    return route.fulfill({ json: route.request().method() === "POST" ? { ok: true } : key });
  });
}

export async function pretendItCanSearch(page: Page) {
  await page.route("**/api/job-search", json({
    source: "anthropic", provider: "anthropic", needsKey: false, searchesPerQuery: 3, titles,
    passes: [
      { query: 'site:jobs.ashbyhq.com "Director of Product Design" OR "Head of Design" remote', scrapeGroup: "remote" },
      { query: 'site:job-boards.greenhouse.io "Director of Product Design" OR "Head of Design" remote', scrapeGroup: "remote" },
      { query: '"Design Director" "Austin, TX" hybrid', scrapeGroup: "local" },
    ],
  }));
}

/** Walks the setup window to one step the way a person would, and returns the window. */
export async function goToSetupStep(page: Page, step: number) {
  const dialog = page.getByRole("dialog");
  const press = (name: string | RegExp) => dialog.getByRole("button", { name }).click();
  await expect(dialog).toContainText("Step 1 of 8", { timeout: 60_000 });
  await dialog.getByLabel(/key/i).last().fill("paste-your-key-here");
  if (step === 1) return dialog;
  await press("Check and save key");
  await expect(dialog).toContainText("A key is saved and working.");
  await press("Continue");
  await dialog.getByLabel("Or paste the text").fill("Alex Chen\nDirector of Product Design");
  await press("Read my resume");
  await expect(dialog).toContainText("filled in on the next steps");
  for (let at = 2; at < step; at++) {
    await press("Continue");
    await expect(dialog).toContainText(`Step ${at + 1} of 8`);
    if (at + 1 === 5) await dialog.getByLabel("Min salary, FTE ($/yr)").fill("175000");
  }
  return dialog;
}
