import type { AgentRecord } from "@/lib/agents";
import type { BotActivity, BotCounts } from "@/components/ai-page/bot-activity-types";

export interface DayTotals {
  found: number;
  repeats: number;
  added: number;
  scored: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isActiveAgent(value: unknown): value is AgentRecord {
  return isRecord(value) && typeof value.name === "string" && value.revokedAt === null;
}

/** Active bots from a GET /api/agents answer. Anything else is no bots. */
export function activeBots(reply: unknown): AgentRecord[] {
  if (!isRecord(reply) || !Array.isArray(reply.agents)) return [];
  return reply.agents.filter(isActiveAgent);
}

/** The bots from a GET /api/agents/activity answer, or null when it says nothing usable. */
export function activityBots(reply: unknown): BotActivity[] | null {
  if (!isRecord(reply) || reply.available !== true || !Array.isArray(reply.bots)) return null;
  return reply.bots;
}

/** "Muse", "Muse and Duet", or "Muse, Duet and 1 more" for three or more. */
export function botNamesLabel(names: string[]): string {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
}

/** Found is what a bot brought in: jobs added plus repeats Deckhand turned away. */
export function foundCount(counts: BotCounts): number {
  return counts.added + counts.refused;
}

export function botRowText(counts: BotCounts): string {
  if (foundCount(counts) === 0) return "Nothing in the last day";
  return `${foundCount(counts)} found, ${counts.added} added`;
}

export function dayTotals(bots: BotActivity[]): DayTotals {
  return bots.reduce<DayTotals>(
    (sum, bot) => ({
      found: sum.found + foundCount(bot.day),
      repeats: sum.repeats + bot.day.refused,
      added: sum.added + bot.day.added,
      scored: sum.scored + bot.day.scored,
    }),
    { found: 0, repeats: 0, added: 0, scored: 0 },
  );
}
