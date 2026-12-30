// Whether the setup wizard can offer to run a first job search, and what that run would cost.
// Client-safe: it only reads the config the wizard is about to save, the key state and capabilities.
import type { AppConfig } from "@/lib/config";
import { SEARCHES_PER_QUERY } from "@/lib/anthropic-web-search";
import { buildSearchPasses } from "@/lib/job-search-queries";
import { chooseSearchSource, type SearchSource } from "@/lib/search-source";
import { FIND_JOBS_HREF } from "@/lib/board-view";

export interface FirstSearchOffer {
  source: SearchSource;
  /** Requests Deckhand makes, one per query. */
  searches: number;
  /** The most web searches the run can use. Anthropic bills these; Brave counts them on its plan. */
  maxWebSearches: number;
}

const KEYLESS_PROVIDERS = ["ollama", "custom"];

/** Null when this setup can't search yet: no key, no search source or no target titles. */
export function firstSearchOffer(config: AppConfig, opts: { hasKey: boolean; braveSearch: boolean }): FirstSearchOffer | null {
  const provider = config.ai?.provider ?? "anthropic";
  if (!opts.hasKey && !KEYLESS_PROVIDERS.includes(provider)) return null;
  const source = chooseSearchSource({ provider, braveSearch: opts.braveSearch, preferred: config.search_source });
  const searches = buildSearchPasses(config).length;
  if (!source || searches === 0) return null;
  const perQuery = source === "anthropic" ? SEARCHES_PER_QUERY : 1;
  return { source, searches, maxWebSearches: searches * perQuery };
}

/** The address that tells the Find jobs tab to start the run the person said yes to. */
export const FIRST_SEARCH_PATH = `${FIND_JOBS_HREF}&run=first`;
