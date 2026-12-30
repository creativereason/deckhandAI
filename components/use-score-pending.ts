"use client";
import { useEffect, useRef, useState } from "react";
import { useAiChoices } from "@/components/use-ai-choices";
import { runsByItself } from "@/lib/ai-features";
import type { PendingJob } from "@/lib/jobs";
import { isUnscored } from "@/lib/score-state";

/**
 * Asks the server to score any unscored pending job, once per mount and only when scoring runs
 * by itself, then refreshes. Returns true while that runs. Soft-fails: jobs just show without a score.
 */
export function useScorePending(pending: PendingJob[], onUpdate: () => void): boolean {
  const [scoring, setScoring] = useState(false);
  const fired = useRef(false);
  const choices = useAiChoices();

  useEffect(() => {
    if (!choices || !runsByItself(choices, "score")) return;
    if (fired.current || !pending.some(isUnscored)) return;
    fired.current = true;
    setScoring(true);
    fetch("/api/scrape/score-pending", { method: "POST" })
      .then(() => onUpdate())
      .catch(() => {})
      .finally(() => setScoring(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, choices]);

  return scoring;
}
