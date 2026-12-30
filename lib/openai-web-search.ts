// OpenAI's web search tool on the Responses API. OpenAI bills each search ($10 per 1,000) and the
// pages it reads as input tokens. Opening a page isn't billed as a search.
// https://developers.openai.com/api/docs/guides/tools-web-search
import type { SearchRequest, WebSearchAnswer } from "@/lib/anthropic-web-search";
import { SEARCHES_PER_QUERY, searchWithResponses, type ResponsesAnswer, type ResponsesProvider } from "@/lib/responses-web-search";

export const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

function countSearches({ tool_usage, output = [] }: ResponsesAnswer): number {
  const reported = tool_usage?.web_search?.num_requests;
  if (typeof reported === "number") return reported;
  return output.filter((item) => item.type === "web_search_call" && item.action?.type === "search" && item.status !== "failed").length;
}

const OPENAI: ResponsesProvider = {
  name: "OpenAI",
  url: OPENAI_RESPONSES_URL,
  settings: { max_tool_calls: SEARCHES_PER_QUERY },
  countSearches,
};

export const searchWithOpenAi = (req: SearchRequest): Promise<WebSearchAnswer> => searchWithResponses(OPENAI, req);
