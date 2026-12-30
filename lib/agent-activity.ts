// What the bot screens show: each active bot's numbers and the work still waiting.
// Server-only. The counting happens in the database (agent_activity).
import type { BotActivityReply, BotCounts, WaitingWork } from "@/components/ai-page/bot-activity-types";
import { hasScope } from "@/lib/agent-scopes";
import { isDone, SCOPE_FOR } from "@/lib/agent-work";
import { WORK_KINDS, WorkNotSetUp, type AgentActivity, type AgentWorkStore } from "@/lib/agent-work-store";
import { listAgents, type AgentRecord, type AgentStore } from "@/lib/agents";
import { workerFor } from "@/lib/ai-features";
import { readConfig } from "@/lib/config-repository";
import type { JobRepository } from "@/lib/job-repository";

export interface ActivitySources {
  repo: JobRepository;
  agents: AgentStore;
  work: AgentWorkStore;
}

const HOUR = 3_600_000;

function countsFor(rows: AgentActivity[], agentId: string): BotCounts {
  const row = rows.find((r) => r.agentId === agentId);
  return { added: row?.added ?? 0, kept: row?.kept ?? 0, scored: row?.scored ?? 0, refused: row?.refused ?? 0 };
}

async function waitingWork(repo: JobRepository, active: AgentRecord[]): Promise<WaitingWork[]> {
  const [config, board] = await Promise.all([readConfig(), repo.readBoard()]);
  const pending = board.pending as unknown as Record<string, unknown>[];
  return WORK_KINDS.map((kind) => ({
    kind,
    waiting: pending.filter((job) => !isDone[kind](job)).length,
    worker: workerFor(config, kind),
    bots: active.filter((bot) => hasScope(bot, SCOPE_FOR[kind])).map((bot) => bot.name),
  }));
}

export async function botActivity({ repo, agents, work }: ActivitySources, now = new Date()): Promise<BotActivityReply> {
  const since = (hours: number) => new Date(now.getTime() - hours * HOUR).toISOString();
  try {
    const [all, week, day] = await Promise.all([listAgents(agents), work.activity(since(7 * 24)), work.activity(since(24))]);
    const active = all.filter((bot) => !bot.revokedAt);
    const bots = active.map(({ id, name }) => ({ agentId: id, name, week: countsFor(week, id), day: countsFor(day, id) }));
    return { available: true, bots, work: await waitingWork(repo, active) };
  } catch (error) {
    if (error instanceof WorkNotSetUp) return { available: false };
    throw error;
  }
}
