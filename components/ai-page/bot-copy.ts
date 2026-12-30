// Words the bot screens show. Pure, so the wording is tested without rendering.
import type { BotCounts, WaitingWork } from "@/components/ai-page/bot-activity-types";
import { plural } from "@/components/ai-page/money";
import type { WorkKind } from "@/lib/agent-work-store";

export const WORK_LABELS: Record<WorkKind, string> = { summary: "Summarize new jobs", score: "Score new jobs" };

/** "9 added, 4 kept", with repeats removed only when there were some. */
export function weekText({ added, kept, refused }: BotCounts): string {
  const base = `${added} added, ${kept} kept`;
  return refused > 0 ? `${base}, ${refused} repeats removed` : base;
}

/** The sentence for a quiet bot. "May" on purpose: Deckhand can't see the bot's free usage. */
export function quietNote(name: string, days: number, othersWorking: boolean): string {
  const base = `${name} hasn't checked in for ${plural(days, "day")}. It may have used up its free usage for now.`;
  return othersWorking ? `${base} Your other bots can still take its work.` : base;
}

export const waitingText = (waiting: number): string => (waiting === 0 ? "None" : plural(waiting, "job"));

export function workerText({ worker, bots }: WaitingWork): string {
  switch (worker) {
    case "bots":
      return bots.length > 0 ? bots.join(", ") : "No bot is allowed to do this yet";
    case "deckhand":
      return "Deckhand's AI";
    case "ask":
      return "Only when you ask";
    case "off":
      return "Off";
  }
}
