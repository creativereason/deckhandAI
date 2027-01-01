// Provider presets shared by AI & bots > Setup and the setup wizard. Client-safe: data only.
import { defaultModelFor } from "@/lib/ai-models";
import type { AiConfig } from "@/lib/config";
import { docsPage } from "@/lib/docs-site";

export type ProviderId = NonNullable<AiConfig["provider"]>;

export interface ProviderPreset { value: ProviderId; label: string; defaultModel: string; baseUrl?: string }

export const PROVIDERS: ProviderPreset[] = [
  { value: "anthropic", label: "Anthropic (Claude)", defaultModel: defaultModelFor("anthropic") },
  { value: "openai", label: "OpenAI", defaultModel: defaultModelFor("openai") },
  { value: "gemini", label: "Google Gemini (free tier available)", defaultModel: defaultModelFor("gemini"), baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai" },
  { value: "grok", label: "Grok (xAI)", defaultModel: defaultModelFor("grok"), baseUrl: "https://api.x.ai/v1" },
  { value: "ollama", label: "Ollama (local, free)", defaultModel: "llama3", baseUrl: "http://localhost:11434/v1" },
  { value: "custom", label: "Custom OpenAI-compatible endpoint", defaultModel: "" },
];

/** Hosted providers a new user can set up with just a key; Ollama and custom endpoints stay in Settings. */
export const HOSTED_PROVIDERS = PROVIDERS.filter((p) => p.value !== "ollama" && p.value !== "custom");

export interface KeyPage { label: string; url: string; note?: string; /** Plain-language steps on the docs site, for people who have never made an API key. */ guide?: string }

export const KEY_PAGES: Partial<Record<ProviderId, KeyPage>> = {
  anthropic: {
    label: "Anthropic Console",
    guide: docsPage("keys/anthropic"),
    url: "https://platform.claude.com/keys/api-keys",
    note: "Separate from a Claude.ai subscription. It needs credits loaded in the Console.",
  },
  openai: { label: "OpenAI platform", url: "https://platform.openai.com/api-keys", guide: docsPage("keys/openai") },
  gemini: {
    label: "Google AI Studio",
    guide: docsPage("keys/gemini"),
    url: "https://aistudio.google.com/api-keys",
    note: "Free tier available with a Google account.",
  },
  grok: { label: "xAI Console", url: "https://console.x.ai", guide: docsPage("keys/grok") },
  custom: { label: "your provider's dashboard", url: "", note: "Any OpenAI-compatible endpoint, such as LM Studio or vLLM." },
};

/** The AI settings to save for a provider picked from a preset. */
export function presetAi(provider: ProviderId): AiConfig {
  const preset = PROVIDERS.find((p) => p.value === provider);
  return { provider, model: preset?.defaultModel ?? "", base_url: preset?.baseUrl ?? null };
}
