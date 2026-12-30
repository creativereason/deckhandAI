// xAI's server-side web search on its Responses API. xAI bills each successful call ($5 per 1,000),
// page visits included, plus tokens. It can limit rounds of searching but not the number of calls,
// so one request may run more searches than asked.
// https://docs.x.ai/developers/tools/web-search
import type { SearchRequest, WebSearchAnswer } from "@/lib/anthropic-web-search";
import { SEARCHES_PER_QUERY, searchWithResponses, type ResponsesAnswer, type ResponsesProvider } from "@/lib/responses-web-search";

export const GROK_RESPONSES_URL = "https://api.x.ai/v1/responses";

function countSearches({ usage, output = [] }: ResponsesAnswer): number {
  const reported = usage?.server_side_tool_usage_details?.web_search_calls;
  if (typeof reported === "number") return reported;
  return output.filter((item) => item.type === "web_search_call" && item.status === "completed").length;
}

const GROK: ResponsesProvider = {
  name: "Grok",
  url: GROK_RESPONSES_URL,
  settings: { max_turns: SEARCHES_PER_QUERY, parallel_tool_calls: false, include: ["no_inline_citations"] },
  countSearches,
};

export const searchWithGrok = (req: SearchRequest): Promise<WebSearchAnswer> => searchWithResponses(GROK, req);
