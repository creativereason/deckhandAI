import type { AppConfig } from "@/lib/config";

/**
 * Saves only the named parts of config. It reads the stored config first, so a form that loaded
 * earlier can't undo what another form saved in the meantime.
 */
export async function patchConfig(patch: Partial<AppConfig>): Promise<void> {
  const current = await fetch("/api/config");
  if (!current.ok) throw new Error(await current.text());
  const res = await fetch("/api/config", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...((await current.json()) as AppConfig), ...patch }),
  });
  if (!res.ok) throw new Error(await res.text());
}

/** Sent on window after the AI model is saved, so anything showing the model can read it again. */
export const AI_MODEL_CHANGED_EVENT = "deckhand:ai-model-changed";

/** Points the AI at another model. Only ai.model changes; the other stored ai settings are kept. */
export async function switchAiModel(model: string): Promise<void> {
  const res = await fetch("/api/config", { cache: "no-store" });
  if (!res.ok) throw new Error(await res.text());
  const stored = (await res.json()) as AppConfig;
  await patchConfig({ ai: { ...stored.ai, model } });
  window.dispatchEvent(new Event(AI_MODEL_CHANGED_EVENT));
}
