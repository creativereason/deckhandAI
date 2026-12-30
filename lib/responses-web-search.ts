// One Responses API request with the provider's own web search, shared by OpenAI and xAI. Raw
// fetch, like lib/model.ts. Answers in the same shape as searchWithAnthropic. The answer text is
// untrusted: parseFoundJobs decides what is kept.
import { SEARCHES_PER_QUERY, type SearchRequest, type WebSearchAnswer } from "@/lib/anthropic-web-search";
import { responsesUsage } from "@/lib/usage";

/** Under the job-search route's 120 seconds, so a slow search is reported and not cut off. */
const TIMEOUT_MS = 100_000;
const MAX_OUTPUT_TOKENS = 16000;

export interface SearchCallItem { type: string; status?: string; action?: { type?: string } }
interface OutputItem extends SearchCallItem { content?: { type: string; text?: string }[] }

export interface ResponsesAnswer {
  status?: string;
  error?: { code?: string } | null;
  output?: OutputItem[];
  usage?: { server_side_tool_usage_details?: { web_search_calls?: number } };
  tool_usage?: { web_search?: { num_requests?: number } };
}

export interface ResponsesProvider {
  /** As named in messages to the person. */
  name: string;
  url: string;
  /** This provider's way of limiting a search, and any other fields it needs. */
  settings: Record<string, unknown>;
  countSearches: (res: ResponsesAnswer) => number;
}

export { SEARCHES_PER_QUERY };

function requestBody(provider: ResponsesProvider, { model, prompt, allowedDomains }: SearchRequest) {
  const filters = allowedDomains?.length ? { filters: { allowed_domains: allowedDomains } } : {};
  return {
    model,
    input: prompt,
    tools: [{ type: "web_search", ...filters }],
    max_output_tokens: MAX_OUTPUT_TOKENS,
    reasoning: { effort: "low" },
    store: false,
    ...provider.settings,
  };
}

async function post(provider: ResponsesProvider, req: SearchRequest): Promise<ResponsesAnswer> {
  try {
    const res = await (req.fetchImpl ?? fetch)(provider.url, {
      method: "POST",
      headers: { authorization: `Bearer ${req.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify(requestBody(provider, req)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`AI provider error ${res.status}: ${await res.text()}`);
    return (await res.json()) as ResponsesAnswer;
  } catch (err) {
    // A timed-out fetch rejects with a DOMException, which isn't always an Error.
    if ((err as { name?: string } | null)?.name === "TimeoutError") throw new Error(`${provider.name}'s web search took too long.`);
    throw err;
  }
}

// Cited answers carry markdown links, "([site](url))" or "[[1]](url)", that would break the JSON.
const CITATIONS = /\s*(\(\[[^\]\n]*\]\(https?:\/\/[^)\s]*\)\)|\[\[\d+\]\]\([^)\s]*\))/g;

function textOf(output: OutputItem[]): string {
  const parts = output.filter((item) => item.type === "message").flatMap((item) => item.content ?? []);
  return parts.map((part) => (part.type === "output_text" ? (part.text ?? "") : "")).join("").replace(CITATIONS, "");
}

function errorOf({ status, error }: ResponsesAnswer, name: string): string | undefined {
  if (status === "incomplete") return `${name}'s web search stopped before it finished.`;
  if (status !== "failed") return undefined;
  return error?.code ? `${name}'s web search failed (${error.code}).` : `${name}'s web search failed.`;
}

export async function searchWithResponses(provider: ResponsesProvider, req: SearchRequest): Promise<WebSearchAnswer> {
  const res = await post(provider, req);
  const usage = responsesUsage(res.usage, provider.countSearches(res));
  req.onUsage?.(usage);
  return {
    text: textOf(res.output ?? []),
    searches: usage.webSearches,
    inputTokens: usage.inputTokens ?? 0,
    outputTokens: usage.outputTokens ?? 0,
    error: errorOf(res, provider.name),
  };
}
