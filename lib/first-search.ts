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
  /** The web searches the run can use, as billed. A ceiling except with Grok, which limits rounds. */
  maxWebSearches: number;
}

const KEYLESS_PROVIDERS = ["ollama", "custom"];

/** Null when this setup can't search yet: no key, no search source or no target titles. */
export function firstSearchOffer(config: AppConfig, opts: { hasKey: boolean; braveSearch: boolean }): FirstSearchOffer | null {
  const provider = config.ai?.provider ?? "anthropic";
  if (!opts.hasKey && !KEYLESS_PROVIDERS.includes(provider)) return null;
  const source = chooseSearchSource({
    provider, model: config.ai?.model, baseUrl: config.ai?.base_url, braveSearch: opts.braveSearch, preferred: config.search_source,
  });
  const searches = buildSearchPasses(config).length;
  if (!source || searches === 0) return null;
  const perQuery = source === "brave" ? 1 : SEARCHES_PER_QUERY;
  return { source, searches, maxWebSearches: searches * perQuery };
}

/** The address that tells the Find jobs tab to start the run the person said yes to. */
export const FIRST_SEARCH_PATH = `${FIND_JOBS_HREF}&run=first`;
