"use client";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { plural } from "@/components/ai-page/money";
import type { PendingJob } from "@/lib/jobs";
import { isUnscored } from "@/lib/score-state";

type Target = Pick<PendingJob, "id" | "company" | "role">;

async function askForScores(job?: Target): Promise<{ scored: number; failed?: number }> {
  const res = await fetch("/api/scrape/score-pending", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ asked: true, ...(job && { job: { id: job.id, company: job.company, role: job.role } }) }),
  });
  const data = (await res.json().catch(() => ({}))) as { scored?: number; failed?: number; error?: string };
  if (!res.ok) throw new Error(data.error ?? "Scoring failed. Try again.");
  return { scored: data.scored ?? 0, failed: data.failed };
}

function ScoreButton({ label, job, onUpdate }: { label: string; job?: Target; onUpdate: () => void }) {
  const [busy, setBusy] = useState(false);
  async function score() {
    setBusy(true);
    try {
      const { failed } = await askForScores(job);
      if (failed) toast.error(`Couldn't score ${plural(failed, "job")}. Check your AI setup.`);
      onUpdate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }
  return <Button type="button" variant="ai" size="sm" onClick={score} loading={busy} className="self-start"><Sparkles aria-hidden />{label}</Button>;
}

export function ScoreAllButton({ pending, onUpdate }: { pending: PendingJob[]; onUpdate: () => void }) {
  const count = pending.filter(isUnscored).length;
  return count ? <ScoreButton label={`Score ${plural(count, "job")}`} onUpdate={onUpdate} /> : null;
}

export function ScoreJobButton({ job, onUpdate }: { job: PendingJob; onUpdate: () => void }) {
  return isUnscored(job) ? <ScoreButton label="Score this job" job={job} onUpdate={onUpdate} /> : null;
}
