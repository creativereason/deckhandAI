import type { AiConfig } from "@/lib/config";
import { readConfig } from "@/lib/config-repository";
import { dataBackend } from "@/lib/data-backend";
import { defaultModelFor } from "@/lib/ai-models";
import { resolveAiSettings } from "@/lib/ai-settings";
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
  /** The model id in use, so the app can warn when it is shutting down. An id only, never a key. */
  aiModel: string;
  /** True when AI_MODEL sets the model, so Settings can't change it. */
  aiModelFromEnv: boolean;
};

export interface ModelInUse { id: string; fromEnv: boolean }

function hasAgentApi(): boolean {
  try {
    return dataBackend() === "supabase";
  } catch {
    return false;
  }
}

// Same rule as lib/model.ts: env AI_MODEL beats saved config, then the Anthropic default.
function modelFrom(ai: AiConfig | undefined): ModelInUse {
  const { effective, envLocked } = resolveAiSettings(ai);
  return { id: effective.model ?? defaultModelFor("anthropic"), fromEnv: envLocked.model };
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
  return {
    scraping: await detectScraping(),
    braveSearch,
    webSearch: braveSearch || (await provider()) === "anthropic",
    agentApi: hasAgentApi(),
    aiModel: modelInUse.id,
    aiModelFromEnv: modelInUse.fromEnv,
  };
}
