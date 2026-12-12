import { z } from "zod";

/** Body of POST /api/ai-key: the key to try, and the provider and model to try it with. */
export const SaveAiKeySchema = z.object({
  apiKey: z.string().trim().min(1, "Enter a key").max(500),
  provider: z.enum(["anthropic", "openai", "ollama", "gemini", "grok", "custom"]),
  model: z.string().trim().max(200).optional(),
  base_url: z.string().trim().url().max(500).nullable().optional(),
});

export type SaveAiKeyRequest = z.infer<typeof SaveAiKeySchema>;
