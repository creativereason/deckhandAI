import { describe, expect, it, vi } from "vitest";
import { ANTHROPIC_MESSAGES_URL, searchErrorOf, searchWithAnthropic, SEARCHES_PER_QUERY, webSearchToolType } from "@/lib/anthropic-web-search";

function reply(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const done = (text: string, searches = 1) => ({
  content: [{ type: "server_tool_use" }, { type: "web_search_tool_result", content: [{ type: "web_search_result" }] }, { type: "text", text }],
  stop_reason: "end_turn",
  usage: { input_tokens: 1000, output_tokens: 50, server_tool_use: { web_search_requests: searches } },
});

const request = (fetchImpl: typeof fetch) => ({ apiKey: "sk-test", model: "claude-sonnet-4-6", prompt: "find jobs", fetchImpl });
const sentBody = (fetchImpl: ReturnType<typeof vi.fn>, call = 0) => JSON.parse(fetchImpl.mock.calls[call][1].body as string);

describe("webSearchToolType", () => {
  // B — Boundary: 4.6 is the first model with the dynamic-filtering version
  it("uses the newer tool on Claude 4.6 and later", () => {
    expect(webSearchToolType("claude-sonnet-4-6")).toBe("web_search_20260318");
    expect(webSearchToolType("claude-opus-5-5")).toBe("web_search_20260318");
    expect(webSearchToolType("claude-opus-5")).toBe("web_search_20260318");
  });

  it("uses the basic tool on older or unknown models", () => {
    expect(webSearchToolType("claude-sonnet-4-5")).toBe("web_search_20250305");
    expect(webSearchToolType("claude-sonnet-4-20250514")).toBe("web_search_20250305");
    expect(webSearchToolType("my-custom-model")).toBe("web_search_20250305");
  });
});

describe("searchErrorOf", () => {
  // Z — Zero
  it("finds no error in an answer without search results", () => {
    expect(searchErrorOf([])).toBeUndefined();
    expect(searchErrorOf([{ type: "web_search_tool_result", content: [] }])).toBeUndefined();
  });

  // E — Exceptions: a known code gets plain words, an unknown one names the code
  it("explains a search error", () => {
    expect(searchErrorOf([{ type: "web_search_tool_result", content: { type: "web_search_tool_result_error", error_code: "too_many_requests" } }]))
      .toContain("rate limited");
    expect(searchErrorOf([{ type: "web_search_tool_result", content: { error_code: "something_new" } }]))
      .toBe("Anthropic's web search failed (something_new).");
  });
});

describe("searchWithAnthropic", () => {
  it("lists the pages the search returned, for checking the answer against", async () => {
    const found = { type: "web_search_tool_result", content: [{ type: "web_search_result", url: "https://harborline.com/team", title: "Team", encrypted_content: "x" }, { type: "other" }] };
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ content: [found, { type: "text", text: "[]" }], stop_reason: "end_turn" })));
    const answer = await searchWithAnthropic({ apiKey: "k", model: "claude-haiku-5-5", prompt: "p", fetchImpl });
    expect(answer.results).toEqual([{ url: "https://harborline.com/team", title: "Team" }]);
  });

  // O — One request, answered at once
  it("sends one Messages request with the web search tool and returns the text and usage", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply(done("[]", 2)));

    const answer = await searchWithAnthropic(request(fetchImpl));

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toBe(ANTHROPIC_MESSAGES_URL);
    expect(fetchImpl.mock.calls[0][1].headers["x-api-key"]).toBe("sk-test");
    expect(sentBody(fetchImpl).tools).toEqual([{ type: "web_search_20260318", name: "web_search", max_uses: SEARCHES_PER_QUERY }]);
    expect(answer).toEqual({ text: "[]", searches: 2, inputTokens: 1000, outputTokens: 50, error: undefined, results: [] });
  });

  // I — Interface: a company search stays on that company's careers site
  it("limits the search to the allowed domains when given", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply(done("[]", 1)));

    await searchWithAnthropic({ ...request(fetchImpl), allowedDomains: ["careers.acme.com"] });

    expect(sentBody(fetchImpl).tools[0]).toMatchObject({ name: "web_search", allowed_domains: ["careers.acme.com"] });
  });

  // M — Many: a paused turn is sent back unchanged, with the container, until it finishes
  it("resumes a paused turn and joins the text", async () => {
    const paused = { content: [{ type: "text", text: "[{" }], stop_reason: "pause_turn", container: { id: "ctr_1" }, usage: { input_tokens: 10 } };
    const fetchImpl = vi.fn().mockResolvedValueOnce(reply(paused)).mockResolvedValueOnce(reply(done("}]")));

    const answer = await searchWithAnthropic(request(fetchImpl));

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const second = sentBody(fetchImpl, 1);
    expect(second.messages[1]).toEqual({ role: "assistant", content: paused.content });
    expect(second.container).toBe("ctr_1");
    expect(answer.text).toBe("[{}]");
    expect(answer.inputTokens).toBe(1010);
  });

  // B — Boundary: a turn that keeps pausing stops after a few resumes
  it("gives up after a few resumes", async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => reply({ content: [], stop_reason: "pause_turn" }));

    await searchWithAnthropic(request(fetchImpl));

    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });

  // E — Exceptions: an HTTP error throws with the status
  it("throws on an HTTP error", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("bad key", { status: 401 }));

    await expect(searchWithAnthropic(request(fetchImpl))).rejects.toThrow("AI provider error 401: bad key");
  });

  // E — Exceptions: a search error inside a 200 comes back as words, not a throw
  it("reports a search error from inside the answer", async () => {
    const body = { content: [{ type: "web_search_tool_result", content: { error_code: "unavailable" } }, { type: "text", text: "[]" }], stop_reason: "end_turn" };
    const fetchImpl = vi.fn().mockResolvedValue(reply(body));

    const answer = await searchWithAnthropic(request(fetchImpl));

    expect(answer.error).toContain("unavailable");
    expect(answer.searches).toBe(0);
  });
});

describe("usage reporting", () => {
  // M — Many: a paused answer is two billed requests, each reported on its own
  it("reports the usage of every request", async () => {
    const paused = { ...done("", 1), stop_reason: "pause_turn" };
    const fetchImpl = vi.fn().mockResolvedValueOnce(reply(paused)).mockResolvedValueOnce(reply(done("[]", 2)));
    const onUsage = vi.fn();

    await searchWithAnthropic({ ...request(fetchImpl), onUsage });

    expect(onUsage.mock.calls.map(([u]) => u.webSearches)).toEqual([1, 2]);
    expect(onUsage.mock.calls[0][0]).toMatchObject({ inputTokens: 1000, outputTokens: 50 });
  });
});
