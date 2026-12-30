import { describe, expect, it, vi } from "vitest";
import { GROK_RESPONSES_URL, searchWithGrok } from "@/lib/grok-web-search";

const answered = (body: object) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ status: "completed", output: [], ...body })));

const request = (fetchImpl: typeof fetch) => ({ apiKey: "xai-test", model: "grok-4.3", prompt: "find jobs", fetchImpl });
const sent = (fetchImpl: ReturnType<typeof answered>) => JSON.parse(String(fetchImpl.mock.calls[0][1]?.body));
const searchCall = (status = "completed") => ({ type: "web_search_call", status });

describe("searchWithGrok", () => {
  // Z
  it("returns no text and no searches when the answer is empty", async () => {
    expect(await searchWithGrok(request(answered({})))).toMatchObject({ text: "", searches: 0 });
  });

  // O
  it("sends one limited, unstored web search request to xAI without inline citations", async () => {
    const fetchImpl = answered({});
    await searchWithGrok({ ...request(fetchImpl), allowedDomains: ["careers.acme.com"] });
    expect(fetchImpl.mock.calls[0][0]).toBe(GROK_RESPONSES_URL);
    expect(sent(fetchImpl)).toMatchObject({
      model: "grok-4.3", max_turns: 3, store: false, include: ["no_inline_citations"],
      tools: [{ type: "web_search", filters: { allowed_domains: ["careers.acme.com"] } }],
    });
  });

  // M
  it("counts the billed searches xAI reports, and thinking as output", async () => {
    const onUsage = vi.fn();
    const usage = { input_tokens: 32, output_tokens: 9, total_tokens: 151, server_side_tool_usage_details: { web_search_calls: 4 } };
    const answer = await searchWithGrok({ ...request(answered({ usage })), onUsage });
    expect(answer).toMatchObject({ searches: 4, inputTokens: 32, outputTokens: 119 });
    expect(onUsage).toHaveBeenCalledWith(expect.objectContaining({ webSearches: 4, outputTokens: 119 }));
  });

  // B
  it("counts completed search calls when no tool usage is reported", async () => {
    const answer = await searchWithGrok(request(answered({ output: [searchCall(), searchCall(), searchCall("failed")] })));
    expect(answer.searches).toBe(2);
  });

  // E
  it("names xAI's search when the answer failed", async () => {
    expect((await searchWithGrok(request(answered({ status: "failed" })))).error).toBe("Grok's web search failed.");
  });
});
