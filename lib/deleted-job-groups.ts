// Types and grouping for the Deleted jobs page. Client-safe: no server imports.
import type { JobFit, JobSection, JobStatus } from "@/lib/jobs";

export type DeletedBy = { kind: "you" } | { kind: "unknown" } | { kind: "named"; name: string };

export interface LiveCopy {
  id?: string;
  section: JobSection;
  company: string;
  role: string;
}

export interface DeletedJob {
  id: string;
  section: JobSection;
  company: string;
  role: string;
  fit?: JobFit;
  status?: JobStatus;
  deletedAt: string;
  deletedBy: DeletedBy;
  /** Set when the same job is on the board now, so restoring it would make a repeat. */
  onBoard?: LiveCopy;
}

export interface RestoreResult {
  restored: number;
  skipped: number;
}

export interface DeletedGroup {
  key: string;
  by: DeletedBy;
  /** "today", "yesterday", "Dec 22" or "Dec 22, 2025". */
  day: string;
  jobs: DeletedJob[];
}

export const newestDeletedFirst = (a: { deletedAt: string }, b: { deletedAt: string }) =>
  Date.parse(b.deletedAt) - Date.parse(a.deletedAt);

function dayLabel(date: Date, now: Date): string {
  const daysAgo = (days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days).toDateString();
  if (date.toDateString() === daysAgo(0)) return "today";
  if (date.toDateString() === daysAgo(1)) return "yesterday";
  const year = date.getFullYear() === now.getFullYear() ? undefined : "numeric";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year });
}

/** One group per deleter per local calendar day, newest group first. */
export function groupDeletedJobs(jobs: DeletedJob[], now: Date): DeletedGroup[] {
  const groups = new Map<string, DeletedGroup>();
  for (const job of [...jobs].sort(newestDeletedFirst)) {
    const date = new Date(job.deletedAt);
    const who = job.deletedBy.kind === "named" ? `named:${job.deletedBy.name}` : job.deletedBy.kind;
    const key = `${who}|${date.toDateString()}`;
    const group = groups.get(key) ?? { key, by: job.deletedBy, day: dayLabel(date, now), jobs: [] };
    group.jobs.push(job);
    groups.set(key, group);
  }
  return [...groups.values()];
}
