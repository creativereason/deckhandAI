// The searches "Find jobs" runs. Saved `websearch_passes` win; otherwise they come from the
// target titles and location the setup wizard collected, so a new install has searches at once.
// Watched companies from Find jobs join them, a few per run, each kept on its careers site. One
// whose link names a public job board is checked there for free instead (lib/watch-check.ts).
import { boardFromUrl } from "@/lib/company-boards";
import type { AppConfig, PreferencesConfig, SearchCompanyConfig, WebSearchPassConfig } from "@/lib/config";

export type ScrapeGroup = "remote" | "local";

export interface SearchPass {
  query: string;
  scrapeGroup: ScrapeGroup;
  /** Set on a watched company's search. */
  company?: string;
  /** The careers site a company search stays on. */
  domain?: string;
}

/** Each search costs the user API credits, so one run never goes past this many. */
export const MAX_SEARCH_PASSES = 6;
/** Company searches per run while title searches still need room; a long list rotates by day. */
export const COMPANIES_PER_RUN = 3;
const TITLES_PER_COMPANY_QUERY = 3;

function savedPass(entry: WebSearchPassConfig): SearchPass | undefined {
  const query = typeof entry?.query === "string" ? entry.query.trim() : "";
  if (!query) return undefined;
  return { query, scrapeGroup: entry.scrapeGroup === "local" ? "local" : "remote" };
}

function savedPasses(config: AppConfig): SearchPass[] {
  const groups = Object.values(config.websearch_passes ?? {}).filter(Array.isArray);
  return groups.flat().map(savedPass).filter((pass): pass is SearchPass => !!pass);
}

function hubLabel(prefs: PreferencesConfig): string {
  const { hub_city, hub_state } = prefs.locations ?? {};
  return [hub_city?.trim(), hub_state?.trim()].filter(Boolean).join(", ");
}

function passesForTitle(title: string, prefs: PreferencesConfig): SearchPass[] {
  const passes: SearchPass[] = [];
  const hub = hubLabel(prefs);
  if (prefs.locations?.remote !== false) passes.push({ query: `"${title}" job opening remote`, scrapeGroup: "remote" });
  if (hub) passes.push({ query: `"${title}" job opening "${hub}"`, scrapeGroup: "local" });
  return passes;
}

function titlePasses(prefs: PreferencesConfig = {}): SearchPass[] {
  const titles = (prefs.titles ?? []).map((t) => t.trim()).filter(Boolean);
  return titles.flatMap((title) => passesForTitle(title, prefs));
}

/** The host a careers page lives on, without www, or undefined when the URL can't be read. */
export function careersDomain(url = ""): string | undefined {
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  try {
    const { hostname } = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    return hostname.includes(".") ? hostname.toLowerCase().replace(/^www\./, "") : undefined;
  } catch {
    return undefined;
  }
}

function titleClause(prefs: PreferencesConfig = {}): string {
  const titles = (prefs.titles ?? []).map((t) => t.trim()).filter(Boolean).slice(0, TITLES_PER_COMPANY_QUERY);
  return titles.length > 0 ? `${titles.map((t) => `"${t}"`).join(" OR ")} jobs` : "job openings";
}

function companyPass(entry: SearchCompanyConfig, clause: string): SearchPass | undefined {
  const company = typeof entry?.company === "string" ? entry.company.trim() : "";
  if (!company || boardFromUrl(entry.careers_url)) return undefined;
  const domain = careersDomain(typeof entry.careers_url === "string" ? entry.careers_url : "");
  return { query: `${clause} at ${company}`, scrapeGroup: "remote", company, ...(domain ? { domain } : {}) };
}

function companyPasses(config: AppConfig): SearchPass[] {
  const clause = titleClause(config.preferences);
  const list = Array.isArray(config.search_companies) ? config.search_companies : [];
  return list.map((entry) => companyPass(entry, clause)).filter((pass): pass is SearchPass => !!pass);
}

/** `count` companies starting where the previous day's run stopped, wrapping round the list. */
function rotate<T>(items: T[], count: number, day: number): T[] {
  const start = (day * count) % items.length;
  return Array.from({ length: count }, (_, i) => items[(start + i) % items.length]);
}

const utcDay = () => Math.floor(Date.now() / 86_400_000);

export function buildSearchPasses(config: AppConfig, day: number = utcDay()): SearchPass[] {
  const saved = savedPasses(config);
  const base = saved.length > 0 ? saved : titlePasses(config.preferences);
  const companies = companyPasses(config);
  const reserved = Math.min(companies.length, base.length > 0 ? COMPANIES_PER_RUN : MAX_SEARCH_PASSES);
  const baseCount = Math.min(base.length, MAX_SEARCH_PASSES - reserved);
  const companyCount = Math.min(companies.length, MAX_SEARCH_PASSES - baseCount);
  const picked = companyCount > 0 ? rotate(companies, companyCount, day) : [];
  return [...base.slice(0, baseCount), ...picked];
}
