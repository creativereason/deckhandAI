// The shared work list. Deckhand is the one list: a bot asks what is waiting, claims one
// item so no other bot does the same work, saves it with update_job, and the claim ends.
import type { OpResult } from "@/lib/agent-job-ops";
import { AgentWaitingQuery, AgentWorkItem } from "@/lib/agent-job-schemas";
import { hasScore } from "@/lib/agent-score";
import { hasScope, type AgentScope } from "@/lib/agent-scopes";
import { WORK_KINDS, WorkNotSetUp, type AgentWorkStore, type Claim, type WorkKind } from "@/lib/agent-work-store";
import { workerFor } from "@/lib/ai-features";
import { readConfig } from "@/lib/config-repository";
import type { AppConfig } from "@/lib/config";
import type { JobRepository } from "@/lib/job-repository";
import { checkValue } from "@/lib/parse-body";

export interface WorkCaller {
  agentId: string;
  scopes: readonly string[];
  work: AgentWorkStore;
}

type Job = Record<string, unknown>;

const NOTES_LIMIT = 2000;
/** Both kinds are saved with update_job. */
export const SCOPE_FOR: Record<WorkKind, AgentScope> = { summary: "jobs:edit", score: "jobs:edit" };

export const isDone: Record<WorkKind, (job: Job) => boolean> = {
  summary: (job) => String(job.aiSummary ?? "").trim() !== "",
  score: hasScore,
};

const kindsFor = (config: AppConfig, caller: WorkCaller): WorkKind[] =>
  WORK_KINDS.filter((kind) => hasScope(caller, SCOPE_FOR[kind]) && workerFor(config, kind) === "bots");

const workView = (id: string, kind: WorkKind, job: Job) => ({
  id,
  kind,
  company: job.company,
  role: job.role,
  url: job.url ?? "",
  notes: String(job.notes ?? "").slice(0, NOTES_LIMIT),
});

const refuse = (status: number, error: string): OpResult => ({ status, body: { error } });

async function whenSetUp(run: () => Promise<OpResult>): Promise<OpResult> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof WorkNotSetUp) return refuse(503, error.message);
    throw error;
  }
}

/** The item as this bot sees it, or undefined when another bot holds it. */
function offered(job: Job, kind: WorkKind, held: Claim | undefined, agentId: string) {
  if (held && held.agentId !== agentId) return undefined;
  return { ...workView(String(job.id), kind, job), ...(held && { claimedByYouUntil: held.expiresAt }) };
}

export async function waitingWorkOp(repo: JobRepository, caller: WorkCaller, input: unknown): Promise<OpResult> {
  const query = checkValue(input, AgentWaitingQuery);
  if (!("value" in query)) return query;
  const { kind: asked, limit } = query.value;
  return whenSetUp(async () => {
    const kinds = kindsFor(await readConfig(), caller).filter((kind) => !asked || kind === asked);
    if (kinds.length === 0) return { status: 200, body: { work: [] } };
    const [board, claims] = await Promise.all([repo.readBoard(), caller.work.claims()]);
    const work = (board.pending as unknown as Job[]).flatMap((job) =>
      kinds.filter((kind) => !isDone[kind](job)).flatMap((kind) => {
        const held = claims.find((c) => c.jobId === job.id && c.kind === kind);
        return offered(job, kind, held, caller.agentId) ?? [];
      }),
    );
    return { status: 200, body: { work: work.slice(0, limit) } };
  });
}

export async function claimWorkOp(repo: JobRepository, caller: WorkCaller, input: unknown): Promise<OpResult> {
  const body = checkValue(input, AgentWorkItem);
  if (!("value" in body)) return body;
  const { id, kind } = body.value;
  return whenSetUp(async () => {
    if (!kindsFor(await readConfig(), caller).includes(kind)) return refuse(403, "That work isn't left to this bot");
    const found = await repo.get({ id });
    if (!found) return refuse(404, "Job not found");
    if (found.section !== "pending" || isDone[kind](found.job)) return refuse(409, "That work is no longer waiting");
    const expiresAt = await caller.work.claim(id, kind, caller.agentId);
    if (!expiresAt) return refuse(409, "Another bot has this one. Pick another.");
    return { status: 200, body: { claimed: true, expiresAt, work: workView(id, kind, found.job) } };
  });
}

/** Only ever ends the caller's own claim. */
export async function releaseWorkOp(caller: WorkCaller, input: unknown): Promise<OpResult> {
  const body = checkValue(input, AgentWorkItem);
  if (!("value" in body)) return body;
  return whenSetUp(async () => {
    await caller.work.release(body.value.id, body.value.kind, caller.agentId);
    return { status: 200, body: { ok: true } };
  });
}
