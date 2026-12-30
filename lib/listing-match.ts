// Is this listing one we already have? Pure and client-safe (no server imports), so the
// import screen can use the same rules as the agent API.

export interface MatchableListing {
  company: string;
  role: string;
  url?: string;
}

/** "possible" means a person should look: it is never a reason to drop a job. */
export type ListingMatch = "same" | "possible" | "different";

// Safe to drop on any site: none of these ever names a job.
const TRACKING_ANYWHERE = /^(utm_.*|gclid|fbclid|msclkid|mc_cid|mc_eid|_hsenc|_hsmi|gh_src|lever-source|lever-origin)$/i;

// Names like refId or eid can identify a job elsewhere, so they only count as tracking on these sites.
const TRACKING_BY_SITE: ReadonlyArray<[string, RegExp]> = [
  ["linkedin.com", /^(trackingid|refid|lipi|midtoken|midsig|trk|trkemail|eid|otptoken|licu|ebp|position|pagenum)$/i],
  ["indeed.com", /^(from|tk|advn|adid|xkcb|vjs|sjdu|xpse)$/i],
];

// The real address is hidden behind these, so changing them could only break them.
const REDIRECT_HOSTS = ["t.ladders.co", "email.lensa.com", "cts.indeed.com", "to.indeed.com"];

const onSite = (host: string, site: string) => host === site || host.endsWith(`.${site}`);

function parseWebUrl(url: string): URL | undefined {
  try {
    const parsed = new URL(url);
    return ["http:", "https:"].includes(parsed.protocol) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function isTracking(host: string, name: string): boolean {
  return TRACKING_ANYWHERE.test(name) || TRACKING_BY_SITE.some(([site, names]) => onSite(host, site) && names.test(name));
}

/** Filters the raw query text so the parameters that stay are not re-encoded. */
function withoutTracking(parsed: URL): string {
  const kept = parsed.search.slice(1).split("&").filter((part) => part && !isTracking(parsed.hostname, part.split("=")[0]));
  return kept.length ? `?${kept.join("&")}` : "";
}

/** The link without tracking codes. Anything that needs no change comes back exactly as given. */
export function cleanJobUrl(url: string): string {
  const parsed = parseWebUrl(url);
  if (!parsed || REDIRECT_HOSTS.includes(parsed.hostname)) return url;
  const email = onSite(parsed.hostname, "linkedin.com") ? /^\/comm\/jobs\/view\/([^/]+)\/?$/.exec(parsed.pathname) : null;
  const path = email ? `/jobs/view/${email[1]}` : parsed.pathname;
  const query = withoutTracking(parsed);
  if (path === parsed.pathname && query === parsed.search) return url;
  return `${parsed.origin}${path}${query}${parsed.hash}`;
}

/** For comparing only, never for saving: ignores http/https, "www." and a trailing slash. */
function urlKey(url: string): string {
  const cleaned = cleanJobUrl(url.trim());
  const parsed = parseWebUrl(cleaned);
  if (!parsed) return cleaned;
  const linkedIn = onSite(parsed.hostname, "linkedin.com") ? /^\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/.exec(parsed.pathname) : null;
  if (linkedIn) return `linkedin:${linkedIn[1]}`;
  return `${parsed.host.replace(/^www\./, "")}${parsed.pathname.replace(/\/+$/, "")}${parsed.search}${parsed.hash}`;
}

const SYNONYMS: Record<string, string> = { sr: "senior", jr: "junior" };
const FILLER = new Set(["of", "the"]);
const COMPANY_SUFFIXES = new Set(["inc", "incorporated", "llc", "ltd", "limited", "corp", "corporation"]);

function words(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .toLowerCase()
    .replace(/(?<![\p{L}\p{N}])(\p{L})\./gu, "$1") // L.L.C. reads as llc
    .replace(/['\u2019]/g, "")
    .replace(/&/g, " and ")
    .replace(/\+\+/g, " plusplus ")
    .replace(/#/g, " sharp ")
    .replace(/\.net\b/g, " dotnet")
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => SYNONYMS[word] ?? word);
}

/** Drops filler words, unless that would leave nothing. */
function meaningful(all: string[]): string[] {
  const kept = all.filter((word) => !FILLER.has(word));
  return kept.length ? kept : all;
}

function companyWords(name: string): string[] {
  const kept = meaningful(words(name));
  while (kept.length > 1 && COMPANY_SUFFIXES.has(kept[kept.length - 1])) kept.pop();
  return kept;
}

export interface ListingKeys {
  url: string;
  company: string;
  role: string;
  /** The role's words sorted, to notice "Design Director" and "Director of Design". */
  roleSet: string;
}

/** Work out once per listing when comparing many. */
export function listingKeys({ company, role, url }: MatchableListing): ListingKeys {
  const roleWords = meaningful(words(role));
  return {
    url: url?.trim() ? urlKey(url) : "",
    company: companyWords(company).join(" "),
    role: roleWords.join(" "),
    roleSet: [...roleWords].sort().join(" "),
  };
}

/** What made two listings match: the link, the tidied names, or only the role's words. */
export type MatchReason = "url" | "names" | "word-order";

export interface Comparison {
  match: ListingMatch;
  reason?: MatchReason;
}

export function compareKeys(a: ListingKeys, b: ListingKeys): Comparison {
  if (a.url && a.url === b.url) return { match: "same", reason: "url" };
  if (!a.company || !a.role || a.company !== b.company) return { match: "different" };
  // Two different links can be two openings with one title, so a person decides.
  if (a.role === b.role) return { match: a.url && b.url ? "possible" : "same", reason: "names" };
  return a.roleSet === b.roleSet ? { match: "possible", reason: "word-order" } : { match: "different" };
}

export function matchListings(a: MatchableListing, b: MatchableListing): ListingMatch {
  return compareKeys(listingKeys(a), listingKeys(b)).match;
}

/** A listing already tracked, with its keys worked out. */
export interface KeyedListing {
  keys: ListingKeys;
  archived?: boolean;
}

export interface Match<T> {
  match: Exclude<ListingMatch, "different">;
  reason: MatchReason;
  found: T;
}

// A shared title is better evidence than shared words.
const REASON_STRENGTH: Record<MatchReason, number> = { url: 2, names: 1, "word-order": 0 };

const rankOf = ({ match, reason }: Pick<Match<unknown>, "match" | "reason">, archived = false) =>
  (match === "same" ? 8 : 0) + REASON_STRENGTH[reason] * 2 + (archived ? 0 : 1);

/**
 * The closest tracked listing: "same" before "possible", names before word order, then
 * one on the board before an archived one. Ties keep the earliest.
 */
export function bestMatch<T extends KeyedListing>(candidate: MatchableListing, tracked: readonly T[]): Match<T> | undefined {
  const keys = listingKeys(candidate);
  let best: Match<T> | undefined;
  for (const found of tracked) {
    const { match, reason } = compareKeys(keys, found.keys);
    if (match === "different" || !reason) continue;
    if (!best || rankOf({ match, reason }, found.archived) > rankOf(best, best.found.archived)) best = { match, reason, found };
  }
  return best;
}
