import { afterEach, describe, expect, it, vi } from "vitest";
import { appCapabilities } from "@/lib/capabilities";
import { dataBackend } from "@/lib/data-backend";

vi.mock("@/lib/data-backend", () => ({ dataBackend: vi.fn(() => "github") }));

const canScrape = async () => ({ canScrape: true as const });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(dataBackend).mockReset().mockReturnValue("github");
});

describe("appCapabilities", () => {
  // Z — Zero: no Brave key and the GitHub backend
  it("reports no Brave search and no agent API on the GitHub backend", async () => {
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "");
    expect(await appCapabilities(canScrape)).toEqual({ scraping: { canScrape: true }, braveSearch: false, agentApi: false });
  });

  // O — One
  it("reports Brave search when its key is set, and the agent API on Supabase", async () => {
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "set");
    vi.mocked(dataBackend).mockReturnValue("supabase");
    expect(await appCapabilities(canScrape)).toMatchObject({ braveSearch: true, agentApi: true });
  });

  // I — Interface: passes the scraping answer through as is
  it("passes on why scraping is off", async () => {
    const off = async () => ({ canScrape: false as const, reason: "serverless" as const, message: "no browser" });
    expect((await appCapabilities(off)).scraping).toEqual({ canScrape: false, reason: "serverless", message: "no browser" });
  });

  // E — Exceptions: a bad DATA_BACKEND reads as no agent API instead of failing the whole answer
  it("reports no agent API when the backend setting is invalid", async () => {
    vi.mocked(dataBackend).mockImplementation(() => { throw new Error("DATA_BACKEND must be ..."); });
    expect((await appCapabilities(canScrape)).agentApi).toBe(false);
  });
});
