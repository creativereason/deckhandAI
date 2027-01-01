// Which LinkedIn company a search is limited to. Pure and client-safe: this only reads the text of a
// link the person pasted and builds links they open themselves. Deckhand never fetches LinkedIn.
import { linkedInSearchUrl } from "@/lib/contacts";

/** A company's number ("109880430") or its page name ("harborline"). */
export type LinkedInCompany = string;

/** "Acme (undisclosed client)" is a note about the job, not part of the name. */
export const plainName = (company: string) => company.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim() || company.trim();

const COMPANY = /^[\p{L}\p{N}][\p{L}\p{N}_.&'’-]{0,99}$/u;
export const isCompanyNumber = (company: LinkedInCompany) => /^\d+$/.test(company);

function linkedInUrl(link: string): URL | null {
  try {
    const url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
    return url.hostname === "linkedin.com" || url.hostname.endsWith(".linkedin.com") ? url : null;
  } catch {
    return null;
  }
}

/** A search filtered to several companies doesn't say which one is meant, so it counts as none. */
function filteredCompany(url: URL): string | null {
  const numbers = url.searchParams.get("currentCompany")?.match(/\d+/g) ?? [];
  return numbers.length === 1 ? numbers[0] : null;
}

function pageName(url: URL): string | null {
  const [kind, name] = url.pathname.split("/").filter(Boolean);
  if (kind !== "company" || !name) return null;
  try {
    return decodeURIComponent(name).toLowerCase();
  } catch {
    return null;
  }
}

/** Reads a company page link, or a people search filtered to one company. */
export function parseLinkedInCompany(link: string): LinkedInCompany | null {
  const url = linkedInUrl(link.trim());
  const company = url && (filteredCompany(url) ?? pageName(url));
  return company && COMPANY.test(company) ? company : null;
}

export const linkedInCompanyPage = (company: LinkedInCompany): string =>
  `https://www.linkedin.com/company/${encodeURIComponent(company)}/`;

export interface PeopleSearch {
  label: string;
  /** Plain words. Empty means everyone at the company. */
  words: string;
  /** The same search with OR and quotes, for LinkedIn's main search with its company filter. */
  exact?: string;
}

export type Closeness = "connections" | "introductions";
const NETWORK: Record<Closeness, string> = { connections: "F", introductions: "S" };

const listParam = (name: string, value: string) => `${name}=${encodeURIComponent(JSON.stringify([value]))}`;

/**
 * People the person knows, or could be introduced to. The company page's own People tab can't filter by
 * connection, so without the company's number this fills in LinkedIn's Company text filter, which
 * matches where people work now. LinkedIn drops that one when the person changes filters afterwards.
 */
export function networkSearchUrl(closeness: Closeness, companyName: string, company: LinkedInCompany | null): string {
  const where = company && isCompanyNumber(company)
    ? listParam("currentCompany", company)
    : `company=${encodeURIComponent(plainName(companyName).replace(/"/g, ""))}`;
  return `https://www.linkedin.com/search/results/people/?${where}&${listParam("network", NETWORK[closeness])}&origin=FACETED_SEARCH`;
}

/** Limited to the saved company when there is one, else the company's name as a keyword. */
export function peopleSearchUrl({ words, exact }: PeopleSearch, companyName: string, company: LinkedInCompany | null): string {
  if (!company) return linkedInSearchUrl(words, companyName);
  if (!isCompanyNumber(company)) return `${linkedInCompanyPage(company)}people/${words ? `?keywords=${encodeURIComponent(words)}` : ""}`;
  const filter = `${listParam("currentCompany", company)}&origin=FACETED_SEARCH`;
  const keywords = exact ?? words;
  return `https://www.linkedin.com/search/results/people/?${keywords ? `keywords=${encodeURIComponent(keywords)}&` : ""}${filter}`;
}
