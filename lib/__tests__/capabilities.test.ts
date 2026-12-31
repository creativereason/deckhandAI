import { afterEach, describe, expect, it, vi } from "vitest";
import { appCapabilities } from "@/lib/capabilities";
import { dataBackend } from "@/lib/data-backend";
import { readConfig } from "@/lib/config-repository";

vi.mock("@/lib/data-backend", () => ({ dataBackend: vi.fn(() => "github") }));
vi.mock("@/lib/config-repository", () => ({ readConfig: vi.fn() }));

const canScrape = async () => ({ canScrape: true as const });
const openai = async () => "openai";
const anthropic = async () => "anthropic";
const model = async () => ({ id: "stored-model", fromEnv: false });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(dataBackend).mockReset().mockReturnValue("github");
});

describe("appCapabilities", () => {
  // Z — Zero: no Brave key and the GitHub backend
  it("reports no Brave search and no agent API on the GitHub backend", async () => {
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "");
    expect(await appCapabilities(canScrape, openai, model)).toEqual({ scraping: { canScrape: true }, braveSearch: false, webSearch: false, agentApi: false, deletedJobs: false, aiModel: "stored-model", aiModelFromEnv: false });
  });

  // O — One
  it("reports Brave search when its key is set, and the agent API on Supabase", async () => {
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "set");
    vi.mocked(dataBackend).mockReturnValue("supabase");
    expect(await appCapabilities(canScrape, openai)).toMatchObject({ braveSearch: true, webSearch: true, agentApi: true, deletedJobs: true });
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

  // I — Interface: the Anthropic provider searches the web with its own key, no Brave needed
  it("reports web search for the Anthropic provider without Brave", async () => {
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "");
    expect((await appCapabilities(canScrape, anthropic)).webSearch).toBe(true);
  });

  // I — Interface: the model id and whether the environment chose it, never a key
  it("reports the model in use and that the environment set it, without any key", async () => {
    vi.stubEnv("AI_MODEL", "env-model");
    vi.mocked(readConfig).mockResolvedValueOnce({ ai: { provider: "openai", model: "stored-model" } });
    const capabilities = await appCapabilities(canScrape, openai);
    expect(capabilities).toMatchObject({ aiModel: "env-model", aiModelFromEnv: true });
    expect(JSON.stringify(capabilities)).not.toMatch(/key/i);
  });

  // E — Exceptions: the model comes from saved config when the environment does not set it
  it("reads the model from saved config when AI_MODEL is not set", async () => {
    vi.stubEnv("AI_MODEL", "");
    vi.mocked(readConfig).mockResolvedValueOnce({ ai: { provider: "openai", model: "gpt-4o" } });
    expect(await appCapabilities(canScrape, openai)).toMatchObject({ aiModel: "gpt-4o", aiModelFromEnv: false });
  });

  // E — Exceptions: the provider comes from saved config, and a config that can't be read means the default
  it("reads the provider from config and falls back to Anthropic when config fails", async () => {
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "");
    vi.mocked(readConfig).mockResolvedValueOnce({ ai: { provider: "openai" } });
    expect((await appCapabilities(canScrape, undefined, model)).webSearch).toBe(false);
    vi.mocked(readConfig).mockRejectedValueOnce(new Error("no config"));
    expect((await appCapabilities(canScrape, undefined, model)).webSearch).toBe(true);
  });

  it("reports web search for an OpenAI key on a model that can search", async () => {
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "");
    const luna = async () => ({ id: "gpt-6-luna", fromEnv: false });
    expect(await appCapabilities(canScrape, openai, luna)).toMatchObject({ webSearch: true, ownSearch: "openai" });
  });
});
