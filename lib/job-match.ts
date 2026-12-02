// Which job a reference means. An id names one job, and when the reference also gives a
// section the job must still be there, so a stale caller cannot change a job that has
// moved on. A name (section + company + role) is only good when one job answers to it: picking the first of several silently changes the
// wrong job (issue #3), so that is refused and the caller is told the candidates.
import type { JobSection } from "@/lib/jobs";

/** Identify a job by id, or by section + company + role for callers that predate ids. */
export interface JobRef {
  id?: string;
  section?: JobSection;
  company?: string;
  role?: string;
}

export interface Identified {
  id?: string;
  section: JobSection;
  company: string;
  role: string;
  url?: string | null;
  salary?: string | null;
}

export type JobCandidate = Required<Pick<Identified, "id" | "section" | "company" | "role">> & { url: string; salary: string };

function toCandidate({ id, section, company, role, url, salary }: Identified): JobCandidate {
  return { id: id ?? "", section, company, role, url: url ?? "", salary: salary ?? "" };
}

export class AmbiguousJobError extends Error {
  readonly matches: JobCandidate[];

  constructor(matches: Identified[]) {
    super(`${matches.length} jobs match ${matches[0].company} / ${matches[0].role}. Name one by id.`);
    this.name = "AmbiguousJobError";
    this.matches = matches.map(toCandidate);
  }
}

function answersTo(job: Identified, ref: JobRef): boolean {
  if (ref.id) return job.id === ref.id && (!ref.section || job.section === ref.section);
  return job.section === ref.section && job.company === ref.company && job.role === ref.role;
}

/** The one job the reference means, undefined when there is none. Throws when there are several. */
export function findOne<T extends Identified>(jobs: T[], ref: JobRef): T | undefined {
  const matches = jobs.filter((job) => answersTo(job, ref));
  if (matches.length > 1) throw new AmbiguousJobError(matches);
  return matches[0];
}
