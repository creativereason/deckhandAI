// Keeps update_job from finishing work another bot claimed, or overwriting what someone
// else saved while this bot's claim was held. A bot that never claimed is unaffected
// unless another bot holds the item right now.
import type { OpResult } from "@/lib/agent-job-ops";
import { isDone, type WorkCaller } from "@/lib/agent-work";
import { WorkNotSetUp, type Claim, type WorkKind } from "@/lib/agent-work-store";

type Edit = { aiSummary?: string; fit?: string; scoreRationale?: string };

const saves = (edit: Edit): WorkKind[] => [
  ...(edit.aiSummary !== undefined ? (["summary"] as const) : []),
  ...(edit.fit !== undefined || edit.scoreRationale !== undefined ? (["score"] as const) : []),
];

const HELD = "Another bot has claimed this work, so nothing was saved.";
const TAKEN = "Someone else saved this while you had it claimed, so nothing was saved. Move on to another job.";

function refusal(claim: Claim, job: Record<string, unknown>, agentId: string): string | undefined {
  if (claim.claimers.includes(agentId) && isDone[claim.kind](job)) return TAKEN;
  return claim.agentId !== agentId && Date.parse(claim.expiresAt) > Date.now() ? HELD : undefined;
}

async function claimsOn(caller: WorkCaller, jobId: string): Promise<Claim[]> {
  try {
    return await caller.work.claims(jobId);
  } catch (error) {
    // Without the table no claim can exist.
    if (error instanceof WorkNotSetUp) return [];
    throw error;
  }
}

/** Refuses the edit, or returns the claims of this bot's that saving it will finish. */
export async function checkClaims(
  caller: WorkCaller,
  found: { id: string; job: Record<string, unknown> },
  edit: Edit,
): Promise<{ refused: OpResult } | { finish: () => Promise<void> }> {
  const kinds = saves(edit);
  const claims = kinds.length ? (await claimsOn(caller, found.id)).filter((c) => kinds.includes(c.kind)) : [];
  const error = claims.map((c) => refusal(c, found.job, caller.agentId)).find(Boolean);
  if (error) return { refused: { status: 409, body: { error } } };
  const mine = claims.filter((c) => c.claimers.includes(caller.agentId));
  const finish = async () => {
    // The work is saved; a claim that fails to release simply expires.
    await Promise.all(mine.map((c) => caller.work.release(found.id, c.kind, caller.agentId).catch(() => undefined)));
  };
  return { finish };
}
