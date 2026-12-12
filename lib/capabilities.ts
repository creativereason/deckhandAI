import { dataBackend } from "@/lib/data-backend";
import { detectScrapeCapability, type ScrapeCapability } from "@/lib/scrape-capability";

/** Ways this install can find jobs, so the UI offers only the ones that work. */
export type AppCapabilities = {
  scraping: ScrapeCapability;
  braveSearch: boolean;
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

export async function appCapabilities(
  detectScraping: () => Promise<ScrapeCapability> = detectScrapeCapability,
): Promise<AppCapabilities> {
  return {
    scraping: await detectScraping(),
    braveSearch: Boolean(process.env.BRAVE_SEARCH_API_KEY?.trim()),
    agentApi: hasAgentApi(),
  };
}
