// Pure sums over usage records: this month by feature, a monthly estimate from the person's own use,
// and what the same use would cost on each listed model. The provider's bill is the real number.
import { costOf, tokenCost, type ModelPrice, type PriceBook } from "@/lib/ai-prices";
import { catalogProviders, defaultModelFor, modelsFor, type CatalogModel } from "@/lib/ai-models";
import { ownSearch } from "@/lib/search-source";
import { AI_FEATURES, type AiFeature, type StoredUsage } from "@/lib/usage";

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 30;

export interface FeatureTotals {
  feature: AiFeature;
  runs: number;
  /** AI requests. Brave searches are counted in braveSearches. */
  calls: number;
  inputTokens: number;
  outputTokens: number;
  /** Web searches the AI provider ran itself, included in costUsd. */
  webSearches: number;
  /** Counted only. The fee is monthly, so no share of it is guessed per feature. */
  braveSearches: number;
  /** AI cost of the requests that could be priced, without Brave. null when none could. */
  costUsd: number | null;
  unpricedCalls: number;
  unknownUsageCalls: number;
}

export interface MonthSummary { since: string; features: FeatureTotals[]; costUsd: number | null; unpricedCalls: number }

/**
 * Brave searches this calendar month against the monthly free credit. The credit covers the whole
 * Brave account, so searches made elsewhere with the same key (scripts, other apps) aren't seen
 * here: `thisAppOnly` is always true, and the real free amount left may be smaller.
 */
export interface BraveMonth {
  searches: number;
  freeSearches: number;
  freeUsed: number;
  costBeyondCreditUsd: number;
  thisAppOnly: true;
  note: string;
  source: string;
  checkedOn: string;
}

export interface FeatureEstimate {
  feature: AiFeature;
  runsPerMonth: number;
  avgCostPerRunUsd: number | null;
  monthlyUsd: number | null;
}

export interface MonthlyEstimate {
  basedOnDays: number;
  features: FeatureEstimate[];
  /** AI cost. Brave is apart, in `brave`. */
  monthlyUsd: number | null;
  /** True when some features couldn't be priced, so the total is low. */
  partial: boolean;
  brave: { searchesPerMonth: number; costBeyondCreditUsd: number };
}

export interface ModelCost {
  provider: string;
  model: string;
  label: string;
  recommended: boolean;
  freeTier: boolean;
  /** The calls every model can run, so these numbers compare like with like. */
  costUsd: number | null;
  /** The calls that used the AI's own web search, fees included. null for models that can't run them. */
  webSearchCostUsd: number | null;
  priceSource: string;
  priceCheckedOn: string;
}

/**
 * Approximate: it assumes every model would count the same tokens, but tokenizers differ.
 * Brave fees are left out, since they don't depend on the model.
 */
export interface ModelComparison {
  approximate: true;
  days: number;
  calls: number;
  webSearchCalls: number;
  excludedCalls: number;
  models: ModelCost[];
}

const isBrave = (r: StoredUsage) => r.searchService === "brave";
const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);
const sumOrNull = (values: number[]) => (values.length ? sum(values) : null);

function monthStart(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

const since = (records: StoredUsage[], start: string) => records.filter((r) => Date.parse(r.createdAt) >= Date.parse(start));
const windowStart = (now: Date) => new Date(now.getTime() - WINDOW_DAYS * DAY_MS).toISOString();

/** The earliest record the summaries need. */
export function historyStart(now: Date): string {
  const [month, window] = [monthStart(now), windowStart(now)];
  return month < window ? month : window;
}

function featuresIn(records: StoredUsage[]): { feature: AiFeature; records: StoredUsage[] }[] {
  return AI_FEATURES
    .map((feature) => ({ feature, records: records.filter((r) => r.feature === feature) }))
    .filter((group) => group.records.length > 0);
}

function totalsFor(feature: AiFeature, records: StoredUsage[], book: PriceBook): FeatureTotals {
  const calls = records.filter((r) => !isBrave(r));
  const costs = calls.map((r) => costOf(r, book)?.usd).filter((usd) => usd !== undefined);
  return {
    feature,
    runs: new Set(records.map((r) => r.runId)).size,
    calls: calls.length,
    inputTokens: sum(calls.map((r) => r.inputTokens ?? 0)),
    outputTokens: sum(calls.map((r) => r.outputTokens ?? 0)),
    webSearches: sum(calls.map((r) => r.webSearches)),
    braveSearches: sum(records.filter(isBrave).map((r) => r.webSearches)),
    costUsd: sumOrNull(costs),
    unpricedCalls: calls.length - costs.length,
    unknownUsageCalls: calls.filter((r) => r.inputTokens === null || r.outputTokens === null).length,
  };
}

export function monthByFeature(records: StoredUsage[], book: PriceBook, now: Date): MonthSummary {
  const start = monthStart(now);
  const features = featuresIn(since(records, start)).map((g) => totalsFor(g.feature, g.records, book));
  const costs = features.map((f) => f.costUsd).filter((usd) => usd !== null);
  return { since: start, features, costUsd: sumOrNull(costs), unpricedCalls: sum(features.map((f) => f.unpricedCalls)) };
}

function braveCost(searches: number, book: PriceBook): { freeSearches: number; beyondUsd: number } {
  const { per1000, monthlyCredit } = book.searchPrice("brave");
  const freeSearches = Math.floor((monthlyCredit / per1000) * 1000);
  return { freeSearches, beyondUsd: Math.max(0, (searches * per1000) / 1000 - monthlyCredit) };
}

const braveSearches = (records: StoredUsage[]) => sum(records.filter(isBrave).map((r) => r.webSearches));

export function braveMonth(records: StoredUsage[], book: PriceBook, now: Date): BraveMonth {
  const searches = braveSearches(since(records, monthStart(now)));
  const { freeSearches, beyondUsd } = braveCost(searches, book);
  const { source, checkedOn } = book.searchPrice("brave");
  return {
    searches,
    freeSearches,
    freeUsed: Math.min(searches, freeSearches),
    costBeyondCreditUsd: beyondUsd,
    thisAppOnly: true,
    note: "Only searches made in this app are counted. Searches made elsewhere with the same Brave key use the same free credit.",
    source,
    checkedOn,
  };
}

/** The average AI cost of the runs where every request could be priced. */
function averageRunCost(records: StoredUsage[], book: PriceBook): number | null {
  const runs = new Map<string, number | null>();
  for (const record of records) {
    const before = runs.has(record.runId) ? runs.get(record.runId)! : 0;
    const usd = isBrave(record) ? 0 : (costOf(record, book)?.usd ?? null);
    runs.set(record.runId, before === null || usd === null ? null : before + usd);
  }
  const priced = [...runs.values()].filter((usd) => usd !== null);
  return priced.length ? sum(priced) / priced.length : null;
}

function featureEstimate(feature: AiFeature, records: StoredUsage[], book: PriceBook, days: number): FeatureEstimate {
  const runsPerMonth = (new Set(records.map((r) => r.runId)).size * WINDOW_DAYS) / days;
  const average = averageRunCost(records, book);
  return { feature, runsPerMonth, avgCostPerRunUsd: average, monthlyUsd: average === null ? null : average * runsPerMonth };
}

/** null until there's history: no made-up starting number. */
export function estimateMonth(
  { records, firstRecordedAt }: { records: StoredUsage[]; firstRecordedAt: string | null },
  book: PriceBook,
  now: Date,
): MonthlyEstimate | null {
  const recent = since(records, windowStart(now));
  if (recent.length === 0 || !firstRecordedAt) return null;
  const basedOnDays = Math.min(WINDOW_DAYS, Math.max(1, Math.ceil((now.getTime() - Date.parse(firstRecordedAt)) / DAY_MS)));
  const features = featuresIn(recent).map((g) => featureEstimate(g.feature, g.records, book, basedOnDays));
  const priced = features.map((f) => f.monthlyUsd).filter((usd) => usd !== null);
  const searchesPerMonth = Math.round((braveSearches(recent) * WINDOW_DAYS) / basedOnDays);
  return {
    basedOnDays,
    features,
    monthlyUsd: sumOrNull(priced),
    partial: priced.length < features.length,
    brave: { searchesPerMonth, costBeyondCreditUsd: braveCost(searchesPerMonth, book).beyondUsd },
  };
}

function totalAt(calls: StoredUsage[], price: ModelPrice): number | null {
  const costs = calls.map((r) => tokenCost(r, price));
  return costs.every((usd) => usd !== null) ? sumOrNull(costs as number[]) : null;
}

interface Comparable { plain: StoredUsage[]; searched: StoredUsage[]; book: PriceBook }

/** null for a model with no web search of its own, such as Gemini here. */
function searchedCost(price: ModelPrice, provider: string, model: CatalogModel, { searched, book }: Comparable): number | null {
  const service = ownSearch({ provider, model: model.id });
  const tokens = service && totalAt(searched, price);
  if (!service || tokens === null) return null;
  return tokens + (sum(searched.map((r) => r.webSearches)) * book.searchPrice(service).per1000) / 1000;
}

function modelCost(provider: string, model: CatalogModel, use: Comparable): ModelCost[] {
  const price = use.book.price(provider, model.id);
  if (!price) return [];
  return [{
    provider,
    model: model.id,
    label: model.label,
    recommended: model.id === defaultModelFor(provider),
    freeTier: price.freeTier,
    costUsd: totalAt(use.plain, price),
    webSearchCostUsd: searchedCost(price, provider, model, use),
    priceSource: price.source,
    priceCheckedOn: price.checkedOn,
  }];
}

export function compareModels(records: StoredUsage[], book: PriceBook, now: Date): ModelComparison {
  const calls = since(records, windowStart(now)).filter((r) => !isBrave(r));
  const known = calls.filter((r) => r.inputTokens !== null && r.outputTokens !== null);
  const use = { plain: known.filter((r) => r.webSearches === 0), searched: known.filter((r) => r.webSearches > 0), book };
  return {
    approximate: true,
    days: WINDOW_DAYS,
    calls: use.plain.length,
    webSearchCalls: use.searched.length,
    excludedCalls: calls.length - known.length,
    models: catalogProviders.flatMap((provider) => modelsFor(provider).flatMap((m) => modelCost(provider, m, use))),
  };
}
