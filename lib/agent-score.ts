// score_job: a bot asks Deckhand's AI to score one job in the inbox. It spends the person's
// money, so every refusal comes before the call and the daily limit lives in the database.
import type { OpResult } from "@/lib/agent-job-ops";
import { agentJobView } from "@/lib/agent-job-response";
import { JobId } from "@/lib/agent-job-schemas";
import { WorkNotSetUp, type AgentWorkStore, type Reservation } from "@/lib/agent-work-store";
import { allowed } from "@/lib/ai-features";
import { hasAiKey } from "@/lib/ai-key";
import { readSavedConfig } from "@/lib/config-repository";
import type { JobRepository } from "@/lib/job-repository";
import type { FoundJob } from "@/lib/job-ops";
import { scorePendingJob } from "@/lib/score";

export interface ScoreCaller {
  agentId: string;
  work: AgentWorkStore;
}

const DEFAULT_DAILY_LIMIT = 50;

function dailyLimit(): number {
  const raw = process.env.AGENT_SCORE_DAILY_LIMIT?.trim();
  const set = Number(raw);
  return raw && Number.isInteger(set) && set >= 0 ? set : DEFAULT_DAILY_LIMIT;
}

const refuse = (status: number, error: string): OpResult => ({ status, body: { error } });

export const hasScore = (job: Record<string, unknown>): boolean => Boolean(job.fit || job.scoreRationale);

const alreadyScored = (found: FoundJob): OpResult => ({ status: 200, body: { job: agentJobView(found), alreadyScored: true } });

/** Why Deckhand can't score at all right now, or undefined. */
async function unavailable(): Promise<OpResult | undefined> {
  const config = await readSavedConfig();
  // Unreadable is not the same as allowed: scoring may have been turned off.
  if (!config) return refuse(503, "Deckhand couldn't read the user's settings. Try again later.");
  if (!allowed(config, "score")) return refuse(403, "Scoring by Deckhand is turned off. The user can change that in AI & bots > Usage and cost.");
  if (config.ai?.provider === "ollama" || (await hasAiKey())) return undefined;
  return refuse(409, "Deckhand has no AI key, so it can't score. The user can add one in AI & bots > Setup.");
}

const NOT_RESERVED: Record<Exclude<Reservation, "ok">, (limit: number) => OpResult> = {
  limit: (limit) => refuse(429, `This bot has reached its daily limit of ${limit} scores. Try again tomorrow.`),
  busy: () => refuse(409, "This job is already being scored. Check it again in a few minutes."),
  claimed: () => refuse(409, "Another bot has claimed the score for this job. Pick another."),
};

async function scoreAndSave(repo: JobRepository, found: FoundJob): Promise<OpResult> {
  const { company, role, salary, notes, url } = found.job as Record<string, string | undefined>;
  let score: Awaited<ReturnType<typeof scorePendingJob>>;
  try {
    score = await scorePendingJob({ company: company ?? "", role: role ?? "", salary, notes, url });
  } catch (error) {
    console.warn(`Scoring for a bot failed: ${error instanceof Error ? error.message : String(error)}`);
    return refuse(502, "Deckhand's AI couldn't score this job. Try again later.");
  }
  // The AI call is slow: read again so a score saved meanwhile is kept.
  const latest = await repo.get({ id: found.id });
  if (!latest) return refuse(404, "Job not found");
  if (hasScore(latest.job)) return alreadyScored(latest);
  const updates = { fit: score.fit, scoreRationale: score.rationale };
  await repo.patch([{ target: { id: found.id }, updates }]);
  return { status: 200, body: { job: agentJobView({ ...latest, job: { ...latest.job, ...updates } }) } };
}

export async function scoreJobOp(repo: JobRepository, caller: ScoreCaller, rawId: unknown): Promise<OpResult> {
  const id = JobId.safeParse(rawId);
  const found = id.success ? await repo.get({ id: id.data }) : undefined;
  if (!found) return refuse(404, "Job not found");
  if (hasScore(found.job)) return alreadyScored(found);
  if (found.section !== "pending") return refuse(400, "Only jobs in the inbox can be scored");
  const blocked = await unavailable();
  if (blocked) return blocked;
  const limit = dailyLimit();
  try {
    const reserved = await caller.work.reserveScore(caller.agentId, found.id, limit);
    if (reserved !== "ok") return NOT_RESERVED[reserved](limit);
  } catch (error) {
    if (error instanceof WorkNotSetUp) return refuse(503, error.message);
    throw error;
  }
  return scoreAndSave(repo, found);
}
