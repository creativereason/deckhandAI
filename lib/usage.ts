// What one AI or search request used, read from the provider's own answer. Counts and names only:
// never prompt text, answers, company names or job ids. Client-safe: types and pure functions.

export const AI_FEATURES = [
  "score", "summary", "find-jobs", "chat", "tailor-resume", "cover-letter", "evaluate-link", "resume-import", "contact-message", "find-people", "company-brief", "key-check",
] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

export type SearchService = "anthropic" | "openai" | "grok" | "brave";

/** null means the provider didn't say. It is never guessed. */
export interface TokenUsage {
  /** Every prompt token, cached ones included. */
  inputTokens: number | null;
  /** Every billed output token, thinking included. */
  outputTokens: number | null;
  cachedInputTokens: number | null;
  cacheWriteTokens: number | null;
  webSearches: number;
}

/** One billed request. A Brave search has no provider, model or tokens. */
export interface UsageCall extends TokenUsage {
  provider: string | null;
  model: string | null;
  searchService: SearchService | null;
}

export interface UsageRecord extends UsageCall {
  /** Groups the requests one action made, such as one chat message. Random; points at nothing. */
  runId: string;
  feature: AiFeature;
}

export interface StoredUsage extends UsageRecord {
  createdAt: string;
}

type Fields = Record<string, unknown>;

const fields = (value: unknown): Fields => (value && typeof value === "object" ? (value as Fields) : {});
const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;

/** Anthropic reports cached tokens apart from input_tokens, so the prompt is the three added up. */
export function anthropicUsage(usage: unknown): TokenUsage {
  const raw = fields(usage);
  const fresh = count(raw.input_tokens);
  const read = count(raw.cache_read_input_tokens);
  const write = count(raw.cache_creation_input_tokens);
  return {
    inputTokens: fresh === null ? null : fresh + (read ?? 0) + (write ?? 0),
    outputTokens: count(raw.output_tokens),
    cachedInputTokens: read,
    cacheWriteTokens: write,
    webSearches: count(fields(raw.server_tool_use).web_search_requests) ?? 0,
  };
}

// Grok and Gemini can count thinking only in total_tokens; OpenAI already includes it in completion_tokens.
function billedOutput(raw: Fields, input: number | null): number | null {
  const completion = count(raw.completion_tokens);
  const total = count(raw.total_tokens);
  if (completion === null || total === null || input === null) return completion;
  return Math.max(completion, total - input);
}

export function openAiUsage(usage: unknown): TokenUsage {
  const raw = fields(usage);
  const details = fields(raw.prompt_tokens_details);
  const input = count(raw.prompt_tokens);
  return {
    inputTokens: input,
    outputTokens: billedOutput(raw, input),
    cachedInputTokens: count(details.cached_tokens),
    cacheWriteTokens: count(details.cache_write_tokens),
    webSearches: 0,
  };
}

/** The Responses API (OpenAI and xAI). The search count comes apart from the token usage. */
export function responsesUsage(usage: unknown, webSearches: number): TokenUsage {
  const raw = fields(usage);
  const details = fields(raw.input_tokens_details);
  const input = count(raw.input_tokens);
  return {
    inputTokens: input,
    outputTokens: billedOutput({ completion_tokens: raw.output_tokens, total_tokens: raw.total_tokens }, input),
    cachedInputTokens: count(details.cached_tokens),
    cacheWriteTokens: count(details.cache_write_tokens),
    webSearches,
  };
}

// Only these providers run searches inside a model request; anything else that reports one is Claude's.
const searchServiceOf = (provider: string): SearchService =>
  provider === "openai" || provider === "grok" ? provider : "anthropic";

export function aiCall(provider: string, model: string, usage: TokenUsage): UsageCall {
  return { ...usage, provider, model, searchService: usage.webSearches > 0 ? searchServiceOf(provider) : null };
}

export function braveSearchCall(): UsageCall {
  return {
    provider: null, model: null, searchService: "brave", webSearches: 1,
    inputTokens: null, outputTokens: null, cachedInputTokens: null, cacheWriteTokens: null,
  };
}

const OFFICIAL_HOSTS: Record<string, string> = {
  openai: "api.openai.com",
  gemini: "generativelanguage.googleapis.com",
  grok: "api.x.ai",
};

/** The provider whose price applies. A request sent to some other server is "custom". */
export function billingProvider(provider: string, baseUrl?: string | null): string {
  const host = OFFICIAL_HOSTS[provider];
  if (!host || !baseUrl) return provider;
  return baseUrl.includes(`//${host}`) ? provider : "custom";
}

// Each of these documents stream_options.include_usage for its chat completions endpoint.
// An unknown server might reject the field, so it isn't sent there.
const STREAM_USAGE_PROVIDERS = new Set(["openai", "gemini", "grok", "ollama"]);

export function reportsStreamUsage(provider: string): boolean {
  return STREAM_USAGE_PROVIDERS.has(provider);
}
