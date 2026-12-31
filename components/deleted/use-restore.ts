"use client";
import { useState } from "react";
import { toast } from "sonner";
import { plural } from "@/components/ai-page/money";
import { JOBS_CHANGED_EVENT } from "@/components/shell/assistant-context";
import type { RestoreResult } from "@/lib/deleted-job-groups";

/** The most ids the restore route takes in one request. */
const PER_REQUEST = 500;
const FAILED = "Couldn't restore. Try again.";

async function postRestore(ids: string[]): Promise<RestoreResult> {
  const res = await fetch("/api/jobs/deleted/restore", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<RestoreResult> & { error?: string };
  if (!res.ok || typeof data.restored !== "number") throw new Error(data.error ?? FAILED);
  return { restored: data.restored, skipped: data.skipped ?? 0 };
}

async function restoreAll(ids: string[]): Promise<RestoreResult> {
  const total = { restored: 0, skipped: 0 };
  for (let i = 0; i < ids.length; i += PER_REQUEST) {
    const result = await postRestore(ids.slice(i, i + PER_REQUEST));
    total.restored += result.restored;
    total.skipped += result.skipped;
  }
  return total;
}

function tellResult({ restored, skipped }: RestoreResult) {
  if (restored > 0) toast.success(`Restored ${plural(restored, "job")}.`);
  if (skipped === 0) return;
  const why = skipped === 1 ? "wasn't restored because it's" : "weren't restored because they're";
  toast(`${plural(skipped, "job")} ${why} already on your board.`);
}

export interface Restoring {
  busy: boolean;
  restore: (ids: string[]) => void;
}

/** Reloads after every attempt: a run that failed part way has still restored some jobs. */
export function useRestore(reload: () => void): Restoring {
  const [busy, setBusy] = useState(false);
  async function restore(ids: string[]) {
    setBusy(true);
    try {
      tellResult(await restoreAll(ids));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : FAILED);
    } finally {
      setBusy(false);
      reload();
      window.dispatchEvent(new Event(JOBS_CHANGED_EVENT));
    }
  }
  return { busy, restore: (ids) => void restore(ids) };
}
