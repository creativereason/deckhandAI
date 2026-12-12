import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as scrapeAll } from "@/app/api/scrape/route";
import { POST as scrapeOne } from "@/app/api/scrape/generic/route";
import { loadPlaywright, runScrape } from "@/lib/scrape-run";
import { detectScrapeCapability, SCRAPE_UNAVAILABLE_MESSAGES } from "@/lib/scrape-capability";

vi.mock("@/lib/auth", () => ({ getSession: vi.fn(async () => ({ authenticated: true })) }));
vi.mock("@/lib/scrape-run", () => ({ loadPlaywright: vi.fn(), runScrape: vi.fn() }));
vi.mock("@/lib/scrape-capability", async (importActual) => ({
  ...(await importActual<typeof import("@/lib/scrape-capability")>()),
  detectScrapeCapability: vi.fn(),
}));

const serverless = { canScrape: false as const, reason: "serverless" as const, message: SCRAPE_UNAVAILABLE_MESSAGES.serverless };

beforeEach(() => {
  vi.mocked(loadPlaywright).mockReset();
  vi.mocked(runScrape).mockReset();
  vi.mocked(detectScrapeCapability).mockReset();
});

describe("POST /api/scrape when this install can't scrape", () => {
  it("streams the reason and never loads Playwright", async () => {
    vi.mocked(detectScrapeCapability).mockResolvedValue(serverless);

    const text = await (await scrapeAll()).text();

    expect(text).toContain("event: error");
    expect(text).toContain("Vercel can't run one");
    expect(loadPlaywright).not.toHaveBeenCalled();
  });

  it("still reports the install command if Playwright fails to load after the check", async () => {
    vi.mocked(detectScrapeCapability).mockResolvedValue({ canScrape: true });
    vi.mocked(loadPlaywright).mockResolvedValue(null);

    const text = await (await scrapeAll()).text();

    expect(text).toContain("pnpm exec playwright install chromium");
    expect(runScrape).not.toHaveBeenCalled();
  });
});

describe("POST /api/scrape/generic when this install can't scrape", () => {
  const request = () => new NextRequest("http://localhost/api/scrape/generic", {
    method: "POST",
    body: JSON.stringify({ company: "Acme", url: "https://acme.test/careers" }),
    headers: { "Content-Type": "application/json" },
  });

  it("answers 409 with the reason", async () => {
    vi.mocked(detectScrapeCapability).mockResolvedValue(serverless);

    const res = await scrapeOne(request());

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: serverless.message, reason: "serverless" });
    expect(loadPlaywright).not.toHaveBeenCalled();
  });

  it("answers 500 with the install command if Playwright fails to load after the check", async () => {
    vi.mocked(detectScrapeCapability).mockResolvedValue({ canScrape: true });
    vi.mocked(loadPlaywright).mockResolvedValue(null);

    const res = await scrapeOne(request());

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain("pnpm exec playwright install chromium");
  });
});
