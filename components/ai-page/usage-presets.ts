// The four ready-made answers to "who should do the everyday work?". Each sets only ai_features.
import type { Choices } from "@/components/use-ai-choices";
import { workerFor, type AiFeatureChoices, type SwitchableFeature } from "@/lib/ai-features";
import type { MonthlyEstimate } from "@/lib/usage-summary";

export interface Preset {
  id: string;
  title: string;
  description: string;
  choices: AiFeatureChoices;
  needsBot: boolean;
}

export const PRESETS: Preset[] = [
  { id: "split", title: "My bots find, Deckhand scores", description: "Your bots search and summarize on their own plans. Deckhand removes duplicates and scores what's left.", choices: { "find-jobs": "bots", summary: "bots", score: "deckhand" }, needsBot: true },
  { id: "bots", title: "My bots find and score", description: "Your bots search, summarize and score. Deckhand's AI still writes and answers when you ask.", choices: { "find-jobs": "bots", summary: "bots", score: "bots" }, needsBot: true },
  { id: "ask", title: "Deckhand, only when I ask", description: "You press a button to search, score or summarize. The cost depends on how often you do.", choices: { score: "ask", summary: "ask", "find-jobs": "deckhand" }, needsBot: false },
  { id: "all", title: "Deckhand does it all", description: "Deckhand scores and summarizes new jobs by itself. Find jobs runs when you start it.", choices: { score: "deckhand", summary: "deckhand", "find-jobs": "deckhand" }, needsBot: false },
];

const featuresOf = (preset: Preset) => Object.keys(preset.choices) as SwitchableFeature[];

export const matches = (preset: Preset, choices: Choices): boolean =>
  featuresOf(preset).every((feature) => workerFor(choices, feature) === preset.choices[feature]);

/** The card's words, which change when Find jobs also searches every weekday (`daily_search`). */
export function presetDescription(preset: Preset, dailySearch: boolean): string {
  if (!dailySearch || preset.choices["find-jobs"] !== "deckhand") return preset.description;
  return `${preset.description.replace(" Find jobs runs when you start it.", "")} Find jobs also searches every weekday morning.`;
}

/** A week of use before projecting a month, as the estimate below does. */
const MIN_DAYS = 7;

/** How often someone would press a button is unknown, and so is use we have never seen. */
function knowable(preset: Preset, choices: Choices, estimate: MonthlyEstimate): boolean {
  return featuresOf(preset).every((feature) => {
    const worker = preset.choices[feature];
    if (worker === "ask") return false;
    if (worker !== "deckhand") return true;
    return workerFor(choices, feature) === "deckhand" || estimate.features.some((f) => f.feature === feature);
  });
}

/** A month of Deckhand's AI under this preset, from the person's own use. null when it can't be worked out. */
export function presetCost(preset: Preset, choices: Choices, estimate: MonthlyEstimate | null): number | null {
  if (!estimate || estimate.basedOnDays < MIN_DAYS || !knowable(preset, choices, estimate)) return null;
  const used = estimate.features.filter((f) => (preset.choices as Record<string, string>)[f.feature] !== "bots");
  if (used.some((f) => f.monthlyUsd === null)) return null;
  return used.reduce((total, f) => total + f.monthlyUsd!, 0);
}
