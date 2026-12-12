// Provider presets shared by Settings > AI Model and the setup wizard. Client-safe: data only.
import type { AiConfig } from "@/lib/config";

export type ProviderId = NonNullable<AiConfig["provider"]>;

export interface ProviderPreset { value: ProviderId; label: string; defaultModel: string; baseUrl?: string }

export const PROVIDERS: ProviderPreset[] = [
  { value: "anthropic", label: "Anthropic (Claude)", defaultModel: "claude-sonnet-4-6" },
  { value: "openai", label: "OpenAI", defaultModel: "gpt-4o" },
  { value: "gemini", label: "Google Gemini (free tier available)", defaultModel: "gemini-2.0-flash", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai" },
  { value: "grok", label: "Grok (xAI), tested", defaultModel: "grok-4.3", baseUrl: "https://api.x.ai/v1" },
  { value: "ollama", label: "Ollama (local, free)", defaultModel: "llama3", baseUrl: "http://localhost:11434/v1" },
  { value: "custom", label: "Custom OpenAI-compatible endpoint", defaultModel: "" },
];

/** Hosted providers a new user can set up with just a key; Ollama and custom endpoints stay in Settings. */
export const HOSTED_PROVIDERS = PROVIDERS.filter((p) => p.value !== "ollama" && p.value !== "custom");

export interface KeyPage { label: string; url: string; note?: string }

export const KEY_PAGES: Partial<Record<ProviderId, KeyPage>> = {
  anthropic: {
    label: "Anthropic Console",
    url: "https://console.anthropic.com",
    note: "Separate from a Claude.ai subscription. It needs credits loaded in the Console.",
  },
  openai: { label: "OpenAI platform", url: "https://platform.openai.com/api-keys" },
  gemini: {
    label: "Google AI Studio",
    url: "https://aistudio.google.com/api-keys",
    note: "Free tier available with a Google account. Keys start with AIza.",
  },
  grok: { label: "xAI Console", url: "https://console.x.ai" },
  custom: { label: "your provider's dashboard", url: "", note: "Any OpenAI-compatible endpoint, such as LM Studio or vLLM." },
};

/** The AI settings to save for a provider picked from a preset. */
export function presetAi(provider: ProviderId): AiConfig {
  const preset = PROVIDERS.find((p) => p.value === provider);
  return { provider, model: preset?.defaultModel ?? "", base_url: preset?.baseUrl ?? null };
}
