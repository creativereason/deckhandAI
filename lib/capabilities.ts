import type { AiConfig } from "@/lib/config";
import { readConfig } from "@/lib/config-repository";
import { dataBackend } from "@/lib/data-backend";
import { defaultModelFor } from "@/lib/ai-models";
import { resolveAiSettings } from "@/lib/ai-settings";
import { aiProvider } from "@/lib/model";
import { ownSearch, type OwnSearch } from "@/lib/search-source";
import { detectScrapeCapability, type ScrapeCapability } from "@/lib/scrape-capability";

/** Ways this install can find jobs, so the UI offers only the ones that work. */
export type AppCapabilities = {
  scraping: ScrapeCapability;
  braveSearch: boolean;
  /** Find jobs can search the web: with the AI provider's own search, or with Brave. */
  webSearch: boolean;
  /** Set when the AI key in use can search by itself. */
  ownSearch?: OwnSearch;
  /** Bots reach the board through /api/agent and /api/mcp, which need the Supabase backend. */
  agentApi: boolean;
  /** Deleted jobs can be seen and restored: only Supabase keeps them. */
  deletedJobs: boolean;
  /** The model id in use, so the app can warn when it is shutting down. An id only, never a key. */
  aiModel: string;
  /** True when AI_MODEL sets the model, so Settings can't change it. */
  aiModelFromEnv: boolean;
};

export interface ModelInUse { id: string; fromEnv: boolean; baseUrl?: string | null }

function onSupabase(): boolean {
  try {
    return dataBackend() === "supabase";
  } catch {
    return false;
  }
}

// Same rule as lib/model.ts: env AI_MODEL beats saved config, then the Anthropic default.
function modelFrom(ai: AiConfig | undefined): ModelInUse {
  const { effective, envLocked } = resolveAiSettings(ai);
  return { id: effective.model ?? defaultModelFor("anthropic"), fromEnv: envLocked.model, baseUrl: effective.base_url };
}

async function configuredModel(): Promise<ModelInUse> {
  try {
    return modelFrom((await readConfig()).ai);
  } catch {
    return modelFrom(undefined);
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
  model: () => Promise<ModelInUse> = configuredModel,
): Promise<AppCapabilities> {
  const braveSearch = Boolean(process.env.BRAVE_SEARCH_API_KEY?.trim());
  const modelInUse = await model();
  const own = ownSearch({ provider: await provider(), model: modelInUse.id, baseUrl: modelInUse.baseUrl });
  return {
    scraping: await detectScraping(),
    braveSearch,
    webSearch: braveSearch || own !== null,
    ...(own ? { ownSearch: own } : {}),
    agentApi: onSupabase(),
    deletedJobs: onSupabase(),
    aiModel: modelInUse.id,
    aiModelFromEnv: modelInUse.fromEnv,
  };
}
