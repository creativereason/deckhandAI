import { describe, expect, it } from "vitest";
import { AI_FEATURES, aiCall, anthropicUsage, billingProvider, braveSearchCall, openAiUsage, reportsStreamUsage, responsesUsage } from "@/lib/usage";

const unknown = { inputTokens: null, outputTokens: null, cachedInputTokens: null, cacheWriteTokens: null, webSearches: 0 };

describe("anthropicUsage", () => {
  // Z
  it("records unknown, not zero, when the answer carries no usage", () => {
    expect(anthropicUsage(undefined)).toEqual(unknown);
  });

  // O
  it("reads input and output tokens", () => {
    expect(anthropicUsage({ input_tokens: 10, output_tokens: 5 })).toMatchObject({ inputTokens: 10, outputTokens: 5 });
  });

  // M
  it("counts cache reads and writes as part of the prompt, and reads web searches", () => {
    const usage = anthropicUsage({ input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100, cache_creation_input_tokens: 20, server_tool_use: { web_search_requests: 3 } });
    expect(usage).toEqual({ inputTokens: 130, outputTokens: 5, cachedInputTokens: 100, cacheWriteTokens: 20, webSearches: 3 });
  });

  // E
  it("ignores values that are not counts", () => {
    expect(anthropicUsage({ input_tokens: "10", output_tokens: -1 })).toEqual(unknown);
  });
});

describe("openAiUsage", () => {
  // Z
  it("records unknown when there is no usage", () => {
    expect(openAiUsage(null)).toEqual(unknown);
  });

  // O
  it("reads prompt and completion tokens", () => {
    expect(openAiUsage({ prompt_tokens: 32, completion_tokens: 9, total_tokens: 41 })).toMatchObject({ inputTokens: 32, outputTokens: 9, cachedInputTokens: null });
  });

  // B
  it("counts thinking tokens that only show up in the total, since they are billed as output", () => {
    expect(openAiUsage({ prompt_tokens: 32, completion_tokens: 9, total_tokens: 151 }).outputTokens).toBe(119);
  });

  it("reads cached and cache-write tokens where given", () => {
    const usage = openAiUsage({ prompt_tokens: 100, completion_tokens: 1, prompt_tokens_details: { cached_tokens: 60, cache_write_tokens: 10 } });
    expect(usage).toMatchObject({ inputTokens: 100, cachedInputTokens: 60, cacheWriteTokens: 10 });
  });
});

describe("call shapes", () => {
  it("names Anthropic as the search service only when it searched", () => {
    expect(aiCall("anthropic", "m", anthropicUsage({ input_tokens: 1, output_tokens: 1 })).searchService).toBeNull();
    expect(aiCall("anthropic", "m", anthropicUsage({ server_tool_use: { web_search_requests: 2 } })).searchService).toBe("anthropic");
  });

  it("records a Brave search with no model or tokens", () => {
    expect(braveSearchCall()).toEqual({ ...unknown, webSearches: 1, provider: null, model: null, searchService: "brave" });
  });
});

describe("billingProvider", () => {
  it("keeps the provider when the request goes to its own servers", () => {
    expect(billingProvider("openai")).toBe("openai");
    expect(billingProvider("grok", "https://api.x.ai/v1")).toBe("grok");
    expect(billingProvider("anthropic", "https://elsewhere.example/v1")).toBe("anthropic");
  });

  it("calls another server custom, so its models never get the provider's price", () => {
    expect(billingProvider("openai", "https://llm.example.com/v1")).toBe("custom");
  });

  it("asks for stream usage only where the provider documents it", () => {
    expect(["openai", "gemini", "grok", "ollama"].every(reportsStreamUsage)).toBe(true);
    expect(reportsStreamUsage("custom")).toBe(false);
  });
});

describe("AI_FEATURES", () => {
  it("lists every feature once", () => {
    expect(new Set(AI_FEATURES).size).toBe(AI_FEATURES.length);
    expect(AI_FEATURES).toContain("key-check");
  });
});

describe("Responses API usage", () => {
  // Z
  it("records unknown tokens when there is no usage", () => {
    expect(responsesUsage(undefined, 0)).toEqual(unknown);
  });

  // M
  it("names the provider whose search ran", () => {
    expect(aiCall("openai", "m", responsesUsage({}, 2)).searchService).toBe("openai");
    expect(aiCall("grok", "m", responsesUsage({}, 1)).searchService).toBe("grok");
  });
});
