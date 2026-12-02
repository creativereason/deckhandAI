// Single-row job operations over a JobRowStore. Unlike readJobs/writeJobs (read the
// whole board, mutate, diff, write back) each operation reads to find its target but
// writes only that row, so two overlapping writers can no longer drop each other's jobs.
import type { JobSection } from "@/lib/jobs";
import { jobToRow, rowsToJobsData, type JobRow } from "@/lib/jobs-mapping";
import type { ExistingJob, JobRowStore } from "@/lib/supabase-jobs";
import { AmbiguousJobError, findOne, type JobCandidate, type JobRef } from "@/lib/job-match";

export { AmbiguousJobError, type JobRef };

type Job = Record<string, unknown>;

export interface FoundJob {
  id: string;
  section: JobSection;
  job: Job;
}

function toJob(row: JobRow): Job {
  const board = rowsToJobsData([row]) as unknown as Record<JobSection, Job[]>;
  return board[row.section][0];
}

function frontPosition(rows: JobRow[], section: JobSection): number {
  const positions = rows.filter((r) => r.section === section).map((r) => r.position);
  return positions.length ? Math.min(...positions) - 1 : 0;
}

export async function getJobIn(store: JobRowStore, ref: JobRef): Promise<FoundJob | undefined> {
  const row = findOne(await store.selectAll(), ref);
  return row && { id: row.id, section: row.section, job: toJob(row) };
}

function withoutId(job: Job): Job {
  const { id: _ignored, ...rest } = job;
  return rest;
}

/** Adds at the front of the section (the board's unshift) and returns the new id. */
export async function addJobTo(store: JobRowStore, section: JobSection, job: Job): Promise<string> {
  const position = frontPosition(await store.selectAll(), section);
  const row = jobToRow(section, withoutId(job), { position, newId: () => crypto.randomUUID() });
  await store.insert([row]);
  return row.id;
}

/** Adds many jobs with one insert. The last job ends up first, as if each had been added in turn. */
export async function addJobsTo(store: JobRowStore, section: JobSection, jobs: Job[]): Promise<string[]> {
  if (!jobs.length) return [];
  const start = frontPosition(await store.selectAll(), section);
  const rows = jobs.map((job, i) => jobToRow(section, withoutId(job), { position: start - i, newId: () => crypto.randomUUID() }));
  await store.insert(rows);
  return rows.map((row) => row.id);
}

/**
 * Replaces one job's fields, keeping its id. A section change moves it to the front
 * of the new section. Returns false when the job does not exist.
 */
export async function saveJobIn(store: JobRowStore, ref: JobRef, next: { section: JobSection; job: Job }): Promise<boolean> {
  const rows = await store.selectAll();
  const current = findOne(rows, ref);
  if (!current) return false;
  const moved = next.section !== current.section;
  const position = moved ? frontPosition(rows, next.section) : current.position;
  const row = jobToRow(next.section, { ...next.job, id: current.id }, { position, newId: () => current.id });
  await store.update([row]);
  return true;
}

/** Soft-deletes one job. Returns false when it does not exist. */
export async function archiveJobIn(store: JobRowStore, ref: JobRef): Promise<boolean> {
  const row = findOne(await store.selectAll(), ref);
  if (!row) return false;
  await store.softDelete([row.id]);
  return true;
}

export interface BatchUpdate {
  targets: JobRef[];
  updates: Job;
}

export interface JobPatch {
  target: JobRef;
  updates: Job;
}

export type AmbiguousTarget = JobRef & { matches: JobCandidate[] };

export interface BatchResult {
  updated: number;
  notFound: JobRef[];
  /** Names that more than one job answers to, with those jobs. Nothing was changed for them. */
  ambiguous: AmbiguousTarget[];
}

type Skipped = Pick<BatchResult, "notFound" | "ambiguous">;

/** The job a patch means. When there is not exactly one, records why in `skipped`. */
export function resolveTarget<T extends Parameters<typeof findOne>[0][number]>(jobs: T[], target: JobRef, skipped: Skipped): T | undefined {
  try {
    const job = findOne(jobs, target);
    if (!job) skipped.notFound.push(target);
    return job;
  } catch (err) {
    if (!(err instanceof AmbiguousJobError)) throw err;
    skipped.ambiguous.push({ ...target, matches: err.matches });
    return undefined;
  }
}

/**
 * Merges each patch's updates into its job, reading the stored job at write time, with
 * one read and one row write. Fields the caller did not name keep whatever is stored now,
 * so a slow caller (AI scoring) cannot overwrite an edit made while it was busy.
 * Section never changes.
 */
export async function patchJobsIn(store: JobRowStore, patches: JobPatch[]): Promise<BatchResult> {
  const rows = await store.selectAll();
  const changed: JobRow[] = [];
  const skipped: Skipped = { notFound: [], ambiguous: [] };
  for (const { target, updates } of patches) {
    const row = resolveTarget(rows, target, skipped);
    if (row) changed.push(jobToRow(row.section, { ...toJob(row), ...updates, id: row.id }, { position: row.position, newId: () => row.id }));
  }
  if (changed.length) await store.update(changed);
  return { updated: changed.length, ...skipped };
}

/** The same updates for every target. */
export function updateJobsIn(store: JobRowStore, { targets, updates }: BatchUpdate): Promise<BatchResult> {
  return patchJobsIn(store, targets.map((target) => ({ target, updates })));
}

/** The job a new one would duplicate, if any. A blank URL never matches, or all URL-less jobs would be duplicates of each other. */
export async function findExistingIn(
  store: JobRowStore,
  candidate: { url: string; company: string; role: string },
): Promise<ExistingJob | undefined> {
  const matches = await store.findExisting(candidate);
  // Report the job that is actually on the board before one that was archived.
  return matches.find((m) => !m.deleted) ?? matches[0];
}
