import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, PUT } from "@/app/api/job-search/daily/route";
import type { AppConfig } from "@/lib/config";
import { readSavedConfig, writeConfig } from "@/lib/config-repository";
import { DailySearchNotSetUpError, memoryDailySearchStore, dailySearchStore, type DailySearchStore } from "@/lib/daily-search-store";

vi.mock("@/lib/config-repository", () => ({ readSavedConfig: vi.fn(), writeConfig: vi.fn() }));
vi.mock("@/lib/daily-search-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/daily-search-store")>()),
  dailySearchStore: vi.fn(),
}));
vi.mock("@/lib/job-search", () => ({
  jobSearchPlan: vi.fn(async () => ({ source: "anthropic", provider: "anthropic", passes: [{ query: "q" }] })),
}));
vi.mock("@/lib/usage-store", () => ({ usageStore: () => ({ history: async () => ({ available: false, reason: "github" }) }) }));

let store: DailySearchStore;
const saved = (config: AppConfig | null) => vi.mocked(readSavedConfig).mockResolvedValue(config);
const put = (body: unknown) =>
  PUT(new NextRequest("http://localhost/api/job-search/daily", { method: "PUT", body: typeof body === "string" ? body : JSON.stringify(body) }));

function breakStore(error: Error) {
  store.latest = () => Promise.reject(error);
}

beforeEach(() => {
  store = memoryDailySearchStore();
  vi.mocked(dailySearchStore).mockReturnValue(store);
  vi.mocked(writeConfig).mockReset();
  saved({});
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("DEMO_MODE", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => vi.unstubAllEnvs());

describe("GET /api/job-search/daily", () => {
  // Z — Zero
  it("returns off with no last run when nothing was ever chosen", async () => {
    expect(await (await GET()).json()).toEqual({ offered: true, enabled: false, last: null, monthlyUsd: null });
  });

  it("returns not offered when the app isn't on Vercel", async () => {
    vi.stubEnv("VERCEL", "");
    expect(await (await GET()).json()).toEqual({ offered: false, enabled: false, last: null, monthlyUsd: null });
  });

  // O — One
  it("returns the last run when one has happened", async () => {
    await store.claim("2030-03-04", 0, new Date("2030-03-04T12:00:00Z"));
    saved({ daily_search: true });
    const body = await (await GET()).json();
    expect(body).toMatchObject({ enabled: true, last: { day: "2030-03-04" } });
  });

  // M — Many: each thing that stops it says why
  it.each<[string, AppConfig, RegExp]>([
    ["bots", { ai_features: { "find-jobs": "bots" } }, /set to your bots/],
    ["off", { ai_features: { "find-jobs": "off" } }, /turned off/],
  ])("returns why when Find jobs is set to %s", async (_, config, reason) => {
    saved(config);
    expect((await (await GET()).json()).reason).toMatch(reason);
  });

  it("returns why when this is the demo", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    expect((await (await GET()).json()).reason).toMatch(/demo/);
  });

  // E — Exceptions
  it("returns why when the table is missing", async () => {
    breakStore(new DailySearchNotSetUpError());
    const res = await GET();
    expect(res.status).toBe(200);
    expect((await res.json()).reason).toMatch(/isn't set up yet/);
  });

  it("returns 503 when the settings can't be read", async () => {
    saved(null);
    expect((await GET()).status).toBe(503);
  });

  it("returns 500 without the details when the store fails", async () => {
    breakStore(new Error("connection string leaked"));
    const res = await GET();
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("leaked");
  });
});

describe("PUT /api/job-search/daily", () => {
  // Z — Zero
  it("returns 400 when the body is empty or not exactly { enabled }", async () => {
    for (const body of ["", {}, { enabled: "yes" }, { enabled: true, extra: 1 }]) {
      expect((await put(body)).status).toBe(400);
    }
    expect(writeConfig).not.toHaveBeenCalled();
  });

  // O — One
  it("saves the choice beside the other settings when turned on", async () => {
    saved({ preferences: { titles: ["VP Design"] } });
    const res = await put({ enabled: true });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ enabled: true });
    expect(writeConfig).toHaveBeenCalledWith({ preferences: { titles: ["VP Design"] }, daily_search: true });
  });

  // B — Boundary: turning it off never needs the table or Vercel
  it("saves off when the table is missing and the app isn't on Vercel", async () => {
    vi.stubEnv("VERCEL", "");
    breakStore(new DailySearchNotSetUpError());
    saved({ daily_search: true });
    expect((await put({ enabled: false })).status).toBe(200);
    expect(writeConfig).toHaveBeenCalledWith({ daily_search: false });
  });

  // E — Exceptions
  it("returns 503 without saving when the settings can't be read", async () => {
    saved(null);
    expect((await put({ enabled: true })).status).toBe(503);
    expect(writeConfig).not.toHaveBeenCalled();
  });

  it.each<[string, () => void]>([
    ["the app isn't on Vercel", () => vi.stubEnv("VERCEL", "")],
    ["this is the demo", () => vi.stubEnv("DEMO_MODE", "true")],
    ["the table is missing", () => breakStore(new DailySearchNotSetUpError())],
    ["Find jobs is set to bots", () => saved({ ai_features: { "find-jobs": "bots" } })],
  ])("returns 409 without saving when turned on and %s", async (_, arrange) => {
    arrange();
    expect((await put({ enabled: true })).status).toBe(409);
    expect(writeConfig).not.toHaveBeenCalled();
  });

  it("returns 500 when the settings can't be saved", async () => {
    vi.mocked(writeConfig).mockRejectedValue(new Error("nope"));
    expect((await put({ enabled: true })).status).toBe(500);
  });
});
