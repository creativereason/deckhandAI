// The People view on the Board: every company with a prospect or an open application, and the
// person's contacts there. Pure and client-safe.
import { contactCompanyKey, normalizePersonName, type Contact } from "@/lib/contacts";
import type { AppliedJob, JobFit, JobsData, JobStatus, ProspectJob } from "@/lib/jobs";
import type { PostingJob } from "@/lib/posting-people";

export type PeopleFilter = "all" | "none" | "not-messaged";

export interface BoardCompany {
  key: string;
  company: string;
  /** Open jobs there, furthest along first. The first one stands for the company. */
  jobs: PostingJob[];
  contacts: Contact[];
}

const STAGES: JobStatus[] = ["offer", "interview", "screening", "applied"];
const FITS: JobFit[] = ["strong", "good", "caution", "weak"];

interface OpenJob { job: PostingJob; order: number }

const placeIn = <T>(list: T[], value: T | undefined) => {
  const at = value === undefined ? -1 : list.indexOf(value);
  return at < 0 ? list.length : at;
};

// An application with a status the board doesn't know is still open, just after the ones it does.
const fromApplied = (job: AppliedJob): OpenJob => ({ job, order: placeIn(STAGES, job.status) });
const fromProspect = (job: ProspectJob): OpenJob => ({ job, order: STAGES.length + 1 + placeIn(FITS, job.fit) });

function openJobs(board: JobsData): OpenJob[] {
  const prospects = [...board.prospect, ...(board.local ?? []), ...(board.staffing ?? [])];
  return [...board.applied.filter((job) => job.status !== "declined").map(fromApplied), ...prospects.map(fromProspect)]
    .filter(({ job }) => job.company.trim())
    .sort((a, b) => a.order - b.order);
}

/** The company whose job is furthest along comes first, then by name. */
export function boardCompanies(board: JobsData): Omit<BoardCompany, "contacts">[] {
  const byKey = new Map<string, { company: string; order: number; jobs: PostingJob[] }>();
  for (const { job, order } of openJobs(board)) {
    const key = contactCompanyKey(job.company);
    const held = byKey.get(key);
    if (held) held.jobs.push(job);
    else byKey.set(key, { company: job.company, order, jobs: [job] });
  }
  return [...byKey]
    .sort(([, a], [, b]) => a.order - b.order || a.company.localeCompare(b.company))
    .map(([key, { company, jobs }]) => ({ key, company, jobs }));
}

export function withContacts(companies: Omit<BoardCompany, "contacts">[], contacts: Contact[]): BoardCompany[] {
  const byKey = Map.groupBy(contacts, (contact) => contact.companyKey);
  return companies.map((company) => ({ ...company, contacts: byKey.get(company.key) ?? [] }));
}

export const notMessaged = ({ contacts }: BoardCompany): number => contacts.filter((contact) => !contact.messagedOn).length;

export function passesFilter(company: BoardCompany, filter: PeopleFilter): boolean {
  if (filter === "none") return company.contacts.length === 0;
  return filter === "all" || notMessaged(company) > 0;
}

/** Matches a company, one of its open roles, or anyone there by name or title. */
export function matchesSearch({ company, jobs, contacts }: BoardCompany, search: string): boolean {
  const wanted = normalizePersonName(search);
  const texts = [company, ...jobs.map((job) => job.role), ...contacts.flatMap(({ name, title }) => [name, title])];
  return !wanted || texts.some((text) => normalizePersonName(text).includes(wanted));
}

const NAMED = 3;

/** "Priya Raman, Senior Recruiter · Jonah Feld", and how many more. */
export function contactsLine(contacts: Contact[]): string {
  if (!contacts.length) return "No contacts yet";
  const named = contacts.slice(0, NAMED).map(({ name, title }) => [name, title].filter(Boolean).join(", "));
  const more = contacts.length - named.length;
  return [...named, ...(more ? [`${more} more`] : [])].join(" · ");
}

export function rolesLine(jobs: PostingJob[]): string {
  const [first, ...rest] = jobs;
  return rest.length ? `${first.role}, and ${rest.length} more` : first.role;
}
