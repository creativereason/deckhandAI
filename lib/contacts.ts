// Contacts: people at a company the person may write to. They belong to the company, not to one job.
// Pure and client-safe. Deckhand never fetches LinkedIn and never guesses an address or profile.
import { normalizeCompany } from "@/lib/company-history";

export type ContactOrigin = "you" | "posting" | "search";

export interface ContactFields {
  name: string;
  title: string;
  link: string;
  note: string;
  /** Why they are listed, for people found rather than typed in. */
  reason: string;
  sourceUrl: string;
  sourceLabel: string;
  origin: ContactOrigin;
  /** The job they were found through. */
  jobId: string | null;
  /** YYYY-MM-DD */
  messagedOn: string | null;
}

export interface NewContact extends ContactFields {
  companyKey: string;
  company: string;
  /** Kept when a removed contact is put back. */
  createdAt?: string;
}

export interface Contact extends NewContact {
  id: string;
  createdAt: string;
}

export interface Identity {
  companyKey: string;
  name: string;
  title: string;
  link: string;
}

export type MatchKind = "same" | "possible";

/** The company's key. A name made only of suffixes ("Company") still needs one. */
export function contactCompanyKey(company: string): string {
  return normalizeCompany(company) || company.toLowerCase().replace(/\s+/g, " ").trim();
}

export function normalizePersonName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function parseUrl(link: string): URL | null {
  const text = link.trim();
  if (!text) return null;
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
}

function hostOf(url: URL): string {
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  return host === "linkedin.com" || host.endsWith(".linkedin.com") ? "linkedin.com" : host;
}

export function normalizeLink(link: string): string {
  const url = parseUrl(link);
  if (!url) return link.trim().toLowerCase();
  const host = hostOf(url);
  const path = url.pathname.replace(/\/+$/, "");
  return `${host}${host === "linkedin.com" ? path.toLowerCase() : path}`;
}

function matchOne(candidate: Identity, other: Identity): MatchKind | null {
  if (candidate.companyKey !== other.companyKey) return null;
  const [link, otherLink] = [normalizeLink(candidate.link), normalizeLink(other.link)];
  const sameName = normalizePersonName(candidate.name) === normalizePersonName(other.name);
  // A profile is one person's. A team page can list many, so there the name has to match too.
  if (link && link === otherLink && (sameName || isLinkedInProfile(candidate.link))) return "same";
  if (!sameName) return null;
  const sameTitle = normalizePersonName(candidate.title) === normalizePersonName(other.title);
  return sameTitle && !(link && otherLink) ? "same" : "possible";
}

export interface Match<T> {
  kind: MatchKind;
  contact: T;
}

/** The closest contact already saved: a "same" one wins over a "possible" one. */
export function findMatch<T extends Identity>(candidate: Identity, existing: T[]): Match<T> | null {
  const matches = existing.flatMap((contact) => {
    const kind = matchOne(candidate, contact);
    return kind ? [{ kind, contact }] : [];
  });
  return matches.find((match) => match.kind === "same") ?? matches[0] ?? null;
}

export const matchContact = (candidate: Identity, existing: Identity[]): MatchKind | null =>
  findMatch(candidate, existing)?.kind ?? null;

export function linkedInSearchUrl(words: string, company: string): string {
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${words} ${company}`.trim())}`;
}

export function isLinkedInProfile(link: string): boolean {
  const url = parseUrl(link);
  return !!url && /^https?:$/.test(url.protocol) && hostOf(url) === "linkedin.com" && url.pathname.startsWith("/in/");
}

/** Where a person's LinkedIn button goes: their own profile, else a search the person runs signed in. */
export function linkedInHref(person: { name: string; link: string }, company: string): string {
  return isLinkedInProfile(person.link) ? person.link : linkedInSearchUrl(person.name, company);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Dec 29" for a YYYY-MM-DD value, read as written so no timezone can move it. */
export function formatDay(day: string, today: string): string {
  const [year, month, date] = day.split("-").map(Number);
  const text = `${MONTHS[month - 1]} ${date}`;
  return day.slice(0, 4) === today.slice(0, 4) ? text : `${text}, ${year}`;
}

/** A moment as the person's own YYYY-MM-DD. */
export function localDay(at: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}
