// What a month of weekday searches might cost, from the person's own Find jobs runs. Pure.
import { costOf, type PriceBook } from "@/lib/ai-prices";
import type { SearchSource } from "@/lib/search-source";
import type { StoredUsage } from "@/lib/usage";

const WEEKDAYS_PER_MONTH = 22;
/** Fewer than this says too little about what a search costs. */
const MIN_RUNS = 3;

export interface EstimateInput {
  records: StoredUsage[];
  book: PriceBook;
  provider: string;
  model: string;
  source: SearchSource | null;
  /** Searches each morning. One search is one usage run (lib/job-search.ts runPass). */
  passes: number;
}

/** The AI cost of each Find jobs run whose requests could all be priced. */
function runCosts(records: StoredUsage[], book: PriceBook): number[] {
  const runs = new Map<string, number | null>();
  for (const record of records.filter((r) => r.feature === "find-jobs")) {
    const before = runs.has(record.runId) ? runs.get(record.runId)! : 0;
    // Brave's request carries no tokens; its fee is added once per search below.
    const usd = record.searchService === "brave" ? 0 : (costOf(record, book)?.usd ?? null);
    runs.set(record.runId, before === null || usd === null ? null : before + usd);
  }
  return [...runs.values()].filter((usd): usd is number => usd !== null);
}

/** null when there's too little to go on: no amount is better than a made-up one. */
export function monthlyDailySearchUsd({ records, book, provider, model, source, passes }: EstimateInput): number | null {
  const costs = runCosts(records, book);
  if (passes === 0 || costs.length < MIN_RUNS || !book.price(provider, model)) return null;
  const average = costs.reduce((total, usd) => total + usd, 0) / costs.length;
  const brave = source === "brave" ? book.searchPrice("brave").per1000 / 1000 : 0;
  return (average + brave) * passes * WEEKDAYS_PER_MONTH;
}
