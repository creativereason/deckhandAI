import { expect, test, type Page } from "@playwright/test";

const BOARD_LIST = { layout: "list", hiddenStatuses: ["declined"] };
const BOARD_PIPELINE = { layout: "pipeline", hiddenStatuses: ["declined"] };

async function useStorage(page: Page, items: Record<string, string>) {
  await page.addInitScript((entries) => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, { "assistant-open": "false", ...items });
}

// A page can still be asking for the board when its test ends, and answering it then would fail the test.
test.afterEach(async ({ page }) => page.unrouteAll({ behavior: "ignoreErrors" }));

test.describe("login", () => {
  test("shows an error when the password is wrong", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Incorrect password")).toBeVisible();
  });

  test("opens the password help dialog", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Forgot password?" }).click();
    await expect(page.getByRole("dialog")).toContainText("APP_PASSWORD");
  });
});

test.describe("navigation", () => {
  test("moves between Board, Inbox and Today", async ({ page }) => {
    await useStorage(page, {});
    await page.goto("/");
    await page.getByRole("link", { name: /Inbox/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
    await page.getByRole("link", { name: /^Today$/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
    await page.getByRole("link", { name: /^Board$/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Board" })).toBeVisible();
  });

  test("every settings and tool page renders exactly one h1", async ({ page }) => {
    await useStorage(page, {});
    for (const path of ["/settings", "/settings/scraping", "/settings/scrape-targets", "/settings/profile-ai", "/settings/export", "/ai", "/ai/bots", "/ai/who-does-what", "/ai/setup", "/scrape-sources", "/styleguide", "/login"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }), path).toHaveCount(1);
    }
  });
});

test.describe("board", () => {
  test("pipeline layout shows a column for each stage", async ({ page }) => {
    await useStorage(page, { "board-filters": JSON.stringify(BOARD_PIPELINE) });
    await page.goto("/");
    for (const column of ["Prospects", "Applied", "Screening", "Interview", "Offer"]) {
      await expect(page.getByRole("region", { name: column })).toBeVisible();
    }
  });

  test("switching from list to pipeline layout shows the columns", async ({ page }) => {
    await useStorage(page, { "board-filters": JSON.stringify(BOARD_LIST) });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Applied" })).toBeVisible();
    await page.getByRole("radio", { name: "Pipeline" }).click();
    await expect(page.getByRole("region", { name: "Prospects" })).toBeVisible();
  });

  test("people layout lists companies, and someone can be added without leaving it", async ({ page }) => {
    await useStorage(page, { "board-filters": JSON.stringify(BOARD_LIST) });
    await page.goto("/");
    await page.getByRole("radio", { name: "People" }).click();
    const list = page.getByRole("region", { name: "People by company" });
    await list.getByRole("button", { name: "Add someone at Stripe" }).click();
    await page.getByLabel("Name").fill("Priya Raman");
    await page.getByRole("button", { name: "Add to contacts" }).click();
    await page.getByRole("button", { name: "Close Stripe" }).click();
    await expect(list.getByRole("button", { name: "See contacts at Stripe" })).toBeFocused();
    await expect(list.getByText("1 not messaged")).toBeVisible();
  });

  test("search narrows the board to matching companies", async ({ page }) => {
    await useStorage(page, { "board-filters": JSON.stringify(BOARD_LIST) });
    await page.goto("/");
    await page.getByLabel("Search jobs").fill("Stripe");
    await expect(page.getByText("Stripe").first()).toBeVisible();
    await expect(page.getByText("Anthropic")).toHaveCount(0);
  });
});

test.describe("moving a card to Passed", () => {
  test.beforeEach(async ({ page }) => {
    await useStorage(page, { "board-filters": JSON.stringify(BOARD_PIPELINE) });
  });

  test("shows a toast naming the company when the move succeeds", async ({ page }) => {
    // Demo mode refuses writes, so the move request is answered here.
    await page.route("**/api/jobs", (route) =>
      route.request().method() === "DELETE" ? route.fulfill({ json: {} }) : route.continue(),
    );
    await page.goto("/");
    await page.getByLabel("Move Anthropic to").selectOption("passed");
    await expect(page.getByText("Passed on Anthropic")).toBeVisible();
  });

  test("shows the failure and no success toast when the move fails", async ({ page }) => {
    await page.route("**/api/jobs", (route) =>
      route.request().method() === "DELETE" ? route.fulfill({ status: 500, json: { error: "boom" } }) : route.continue(),
    );
    await page.goto("/");
    await page.getByLabel("Move Anthropic to").selectOption("passed");
    await expect(page.getByText("Move failed: boom")).toBeVisible();
    await expect(page.getByText("Passed on Anthropic")).toHaveCount(0);
  });
});

test.describe("a board change the server refuses", () => {
  // A stale tab names a section the job has left, so the server answers 404.
  const refuse = (page: Page, method: "DELETE" | "PATCH") =>
    page.route("**/api/jobs", (route) =>
      route.request().method() === method ? route.fulfill({ status: 404, json: { error: "Job not found" } }) : route.continue(),
    );

  test("a move from the list shows the failure and no success toast", async ({ page }) => {
    await useStorage(page, { "board-filters": JSON.stringify(BOARD_LIST) });
    await refuse(page, "DELETE");
    await page.goto("/");
    await page.getByRole("button", { name: "More actions for Anthropic" }).first().click();
    await page.getByRole("menuitem", { name: "Passed" }).click();
    await expect(page.getByText("Move failed: Job not found")).toBeVisible();
    await expect(page.getByText(/Moved to/)).toHaveCount(0);
  });

  test("a move from the job page shows the failure and stays on the job", async ({ page }) => {
    await useStorage(page, {});
    await refuse(page, "DELETE");
    await page.goto("/job?section=applied&company=Stripe&role=Creative%20Director%2C%20Brand%20Experiences");
    await page.getByRole("button", { name: "Move to" }).click();
    await page.getByRole("menuitem", { name: "Passed" }).click();
    await expect(page.getByText("Move failed: Job not found")).toBeVisible();
    await expect(page).toHaveURL(/\/job\?/);
  });

  test("marking a job reviewed shows the failure", async ({ page }) => {
    await useStorage(page, { "board-filters": JSON.stringify(BOARD_LIST) });
    await page.route("**/api/jobs", async (route) => {
      if (route.request().method() === "PATCH") return route.fulfill({ status: 404, json: { error: "Job not found" } });
      const board = await (await route.fetch()).json();
      board.prospect[0] = { ...board.prospect[0], company: "Newco", isNew: true };
      return route.fulfill({ json: board });
    });
    await page.goto("/");
    await page.getByRole("button", { name: "More actions for Newco" }).first().click();
    await page.getByRole("menuitem", { name: "Mark reviewed" }).click();
    await expect(page.getByText("Could not mark reviewed: Job not found")).toBeVisible();
    // The page reloads the board after the failure; drop that in-flight request cleanly.
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
});

test.describe("triage", () => {
  test("skipping with S keeps the reviewed count and shows the triage actions", async ({ page }) => {
    await useStorage(page, {});
    await page.goto("/?view=inbox");
    await expect(page.getByText(/Reviewed 0 of/)).toBeVisible();
    await page.keyboard.press("s");
    await expect(page.getByText(/Reviewed 0 of/)).toBeVisible();
    for (const name of [/^Pass/, /^Skip/]) {
      await expect(page.getByRole("button", { name }).first()).toBeVisible();
    }
  });
});

test.describe("job detail", () => {
  test("opens the edit form and cancels it", async ({ page }) => {
    await useStorage(page, {});
    await page.goto("/job?section=applied&company=Stripe&role=Creative%20Director%2C%20Brand%20Experiences");
    await expect(page.getByRole("heading", { level: 1, name: "Stripe" })).toBeVisible();
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Company" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel edit" }).click();
    await expect(page.getByRole("textbox", { name: "Company" })).toHaveCount(0);
  });
});

test.describe("job notes", () => {
  test("turn URLs in notes into links that open in a new tab", async ({ page }) => {
    await useStorage(page, {});
    const notes = "Other copies:\n- Glassdoor: https://www.glassdoor.com/job-listing/x_KO0,30_KE31,43.htm?jl=1";
    await page.route("**/api/jobs", async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      const board = await (await route.fetch()).json();
      const stripe = board.applied.find((j: { company: string }) => j.company === "Stripe");
      stripe.notes = notes;
      return route.fulfill({ json: board });
    });
    await page.goto("/job?section=applied&company=Stripe&role=Creative%20Director%2C%20Brand%20Experiences");
    const link = page.getByRole("link", { name: /glassdoor\.com\/job-listing/ });
    await expect(link).toHaveAttribute("href", "https://www.glassdoor.com/job-listing/x_KO0,30_KE31,43.htm?jl=1");
    await expect(link).toHaveAttribute("target", "_blank");
  });
});

test.describe("assistant", () => {
  test("opens and hides the Deckhand panel", async ({ page }) => {
    await useStorage(page, { "assistant-open": "true" });
    await page.goto("/");
    const panel = page.getByRole("complementary", { name: "Deckhand assistant" });
    await expect(panel).toBeVisible();
    await expect(page.getByPlaceholder("Message…")).toBeVisible();
    await page.getByRole("button", { name: "Hide Deckhand" }).click();
    await expect(panel).toBeHidden();
  });
});

test.describe("settings", () => {
  test("pressing Enter in Target titles starts a new title on a new line", async ({ page }) => {
    await useStorage(page, {});
    await page.goto("/settings");
    const titles = page.getByLabel("Target titles");
    await titles.fill("Head of Design");
    await titles.press("Enter");
    await titles.pressSequentially("VP Design");
    await expect(titles).toHaveValue("Head of Design\nVP Design");
  });
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("shows the bottom navigation and no horizontal overflow", async ({ page }) => {
    await useStorage(page, {});
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
    for (const path of ["/", "/?view=today", "/?view=inbox", "/settings"]) {
      await page.goto(path);
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(width, path).toBeLessThanOrEqual(390);
    }
  });
});
