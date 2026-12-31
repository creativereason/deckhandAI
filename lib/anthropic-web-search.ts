// One Messages API request with Anthropic's web search server tool: Claude runs the searches on
// Anthropic's side and answers in text. Raw fetch, like lib/model.ts, so there is no SDK to add.
// Each request's usage is reported through `onUsage`.
// Search errors come back as HTTP 200 with an error object in the tool result, not as a throw.

import { anthropicUsage, type TokenUsage } from "@/lib/usage";

export const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
/** Searches Claude may run for one query. Anthropic bills each search ($10 per 1,000). */
export const SEARCHES_PER_QUERY = 3;
const MAX_RESUMES = 3;
const MAX_TOKENS = 16000;

type Block = { type: string; text?: string; content?: unknown };
interface MessagesResponse {
  content?: Block[];
  stop_reason?: string;
  container?: { id?: string } | null;
  usage?: { input_tokens?: number; output_tokens?: number; server_tool_use?: { web_search_requests?: number } };
}

export interface WebSearchAnswer {
  text: string;
  searches: number;
  inputTokens: number;
  outputTokens: number;
  error?: string;
  /** The pages the search returned, where the provider lists them. */
  results?: { url: string; title: string }[];
}

/** Claude 4.6 and later take the dynamic-filtering version; older or unknown models the basic one. */
export function webSearchToolType(model: string): string {
  const match = /claude-(?:opus|sonnet|haiku|fable|mythos)-(\d+)(?:-(\d{1,2})(?!\d))?/.exec(model);
  if (!match) return "web_search_20250305";
  const major = Number(match[1]);
  const minor = Number(match[2] ?? 0);
  return major > 4 || (major === 4 && minor >= 6) ? "web_search_20260318" : "web_search_20250305";
}

const SEARCH_ERRORS: Record<string, string> = {
  too_many_requests: "Anthropic's web search is rate limited right now. Try again in a minute.",
  max_uses_exceeded: "Claude reached the search limit for this query.",
  query_too_long: "The search query is too long.",
  unavailable: "Anthropic's web search is unavailable right now.",
};

/** The first search error in the answer, as words a person can act on. */
export function searchErrorOf(blocks: Block[]): string | undefined {
  for (const block of blocks) {
    if (block.type !== "web_search_tool_result" || Array.isArray(block.content)) continue;
    const code = (block.content as { error_code?: string } | undefined)?.error_code;
    if (code) return SEARCH_ERRORS[code] ?? `Anthropic's web search failed (${code}).`;
  }
  return undefined;
}

function resultsOf(blocks: Block[]): { url: string; title: string }[] {
  const listed = blocks.filter((b) => b.type === "web_search_tool_result" && Array.isArray(b.content)).flatMap((b) => b.content as { url?: unknown; title?: unknown }[]);
  return listed.flatMap(({ url, title }) => (typeof url === "string" && typeof title === "string" ? [{ url, title }] : []));
}

function textOf(blocks: Block[]): string {
  return blocks.filter((b) => b.type === "text" && b.text).map((b) => b.text).join("");
}

export interface SearchRequest {
  apiKey: string;
  model: string;
  prompt: string;
  /** Keeps every search on these sites, for a company's careers page. */
  allowedDomains?: string[];
  fetchImpl?: typeof fetch;
  /** Called after each request, since each is billed on its own. */
  onUsage?: (usage: TokenUsage) => void;
}

function searchTool(req: SearchRequest) {
  const tool = { type: webSearchToolType(req.model), name: "web_search", max_uses: SEARCHES_PER_QUERY };
  return req.allowedDomains?.length ? { ...tool, allowed_domains: req.allowedDomains } : tool;
}

async function postMessages(req: SearchRequest, messages: unknown[], container?: string): Promise<MessagesResponse> {
  const body = { model: req.model, max_tokens: MAX_TOKENS, tools: [searchTool(req)], messages, ...(container ? { container } : {}) };
  const res = await (req.fetchImpl ?? fetch)(ANTHROPIC_MESSAGES_URL, {
    method: "POST",
    headers: { "x-api-key": req.apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`AI provider error ${res.status}: ${await res.text()}`);
  return (await res.json()) as MessagesResponse;
}

function addUsage(total: WebSearchAnswer, res: MessagesResponse): void {
  total.searches += res.usage?.server_tool_use?.web_search_requests ?? 0;
  total.inputTokens += res.usage?.input_tokens ?? 0;
  total.outputTokens += res.usage?.output_tokens ?? 0;
}

/**
 * Asks Claude to search and answer. A long search loop can pause (`pause_turn`); the paused
 * answer goes back unchanged as the assistant turn and the server picks up where it stopped.
 */
export async function searchWithAnthropic(req: SearchRequest): Promise<WebSearchAnswer> {
  const messages: unknown[] = [{ role: "user", content: req.prompt }];
  const answer: WebSearchAnswer = { text: "", searches: 0, inputTokens: 0, outputTokens: 0 };
  const blocks: Block[] = [];
  let container: string | undefined;
  for (let turn = 0; turn <= MAX_RESUMES; turn++) {
    const res = await postMessages(req, messages, container);
    addUsage(answer, res);
    req.onUsage?.(anthropicUsage(res.usage));
    blocks.push(...(res.content ?? []));
    container = res.container?.id ?? container;
    if (res.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: res.content ?? [] });
  }
  return { ...answer, text: textOf(blocks), error: searchErrorOf(blocks), results: resultsOf(blocks) };
}
