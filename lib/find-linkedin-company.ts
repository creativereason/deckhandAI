// Finds a company's LinkedIn page with one Brave search and no AI. It reads only the search results:
// Deckhand never opens LinkedIn. The person picks the page, since companies share names.
import { normalizeCompany } from "@/lib/company-history";
import { plainSummary } from "@/lib/company-boards-parse";
import { parseLinkedInCompany, type LinkedInCompany } from "@/lib/linkedin-company";
import type { WebSearchOutcome } from "@/lib/web-search";

export interface CompanyCandidate {
  linkedIn: LinkedInCompany;
  name: string;
  about: string;
}

type SearchResult = Extract<WebSearchOutcome, { results: unknown }>["results"][number];

const MAX_CANDIDATES = 4;
const ABOUT_LIMIT = 200;

/** "Forsyth Barnes (undisclosed client)" is a note about the job, not part of the name. */
const plainName = (company: string) => company.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim() || company.trim();

export const companyPageQuery = (company: string): string => `${plainName(company)} site:linkedin.com/company`;

function toCandidate({ title, url, snippet }: SearchResult): CompanyCandidate | null {
  const linkedIn = parseLinkedInCompany(url);
  // "Acme Health | LinkedIn", or "Acme Health: Jobs | LinkedIn" for a page inside the company's.
  const name = plainSummary(title).split(/\s+\|\s+|:\s/)[0].trim();
  // LinkedIn's sign-in page stands in for some results, and doesn't say whose page it is.
  if (!linkedIn || !name || /^linkedin\b/i.test(name)) return null;
  const about = plainSummary(snippet).replace(/\s+/g, " ");
  return { linkedIn, name, about: about.length > ABOUT_LIMIT ? `${about.slice(0, ABOUT_LIMIT).trimEnd()}…` : about };
}

/** Pages that share the name's first word, exact names first, one per company. */
export function companyCandidates(company: string, results: SearchResult[]): CompanyCandidate[] {
  const wanted = normalizeCompany(plainName(company));
  const firstWord = wanted.split(" ")[0];
  const pages = new Map<LinkedInCompany, CompanyCandidate>();
  for (const found of results.map(toCandidate)) {
    if (found && !pages.has(found.linkedIn) && normalizeCompany(found.name).split(" ").includes(firstWord)) pages.set(found.linkedIn, found);
  }
  const isExact = (page: CompanyCandidate) => normalizeCompany(page.name) === wanted;
  const all = [...pages.values()];
  return [...all.filter(isExact), ...all.filter((page) => !isExact(page))].slice(0, MAX_CANDIDATES);
}
