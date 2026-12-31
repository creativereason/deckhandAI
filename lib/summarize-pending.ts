// Server-only: fills in the summary of bot-added jobs that have none. Same rule as the Bots
// page count (isDone.summary), so the button and the number agree.
import { isDone } from "@/lib/agent-work";
import type { PendingJob } from "@/lib/jobs";
import { patchJobs, readJobs } from "@/lib/jobs-repository";
import { generateAiSummary } from "@/lib/job-summary-server";
import { fetchJdText } from "@/lib/score";

export interface SummarizeResult {
  summarized: number;
  failed: number;
  unreadable: number;
}

const BATCH_SIZE = 3;
/** Shorter than this is an empty JavaScript page, not a job description. */
const MIN_PAGE_TEXT = 200;

type Source = { notes: string } | { jdText: string };
type Outcome =
  | { kind: "saved"; job: PendingJob; aiSummary: string }
  | { kind: "failed" }
  | { kind: "unreadable" };

const hasSummary = (job: PendingJob) => isDone.summary({ ...job });

async function waitingJobs(): Promise<PendingJob[]> {
  return ((await readJobs()).pending ?? []).filter((job) => !hasSummary(job));
}

async function sourceFor(job: PendingJob): Promise<Source | undefined> {
  // Stored jobs can lack notes altogether, whatever the type says.
  const notes = job.notes ?? "";
  if (notes.trim() !== "") return { notes };
  if (!job.url) return undefined;
  const text = await fetchJdText(job.url);
  return text.trim().length >= MIN_PAGE_TEXT ? { jdText: text } : undefined;
}

async function summarizeOne(job: PendingJob): Promise<Outcome> {
  try {
    const source = await sourceFor(job);
    if (!source) return { kind: "unreadable" };
    const aiSummary = (await generateAiSummary({ company: job.company, role: job.role, salary: job.salary, ...source }, { asked: true })).trim();
    return aiSummary ? { kind: "saved", job, aiSummary } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

/** Writes only aiSummary, and only for jobs still waiting: a bot or the person may have got there first. */
async function saveBatch(saved: Extract<Outcome, { kind: "saved" }>[]): Promise<number> {
  if (saved.length === 0) return 0;
  const stillWaiting = new Set((await waitingJobs()).map((job) => job.id));
  const patches = saved
    .filter(({ job }) => job.id !== undefined && stillWaiting.has(job.id))
    .map(({ job, aiSummary }) => ({
      target: { id: job.id, section: "pending" as const, company: job.company, role: job.role },
      updates: { aiSummary },
    }));
  if (patches.length === 0) return 0;
  return (await patchJobs(patches)).updated;
}

const countOf = (outcomes: Outcome[], kind: Outcome["kind"]) => outcomes.filter((o) => o.kind === kind).length;
const savedOf = (outcomes: Outcome[]) => outcomes.filter((o): o is Extract<Outcome, { kind: "saved" }> => o.kind === "saved");

/** Batches run one after another, and each batch is saved before the next starts. */
export async function summarizePendingJobs(): Promise<SummarizeResult> {
  const waiting = await waitingJobs();
  const totals: SummarizeResult = { summarized: 0, failed: 0, unreadable: 0 };
  for (let i = 0; i < waiting.length; i += BATCH_SIZE) {
    const outcomes = await Promise.all(waiting.slice(i, i + BATCH_SIZE).map(summarizeOne));
    totals.failed += countOf(outcomes, "failed");
    totals.unreadable += countOf(outcomes, "unreadable");
    totals.summarized += await saveBatch(savedOf(outcomes));
  }
  return totals;
}
