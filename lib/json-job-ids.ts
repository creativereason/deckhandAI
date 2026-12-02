// Ids for the JSON backend. Jobs written by hand, by scripts or before this existed have
// none, so one is derived from the job's contents: the same file gives the same ids on
// every read, nothing has to be written to read, and the next change stores them.
import { createHash } from "node:crypto";
import type { JobSection, JobsData } from "@/lib/jobs";
import { SECTIONS } from "@/lib/jobs-mapping";

type Job = Record<string, unknown>;

/** A hash shaped like a UUID, so these ids are valid wherever a row id is expected. */
function uuidFrom(text: string): string {
  const hex = createHash("sha256").update(text).digest("hex");
  const variant = ((parseInt(hex[16], 16) & 3) | 8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function derivedId(section: JobSection, job: Job, taken: Set<string>): string {
  const { id: _replaced, ...content } = job;
  const base = JSON.stringify([section, content]);
  let copy = 0;
  let id = uuidFrom(`${base}#${copy}`);
  while (taken.has(id)) id = uuidFrom(`${base}#${++copy}`);
  return id;
}

function storedIds(board: JobsData): Set<string> {
  const all = SECTIONS.flatMap((section) => board[section] as unknown as Job[]);
  return new Set(all.map((job) => job.id).filter((id): id is string => typeof id === "string" && id !== ""));
}

/** The board with a unique id on every job. Stored ids are kept; the first holder of a copied one keeps it. */
export function withJobIds(board: JobsData): JobsData {
  const taken = storedIds(board);
  const claimed = new Set<string>();
  const identify = (section: JobSection) => (job: Job): Job => {
    const stored = typeof job.id === "string" ? job.id : "";
    const id = stored && !claimed.has(stored) ? stored : derivedId(section, job, taken);
    taken.add(id);
    claimed.add(id);
    return { ...job, id };
  };
  const sections = SECTIONS.map((section) => [section, (board[section] as unknown as Job[]).map(identify(section))]);
  return { ...board, ...Object.fromEntries(sections) } as JobsData;
}
