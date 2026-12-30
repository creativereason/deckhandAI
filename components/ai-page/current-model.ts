import { defaultModelFor } from "@/lib/ai-models";
import type { AiConfig } from "@/lib/config";

/** The provider and model in use, from what /api/config answers. */
export function currentModel(ai: AiConfig | undefined): { provider: string; model: string } {
  const provider = ai?.provider ?? "anthropic";
  return { provider, model: ai?.model || defaultModelFor(provider) };
}
