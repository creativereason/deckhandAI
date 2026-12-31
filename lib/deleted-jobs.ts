// Rules for seeing and restoring deleted jobs, over a DeletedJobStore so they need no database.
import { newestDeletedFirst, type DeletedBy, type DeletedJob, type LiveCopy, type RestoreResult } from "@/lib/deleted-job-groups";
import type { DeletedJobStore, DeletedRow, Deletion } from "@/lib/deleted-jobs-store";
import type { JobFit, JobSection, JobsData, JobStatus } from "@/lib/jobs";
import { bestMatch, listingKeys, type KeyedListing, type MatchableListing } from "@/lib/listing-match";

type Tracked = KeyedListing & { copy: LiveCopy };

function track(listing: MatchableListing & { id?: string }, section: JobSection): Tracked {
  const { id, company, role } = listing;
  return { keys: listingKeys(listing), copy: { ...(id ? { id } : {}), section, company, role } };
}

const liveListings = (board: JobsData): Tracked[] =>
  (Object.keys(board) as JobSection[]).flatMap((section) => (board[section] ?? []).map((job) => track(job, section)));

const listingOf = ({ company, role, url }: DeletedRow): MatchableListing => ({ company, role, url: url ?? "" });

/** The tracked job that is certainly this one. A "possible" match doesn't count. */
function sameAs(row: DeletedRow, tracked: Tracked[]): LiveCopy | undefined {
  const best = bestMatch(listingOf(row), tracked);
  return best?.match === "same" ? best.found.copy : undefined;
}

function deletedBy(actor: string | undefined): DeletedBy {
  if (actor === "user") return { kind: "you" };
  if (!actor || actor === "unknown") return { kind: "unknown" };
  return { kind: "named", name: actor === "scraper" ? "Job scraper" : actor };
}

/** A job can be deleted, restored and deleted again; the latest deletion is the one that counts. */
function latestActors(deletions: Deletion[]): Map<string, string> {
  const oldestFirst = [...deletions].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  return new Map(oldestFirst.map((d) => [d.job_id, d.actor]));
}

function toDeletedJob(row: DeletedRow, actor: string | undefined, onBoard: LiveCopy | undefined): DeletedJob {
  const { id, section, company, role } = row;
  return {
    id, section, company, role,
    ...(row.fit ? { fit: row.fit as JobFit } : {}),
    ...(row.status ? { status: row.status as JobStatus } : {}),
    deletedAt: row.deleted_at,
    deletedBy: deletedBy(actor),
    ...(onBoard ? { onBoard } : {}),
  };
}

export async function listDeletedJobs(store: DeletedJobStore, board: JobsData): Promise<DeletedJob[]> {
  const [rows, deletions] = await Promise.all([store.list(), store.deletions()]);
  const actors = latestActors(deletions);
  const live = liveListings(board);
  return rows.map((row) => toDeletedJob(row, actors.get(row.id), sameAs(row, live))).sort(newestDeletedFirst);
}

/** Newest first, counting each pick as live so two deleted copies of one job can't both return. */
function pickRestorable(rows: DeletedRow[], board: JobsData): string[] {
  const tracked = liveListings(board);
  const chosen: string[] = [];
  for (const row of [...rows].sort((a, b) => Date.parse(b.deleted_at) - Date.parse(a.deleted_at))) {
    if (sameAs(row, tracked)) continue;
    chosen.push(row.id);
    tracked.push(track(listingOf(row), row.section));
  }
  return chosen;
}

export async function restoreDeletedJobs(store: DeletedJobStore, board: JobsData, ids: string[]): Promise<RestoreResult> {
  const wanted = new Set(ids);
  const rows = (await store.list()).filter((row) => wanted.has(row.id));
  const chosen = pickRestorable(rows, board);
  const restored = chosen.length ? await store.restore(chosen) : 0;
  return { restored, skipped: rows.length - chosen.length };
}
