import { readConfig } from "@/lib/config-repository";
import { dataBackend } from "@/lib/data-backend";
import { aiProvider } from "@/lib/model";
import { detectScrapeCapability, type ScrapeCapability } from "@/lib/scrape-capability";

/** Ways this install can find jobs, so the UI offers only the ones that work. */
export type AppCapabilities = {
  scraping: ScrapeCapability;
  braveSearch: boolean;
  /** Find jobs can search the web: the Anthropic provider searches itself, any other needs Brave. */
  webSearch: boolean;
  /** Bots reach the board through /api/agent and /api/mcp, which need the Supabase backend. */
  agentApi: boolean;
};

function hasAgentApi(): boolean {
  try {
    return dataBackend() === "supabase";
  } catch {
    return false;
  }
}

async function configuredProvider(): Promise<string> {
  try {
    return aiProvider((await readConfig()).ai);
  } catch {
    return aiProvider();
  }
}

export async function appCapabilities(
  detectScraping: () => Promise<ScrapeCapability> = detectScrapeCapability,
  provider: () => Promise<string> = configuredProvider,
): Promise<AppCapabilities> {
  const braveSearch = Boolean(process.env.BRAVE_SEARCH_API_KEY?.trim());
  return {
    scraping: await detectScraping(),
    braveSearch,
    webSearch: braveSearch || (await provider()) === "anthropic",
    agentApi: hasAgentApi(),
  };
}
