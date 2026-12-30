import { describe, expect, it, vi } from "vitest";
import { OPENAI_RESPONSES_URL, searchWithOpenAi } from "@/lib/openai-web-search";

const message = (text: string) => ({ type: "message", content: [{ type: "output_text", text }] });
const searchCall = (type = "search", status = "completed") => ({ type: "web_search_call", status, action: { type } });

const answered = (body: object) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ status: "completed", output: [], ...body })));

const request = (fetchImpl: typeof fetch) => ({ apiKey: "sk-test", model: "gpt-6-luna", prompt: "find jobs", fetchImpl });
const sent = (fetchImpl: ReturnType<typeof answered>) => JSON.parse(String(fetchImpl.mock.calls[0][1]?.body));

describe("searchWithOpenAi", () => {
  // Z
  it("returns no text and no searches when the answer is empty", async () => {
    const answer = await searchWithOpenAi(request(answered({})));
    expect(answer).toEqual({ text: "", searches: 0, inputTokens: 0, outputTokens: 0, error: undefined });
  });

  // O
  it("sends one limited, unstored web search request to OpenAI", async () => {
    const fetchImpl = answered({ output: [message("[]")] });
    await searchWithOpenAi(request(fetchImpl));
    expect(fetchImpl.mock.calls[0][0]).toBe(OPENAI_RESPONSES_URL);
    expect(fetchImpl.mock.calls[0][1]?.headers).toMatchObject({ authorization: "Bearer sk-test" });
    expect(fetchImpl.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
    expect(sent(fetchImpl)).toMatchObject({ model: "gpt-6-luna", input: "find jobs", tools: [{ type: "web_search" }], max_tool_calls: 3, store: false });
    expect(sent(fetchImpl).tools[0].filters).toBeUndefined();
  });

  // M
  it("counts the billed searches OpenAI reports, not the pages it opened", async () => {
    const output = [searchCall(), searchCall("open_page"), searchCall(), message("[]")];
    const answer = await searchWithOpenAi(request(answered({ output, tool_usage: { web_search: { num_requests: 2 } } })));
    expect(answer.searches).toBe(2);
  });

  it("counts search actions when no tool usage is reported", async () => {
    const output = [searchCall(), searchCall("open_page"), searchCall("search", "failed")];
    expect((await searchWithOpenAi(request(answered({ output })))).searches).toBe(1);
  });

  it("reports tokens and searches through onUsage", async () => {
    const onUsage = vi.fn();
    const usage = { input_tokens: 900, output_tokens: 100, total_tokens: 1000, input_tokens_details: { cached_tokens: 300, cache_write_tokens: 200 } };
    await searchWithOpenAi({ ...request(answered({ usage, tool_usage: { web_search: { num_requests: 2 } } })), onUsage });
    expect(onUsage).toHaveBeenCalledWith({ inputTokens: 900, outputTokens: 100, cachedInputTokens: 300, cacheWriteTokens: 200, webSearches: 2 });
  });

  // B
  it("keeps the search on the careers site it was given", async () => {
    const fetchImpl = answered({});
    await searchWithOpenAi({ ...request(fetchImpl), allowedDomains: ["careers.acme.com"] });
    expect(sent(fetchImpl).tools[0].filters).toEqual({ allowed_domains: ["careers.acme.com"] });
  });

  it("removes inline citations so the answer still reads as JSON", async () => {
    const text = '[{"notes":"Remote ([acme.com](https://acme.com/a?utm_source=openai))"}]\n\n([acme.com](https://acme.com/jobs))';
    const answer = await searchWithOpenAi(request(answered({ output: [message(text)] })));
    expect(answer.text.trim()).toBe('[{"notes":"Remote"}]');
  });

  // E
  it("still reports usage for an answer that was cut off, and says so", async () => {
    const onUsage = vi.fn();
    const body = { status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, usage: { input_tokens: 5, output_tokens: 1 } };
    const answer = await searchWithOpenAi({ ...request(answered(body)), onUsage });
    expect(answer.error).toContain("OpenAI");
    expect(onUsage).toHaveBeenCalledTimes(1);
  });

  it("reports a failed answer in plain words", async () => {
    const answer = await searchWithOpenAi(request(answered({ status: "failed", error: { code: "server_error" } })));
    expect(answer.error).toBe("OpenAI's web search failed (server_error).");
  });

  it("throws when the request is refused", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response("bad key", { status: 401 }));
    await expect(searchWithOpenAi(request(fetchImpl))).rejects.toThrow("AI provider error 401: bad key");
  });

  it("says the search took too long when it times out", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => { throw new DOMException("aborted", "TimeoutError"); });
    await expect(searchWithOpenAi(request(fetchImpl))).rejects.toThrow("OpenAI's web search took too long.");
  });
});
