// The searches "Find jobs" runs. Saved `websearch_passes` win; otherwise they come from the
// target titles and location the setup wizard collected, so a new install has searches at once.
import type { AppConfig, PreferencesConfig, WebSearchPassConfig } from "@/lib/config";

export type ScrapeGroup = "remote" | "local";

export interface SearchPass {
  query: string;
  scrapeGroup: ScrapeGroup;
}

/** Each search costs the user API credits, so one run never goes past this many. */
export const MAX_SEARCH_PASSES = 6;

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

export function buildSearchPasses(config: AppConfig): SearchPass[] {
  const saved = savedPasses(config);
  const passes = saved.length > 0 ? saved : titlePasses(config.preferences);
  return passes.slice(0, MAX_SEARCH_PASSES);
}
