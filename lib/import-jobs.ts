// Saving imported jobs. They go to pending only, and duplicates are checked again here,
// against every tracked job (archived ones included), at the moment of saving.
import type { BoardMatch } from "@/lib/import-review";
import type { ImportJob } from "@/lib/import-schemas";
import { normalizeForSection } from "@/lib/job-normalize";
import { addJob, jobRepository } from "@/lib/jobs-repository";
import { bestMatch, cleanJobUrl, listingKeys } from "@/lib/listing-match";
import type { TrackedJob } from "@/lib/supabase-jobs";

export interface ImportResult {
  company: string;
  role: string;
  /** "new" only on a preview. */
  outcome: "new" | "saved" | "skipped" | "failed";
  match?: BoardMatch;
}

type Tracked = TrackedJob & { keys: ReturnType<typeof listingKeys> };

async function tracked(): Promise<Tracked[]> {
  return (await jobRepository().listForMatching()).map((job) => ({ ...job, keys: listingKeys(job) }));
}

function matchOf(job: ImportJob, board: Tracked[]): BoardMatch | undefined {
  const hit = bestMatch(job, board);
  if (!hit) return undefined;
  const { section, archived, company, role } = hit.found;
  return { match: hit.match, reason: hit.reason, section, archived, company, role };
}

const exact = ({ company, role, url }: { company: string; role: string; url: string }) =>
  JSON.stringify([company.trim().toLowerCase(), role.trim().toLowerCase(), url.trim()]);

/** Whether to leave a job out. An identical one in the Inbox is never added again, whatever was ticked. */
function skips(job: ImportJob, match: BoardMatch | undefined, board: Tracked[]): boolean {
  if (!match) return false;
  if (board.some((b) => b.section === "pending" && !b.archived && exact(b) === exact(job))) return true;
  // On the board now: never twice. One that was removed can be brought back.
  return match.match === "same" ? !match.archived || !job.addAnyway : !job.confirmed;
}

async function add({ confirmed: _c, addAnyway: _a, ...job }: ImportJob): Promise<ImportResult["outcome"]> {
  try {
    await addJob("pending", normalizeForSection(job, "pending"));
    return "saved";
  } catch (err) {
    console.error("Import: could not save a job", err);
    return "failed";
  }
}

const cleaned = (job: ImportJob): ImportJob => ({ ...job, url: job.url && cleanJobUrl(job.url) });

export async function previewImport(jobs: ImportJob[]): Promise<ImportResult[]> {
  const board = await tracked();
  return jobs.map(cleaned).map((job) => ({ company: job.company, role: job.role, outcome: "new", match: matchOf(job, board) }));
}

async function save(jobs: ImportJob[]): Promise<ImportResult[]> {
  // The board as it was before this save: what is in one batch, the person has already sorted out.
  const board = await tracked();
  const results: ImportResult[] = [];
  // Each add goes to the front, so adding the last first keeps the order the person saw.
  for (const job of jobs.map(cleaned).reverse()) {
    const match = matchOf(job, board);
    const outcome = skips(job, match, board) ? "skipped" : await add(job);
    results.unshift({ company: job.company, role: job.role, outcome, match });
  }
  return results;
}

// One save at a time, so a second press sees what the first one wrote.
let queue: Promise<unknown> = Promise.resolve();

export function saveImport(jobs: ImportJob[]): Promise<ImportResult[]> {
  const run = queue.then(() => save(jobs));
  queue = run.catch(() => {});
  return run;
}
