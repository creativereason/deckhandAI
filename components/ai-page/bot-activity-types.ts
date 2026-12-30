// What GET /api/agents/activity answers. The route and the bot screens share this shape.
import type { WorkKind } from "@/lib/agent-work-store";
import type { Worker } from "@/lib/ai-features";

export interface BotCounts {
  /** Jobs the bot added. */
  added: number;
  /** Of those, how many moved out of the Inbox to anything but passed. */
  kept: number;
  /** Of those, how many have a fit score. */
  scored: number;
  /** Repeats Deckhand turned away. */
  refused: number;
}

/** Active bots only. Last check-in is on the bot itself, from /api/agents. */
export interface BotActivity {
  agentId: string;
  name: string;
  week: BotCounts;
  /** The last 24 hours. */
  day: BotCounts;
}

export interface WaitingWork {
  kind: WorkKind;
  waiting: number;
  /** Who does this now, chosen on Usage and cost. */
  worker: Worker;
  /** Names of active bots whose permissions cover it. */
  bots: string[];
}

export type BotActivityReply =
  | { available: true; bots: BotActivity[]; work: WaitingWork[] }
  /** The tables aren't there yet. */
  | { available: false };
