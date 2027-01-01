// Who does each kind of AI work. Client-safe and pure: the API routes enforce these rules and the
// Usage and cost page edits them. Anything not chosen keeps working as it always has.
import type { AppConfig } from "@/lib/config";
import type { AiFeature } from "@/lib/usage";

/** Checking a key isn't a feature a person would turn off. */
export type SwitchableFeature = Exclude<AiFeature, "key-check">;

/**
 * deckhand: Deckhand's AI does it, by itself where it can.
 * ask: Deckhand's AI does it only when the person presses a button.
 * bots: left for the person's bots. A button can still ask Deckhand.
 * off: Deckhand's AI never does it.
 */
export type Worker = "deckhand" | "ask" | "bots" | "off";
export type AiFeatureChoices = Partial<Record<SwitchableFeature, Worker>>;

const BUTTON_ONLY: readonly Worker[] = ["deckhand", "off"];

/** The choices each feature offers. Only scoring and summaries start without a click. */
export const WORKER_CHOICES: Record<SwitchableFeature, readonly Worker[]> = {
  score: ["deckhand", "ask", "bots", "off"],
  summary: ["deckhand", "ask", "bots", "off"],
  "find-jobs": ["deckhand", "bots", "off"],
  chat: BUTTON_ONLY,
  "tailor-resume": BUTTON_ONLY,
  "cover-letter": BUTTON_ONLY,
  "evaluate-link": BUTTON_ONLY,
  "resume-import": BUTTON_ONLY,
  "contact-message": BUTTON_ONLY,
  "find-people": BUTTON_ONLY,
  "company-brief": BUTTON_ONLY,
};

type Choices = Pick<AppConfig, "ai_features">;

/** The saved choice, or "deckhand" when there is none or it isn't one this feature offers. */
export function workerFor(config: Choices, feature: SwitchableFeature): Worker {
  const saved = config.ai_features?.[feature];
  return saved && WORKER_CHOICES[feature].includes(saved) ? saved : "deckhand";
}

/** May Deckhand's AI start this without being asked? */
export const runsByItself = (config: Choices, feature: SwitchableFeature): boolean => workerFor(config, feature) === "deckhand";

/** May Deckhand's AI do this when the person asks? */
export const allowed = (config: Choices, feature: SwitchableFeature): boolean => workerFor(config, feature) !== "off";
