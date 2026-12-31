// The jobs on the board at one company, for the postings to read and the "shows on N jobs" note.
import { contactCompanyKey } from "@/lib/contacts";
import type { JobsData } from "@/lib/jobs";
import type { PostingJob } from "@/lib/posting-people";

// The inbox isn't on the board yet.
const ON_BOARD = ["applied", "prospect", "local", "staffing", "passed"] as const;

/** The job being viewed comes first, even when it is still in the inbox. */
export function companyJobs(board: JobsData, current: PostingJob): PostingJob[] {
  const key = contactCompanyKey(current.company);
  const others = ON_BOARD.flatMap((section) => (board[section] ?? []) as PostingJob[])
    .filter((job) => contactCompanyKey(job.company) === key && !(current.id ? job.id === current.id : job.role === current.role));
  return [current, ...others].map(({ id, company, role, url, notes }) => ({ id, company, role, url, notes }));
}
