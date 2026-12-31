import { expect, test } from "@playwright/test";

const PLACE = "Austin, TX";
const person = (name: string, title: string, over: object) => ({
  name, title, link: `https://www.linkedin.com/in/${name.toLowerCase().replace(" ", "-")}`, reason: "Works in recruiting or talent there", hiringManager: false,
  location: "", near: false, sourceUrl: "https://www.linkedin.com/in/x", sourceLabel: "LinkedIn, in search results", ...over,
});
const people = [
  person("Priya Raman", "Senior Recruiter", { location: "Greater Austin Area", near: true }),
  person("Tomas Reyes", "", { location: "Austin", near: true, reason: "Came up in a search for recruiters, but this result doesn't show their job title" }),
  person("Elise Okafor", "Recruiter", { location: "Denver" }),
  person("Dana Whitlock", "Chief People Officer", {}),
];

// The search costs money, so its answers are given here.
test("finds people near the place in Settings, then everyone else", async ({ page }) => {
  let asked: unknown;
  await page.route("**/api/contacts/find", async (route) => {
    if (route.request().method() === "POST") asked = route.request().postDataJSON();
    await route.fulfill({ json: asked ? { people, costUsd: 0.02 } : { available: true, estimateUsd: 0.02, home: PLACE } });
  });
  const board = await (await page.request.get("/api/jobs")).json();
  await page.goto(`/job?id=${board.prospect[0].id}&section=prospect&tab=people`);
  await expect(page.getByLabel("Look near")).toHaveValue(PLACE);
  const anywhere = page.getByRole("switch", { name: "Search anywhere" });
  await page.getByText("Search anywhere", { exact: true }).click();
  await expect(anywhere).toBeChecked();
  await expect(page.getByLabel("Look near")).toBeDisabled();
  await anywhere.click();
  await expect(anywhere).not.toBeChecked();
  await page.getByRole("button", { name: "Find people" }).click();
  const nearby = page.getByRole("region", { name: `Found near ${PLACE}` });
  await expect(nearby.getByText("Priya Raman", { exact: true })).toBeVisible();
  await expect(nearby.getByText("Elise Okafor", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Elsewhere, or location not given" }).getByText(/^Location not given/)).toBeVisible();
  expect(asked).toMatchObject({ near: PLACE });
});

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: "ignoreErrors" }); });
