import { expect, test } from "@playwright/test";

const fact = (value: string) => ({ value, sourceUrl: "https://news.example/harborline", sourceLabel: "news.example/harborline", date: "2026-10" });
const brief = {
  site: "harborline.example", researchedAt: "2026-12-28T12:00:00.000Z",
  brief: {
    about: { text: "Harborline makes scheduling software for ports.", sources: [{ url: "https://harborline.example/about", label: "harborline.example/about" }] },
    stage: fact("Series C"), size: fact("About 240 people"), layoffs: null, news: [fact("Opened a Rotterdam office")],
    openRoles: { count: 14, inArea: 3, area: "design", sourceUrl: "https://boards.greenhouse.io/harborline", sourceLabel: "Greenhouse" },
    careersUrl: null,
  },
};

// Research costs money, so its answers are given here.
test("researches a company from its own tab, then lets the person pick another", async ({ page }) => {
  const asked: unknown[] = [];
  let loads = 0;
  await page.route(/\/api\/company-brief(\?|$)/, async (route) => {
    if (route.request().method() === "POST") {
      asked.push(route.request().postDataJSON());
      return route.fulfill({ json: { brief, costUsd: 0.04, saved: true } });
    }
    loads += 1;
    return route.fulfill({ json: { brief: null, status: { available: true, estimateUsd: 0.04 } } });
  });
  const board = await (await page.request.get("/api/jobs")).json();
  await page.goto(`/job?id=${board.prospect[0].id}&section=prospect`);
  await expect(page.getByRole("tab", { name: "Company" })).toBeVisible();
  expect(loads).toBe(0);
  await page.getByRole("tab", { name: "Company" }).click();
  await expect(page).toHaveURL(/tab=company/);
  await page.getByRole("button", { name: "Research this company" }).click();
  await expect(page.getByText("About 240 people")).toBeVisible();
  await expect(page.getByText("This research cost about $0.04")).toBeVisible();
  await page.getByRole("button", { name: "Choose another company" }).click();
  await page.getByLabel("Company website").fill("fernwood.example");
  await page.getByRole("button", { name: "Research again" }).click();
  await expect(page.getByLabel("Company website")).toHaveCount(0);
  expect(asked[1]).toMatchObject({ site: "fernwood.example" });
});

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: "ignoreErrors" }); });
