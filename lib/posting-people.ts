// People a job posting itself names, and who it says the role reports to. No AI, and deliberately
// cautious. Job text is untrusted: it is only ever read for names, and shown as plain text.
import { normalizePersonName } from "@/lib/contacts";
import { NOT_A_NAME } from "@/lib/person-words";

export interface PostingJob {
  id?: string;
  company: string;
  role: string;
  url?: string;
  notes?: string;
}

export interface PostingPerson {
  name: string;
  title: string;
  reason: string;
  /** Only when the posting says so, or says the role reports to them. */
  hiringManager: boolean;
  jobId?: string;
  sourceUrl: string;
  sourceLabel: string;
}

export interface PostingFinds {
  people: PostingPerson[];
  reportsTo: string[];
}

type Kind = "contact" | "manager" | "reports";
interface Named { name: string; title: string; kind: Kind }

// Names and titles stay on one line, so a heading below can't be read as part of them.
const GAP = "[ \\t]+";
const WORD = "\\p{Lu}(?:['’]\\p{Lu})?\\p{Ll}+(?:\\p{Lu}\\p{Ll}+)?(?:-\\p{Lu}\\p{Ll}+)?";
const NAME = `(${WORD}(?:${GAP}(?:\\p{Lu}\\.|van|de|del|von))?(?:${GAP}${WORD}){1,2})(?![\\p{L}'’-])`;
const TITLE_AFTER = `(?:[ \\t]*(?:,[ \\t]*|\\([ \\t]*)([^,.;:()\\n]{2,60}))?`;
const ROLE_WORD = /\b(recruiter|talent|manager|director|head|vp|svp|evp|president|chief|lead|partner|officer|founder|ceo|cto|cpo|cdo|coo|cmo)\b/i;

const LABEL = "((?:[Ss]enior |[Ll]ead |[Tt]echnical )?(?:[Rr]ecruiter|[Tt]alent (?:[Aa]cquisition )?[Pp]artner)|[Hh]iring [Mm]anager)";
const LABELLED = new RegExp(`${LABEL}[ \\t]*(?::|[ \\t]is[ \\t])[ \\t]*${NAME}${TITLE_AFTER}`, "gu");
const RECRUITER = new RegExp(`\\brecruiter${GAP}${NAME}`, "gu");
const CONTACT = new RegExp(`\\b[Cc]ontact${GAP}${NAME}${TITLE_AFTER}`, "gu");
const REPORTS_NAMED = new RegExp(`\\b[Rr]eport(?:s|ing)?${GAP}(?:directly${GAP})?(?:to|into)${GAP}${NAME}${TITLE_AFTER}`, "gu");

function isName(name: string, company: string): boolean {
  const companyWords = new Set(normalizePersonName(company).split(" "));
  return normalizePersonName(name).split(" ").every((word) => !NOT_A_NAME.has(word) && !companyWords.has(word));
}

const trimTitle = (title: string | undefined): string =>
  (title ?? "").split(/\s+(?:who|at|on|for|with|and (?=\p{Ll}))\b/u)[0].trim();

function labelled(text: string): Named[] {
  return [...text.matchAll(LABELLED)].map(([, label, name, after]) => {
    const manager = /hiring/i.test(label);
    const title = trimTitle(after);
    const fallback = manager ? "Hiring manager" : label[0].toUpperCase() + label.slice(1);
    return { name, title: ROLE_WORD.test(title) ? title : fallback, kind: manager ? "manager" : "contact" };
  });
}

/** "Contact X" and "reports to X" only count when a job title follows the name. */
function titled(text: string, pattern: RegExp, kind: Kind): Named[] {
  return [...text.matchAll(pattern)].flatMap(([, name, after]) => {
    const title = trimTitle(after);
    return ROLE_WORD.test(title) ? [{ name, title, kind }] : [];
  });
}

function namedIn(job: PostingJob): Named[] {
  const text = job.notes ?? "";
  // Lowercase only: "Recruiter Name" in capitals is more often a heading.
  const recruiters = [...text.matchAll(RECRUITER)].map(([, name]): Named => ({ name, title: "Recruiter", kind: "contact" }));
  const found = [...labelled(text), ...recruiters, ...titled(text, CONTACT, "contact"), ...titled(text, REPORTS_NAMED, "reports")];
  return found.filter((person) => isName(person.name, job.company));
}

/** Matches words in any case without the "i" flag, which would also make \p{Lu} match lowercase. Turning
 * the flag off for part of a pattern, (?-i:...), is a syntax error in older browsers and Node 22. */
const anyCase = (words: string) => words.replace(/[a-z]/g, (letter) => `[${letter}${letter.toUpperCase()}]`);
const REPORT = `${anyCase("report")}(?:${anyCase("s|ing")})?${GAP}(?:${anyCase("directly")}${GAP})?(?:${anyCase("to|into")})${GAP}(?:(?:${anyCase("the|our|a|an")})${GAP})?`;
const SPLIT_TITLE = `(?:[esES]?${anyCase("vp")}|${anyCase("vice president|head|director")}),${GAP}(?=\\p{Lu})`;
const REPORTS_TITLE = new RegExp(`\\b${REPORT}((?:${SPLIT_TITLE})?[^.;:,()\\n]{2,80})`, "gu");
const TITLE_STOPS = anyCase("who|you|with|in|on|at|where|while|as|based|for|to|that|is|will|or|but");
const END_OF_TITLE = new RegExp(`\\s+(?:${TITLE_STOPS}|${anyCase("and")} (?=\\p{Ll}))\\b|\\s+[-–—|]`, "u");
const LEADS = "(?:vp|svp|evp|vice president|head|director|manager|lead|founder|president|chief(?: \\p{L}+){0,2} officer|ceo|cto|cpo|cdo|coo|cmo)";
const IS_TITLE = new RegExp(`^(?:(?:\\p{L}+ ){0,3}?)${LEADS}(?: (?:of|for) .+)?$`, "iu");
// "VP, Experience Design" and "VP Engineering" are how many postings write "VP of ...".
const SHORT_FORM = /^((?:[es]?vp|vice president)),? (?!of\b|for\b)(?=\p{Lu})|^(head|director), (?=\p{Lu})/iu;
const STANDS_ALONE = /^(?:vp|ceo|cto|cpo|cdo|coo|cmo|founder|president)$/i;

function cleanTitle(segment: string): string {
  const title = segment.split(END_OF_TITLE)[0].trim().replace(SHORT_FORM, "$1$2 of ");
  const words = title.split(/\s+/);
  if (words.length > 7 || /\bboard\b/i.test(title) || !IS_TITLE.test(title)) return "";
  if (words.length < 2 && !STANDS_ALONE.test(title)) return "";
  return title[0].toUpperCase() + title.slice(1);
}

function reportsToTitles(job: PostingJob): string[] {
  return [...(job.notes ?? "").matchAll(REPORTS_TITLE)].map((m) => cleanTitle(m[1])).filter(Boolean);
}

const isHttp = (url: string | undefined): url is string => /^https?:\/\//i.test(url ?? "");

function reasonFor(kind: Kind, role: string): string {
  if (kind === "reports") return `The posting for ${role} says you'd report to them`;
  if (kind === "manager") return `Named as hiring manager in the posting for ${role}`;
  return `Named in the posting for ${role}`;
}

function toPerson(job: PostingJob, { name, title, kind }: Named): PostingPerson {
  const url = isHttp(job.url) ? job.url : "";
  return {
    name, title, hiringManager: kind !== "contact", jobId: job.id,
    reason: reasonFor(kind, job.role), sourceUrl: url, sourceLabel: url ? "Job posting" : "",
  };
}

// A hiring manager entry says more than a plain one, and a real title more than a label.
const weight = (person: PostingPerson) => (person.hiringManager ? 2 : 0) + (/^(recruiter|hiring manager)$/i.test(person.title) ? 0 : 1);

function mergePeople(people: PostingPerson[]): PostingPerson[] {
  const byName = new Map<string, PostingPerson>();
  for (const person of people) {
    const key = normalizePersonName(person.name);
    const held = byName.get(key);
    if (!held || weight(person) > weight(held)) byName.set(key, person);
  }
  return [...byName.values()];
}

const unique = (titles: string[]) => [...new Map(titles.map((t) => [t.toLowerCase(), t])).values()];

export function companyPostingPeople(jobs: PostingJob[]): PostingFinds {
  const people = mergePeople(jobs.flatMap((job) => namedIn(job).map((named) => toPerson(job, named))));
  const managers = people.filter((p) => p.hiringManager && ROLE_WORD.test(p.title) && p.title !== "Hiring manager");
  const reportsTo = unique([...jobs.flatMap(reportsToTitles), ...managers.map((p) => p.title)]);
  return { people, reportsTo };
}

export const postingPeople = (job: PostingJob): PostingFinds => companyPostingPeople([job]);
