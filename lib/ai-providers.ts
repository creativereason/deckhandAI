// Provider presets shared by Settings > AI Setup and the setup wizard. Client-safe: data only.
import { defaultModelFor } from "@/lib/ai-models";
import type { AiConfig } from "@/lib/config";

export type ProviderId = NonNullable<AiConfig["provider"]>;

export interface ProviderPreset { value: ProviderId; label: string; defaultModel: string; baseUrl?: string }

export const PROVIDERS: ProviderPreset[] = [
  { value: "anthropic", label: "Anthropic (Claude)", defaultModel: defaultModelFor("anthropic") },
  { value: "openai", label: "OpenAI", defaultModel: defaultModelFor("openai") },
  { value: "gemini", label: "Google Gemini (free tier available)", defaultModel: defaultModelFor("gemini"), baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai" },
  { value: "grok", label: "Grok (xAI), tested", defaultModel: defaultModelFor("grok"), baseUrl: "https://api.x.ai/v1" },
  { value: "ollama", label: "Ollama (local, free)", defaultModel: "llama3", baseUrl: "http://localhost:11434/v1" },
  { value: "custom", label: "Custom OpenAI-compatible endpoint", defaultModel: "" },
];

/** Hosted providers a new user can set up with just a key; Ollama and custom endpoints stay in Settings. */
export const HOSTED_PROVIDERS = PROVIDERS.filter((p) => p.value !== "ollama" && p.value !== "custom");

/** Plain-language steps for every hosted provider, for people who have never made an API key. */
export const KEY_GUIDE_URL = "https://github.com/creativereason/deckhandAI/blob/main/docs/before-you-start.md#get-your-ai-key";

export interface KeyPage { label: string; url: string; note?: string }

export const KEY_PAGES: Partial<Record<ProviderId, KeyPage>> = {
  anthropic: {
    label: "Anthropic Console",
    url: "https://platform.claude.com/keys/api-keys",
    note: "Separate from a Claude.ai subscription. It needs credits loaded in the Console.",
  },
  openai: { label: "OpenAI platform", url: "https://platform.openai.com/api-keys" },
  gemini: {
    label: "Google AI Studio",
    url: "https://aistudio.google.com/api-keys",
    note: "Free tier available with a Google account.",
  },
  grok: { label: "xAI Console", url: "https://console.x.ai" },
  custom: { label: "your provider's dashboard", url: "", note: "Any OpenAI-compatible endpoint, such as LM Studio or vLLM." },
};

/** The AI settings to save for a provider picked from a preset. */
export function presetAi(provider: ProviderId): AiConfig {
  const preset = PROVIDERS.find((p) => p.value === provider);
  return { provider, model: preset?.defaultModel ?? "", base_url: preset?.baseUrl ?? null };
}
