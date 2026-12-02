import { changeJob, type ChangeResult } from "@/lib/jobs-client";
import type { MoveAction, PipelineCard } from "@/lib/pipeline";

export type MoveResult = ChangeResult;

/** Runs a move chosen by `moveAction`: a section move first, then the status change if there is one. */
export async function applyMove(card: PipelineCard, action: MoveAction | null, fetchFn: typeof fetch = fetch): Promise<MoveResult> {
  if (!action) return { ok: true };
  const ref = { id: card.id, company: card.company, role: card.role };
  if (action.section !== card.section) {
    const moved = await changeJob("DELETE", { ...ref, section: card.section, targetSection: action.section }, fetchFn);
    if (!moved.ok || !action.status) return moved;
  }
  return action.status ? changeJob("PATCH", { ...ref, section: action.section, updates: { status: action.status } }, fetchFn) : { ok: true };
}
