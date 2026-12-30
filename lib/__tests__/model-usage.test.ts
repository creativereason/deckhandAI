import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildBody, checkAiKey, fetchGenerate, streamGenerate } from "@/lib/model";
import { startUsageRun } from "@/lib/usage-recorder";

const record = vi.fn();
const done = vi.fn();
vi.mock("@/lib/usage-recorder", () => ({ startUsageRun: vi.fn(() => ({ record, done })) }));

const ORIGINAL_ENV = { ...process.env };
const msgs = [{ role: "user" as const, content: "hi" }];

const respond = (body: BodyInit) => vi.stubGlobal("fetch", vi.fn(async () => new Response(body)));
const sse = (...events: unknown[]) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("");
const streamed = async () => new Response(await streamGenerate({}, msgs, "cover-letter")).text();

function use(provider: string) {
  process.env.AI_PROVIDER = provider;
  process.env.AI_MODEL = "m";
  process.env.AI_API_KEY = "key";
  delete process.env.AI_BASE_URL;
}

beforeEach(() => {
  record.mockClear();
  done.mockClear();
  vi.mocked(startUsageRun).mockClear();
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  vi.unstubAllGlobals();
});

describe("usage from fetchGenerate", () => {
  // Z
  it("records unknown when the provider sends no usage", async () => {
    use("openai");
    respond(JSON.stringify({ choices: [{ message: { content: "ok" } }] }));
    await fetchGenerate({}, msgs, { feature: "score" });
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ provider: "openai", model: "m", inputTokens: null }));
    expect(done).toHaveBeenCalled();
  });

  // O
  it("records Anthropic usage under the named feature", async () => {
    use("anthropic");
    respond(JSON.stringify({ content: [{ type: "text", text: "ok" }], usage: { input_tokens: 7, output_tokens: 2 } }));
    expect(await fetchGenerate({}, msgs, { feature: "summary" })).toBe("ok");
    expect(startUsageRun).toHaveBeenCalledWith("summary");
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ inputTokens: 7, outputTokens: 2 }));
  });

  it("adds to the caller's run instead of starting one", async () => {
    use("grok");
    respond(JSON.stringify({ choices: [], usage: { prompt_tokens: 3, completion_tokens: 1 } }));
    const run = { record: vi.fn(), done: vi.fn() };
    await fetchGenerate({}, msgs, { feature: "find-jobs", run });
    expect(run.record).toHaveBeenCalled();
    expect(run.done).not.toHaveBeenCalled();
    expect(startUsageRun).not.toHaveBeenCalled();
  });

  it("names the key check", async () => {
    use("anthropic");
    respond(JSON.stringify({ content: [] }));
    await checkAiKey({}, "typed");
    expect(startUsageRun).toHaveBeenCalledWith("key-check");
  });
});

describe("usage from streamGenerate", () => {
  it("merges Anthropic's message_start and message_delta", async () => {
    use("anthropic");
    respond(sse(
      { type: "message_start", message: { usage: { input_tokens: 20, cache_read_input_tokens: 5, output_tokens: 1 } } },
      { type: "content_block_delta", delta: { text: "Hi" } },
      { type: "message_delta", delta: {}, usage: { output_tokens: 42 } },
    ));
    expect(await streamed()).toBe("Hi");
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ inputTokens: 25, outputTokens: 42 }));
    expect(done).toHaveBeenCalled();
  });

  it("leaves output unknown when an Anthropic stream stops early", async () => {
    use("anthropic");
    respond(sse({ type: "message_start", message: { usage: { input_tokens: 20, output_tokens: 1 } } }));
    await streamed();
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ inputTokens: 20, outputTokens: null }));
  });

  it("reads the usage chunk of an OpenAI-compatible stream", async () => {
    use("openai");
    respond(sse({ choices: [{ delta: { content: "Hi" } }], usage: null }, { choices: [], usage: { prompt_tokens: 9, completion_tokens: 4 } }));
    expect(await streamed()).toBe("Hi");
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ inputTokens: 9, outputTokens: 4 }));
  });

  // B
  it("still records usage when the reader leaves early", async () => {
    use("openai");
    respond(sse({ choices: [{ delta: { content: "Hi" } }] }, { choices: [], usage: { prompt_tokens: 9, completion_tokens: 4 } }));
    await (await streamGenerate({}, msgs, "cover-letter")).cancel();
    await vi.waitFor(() => expect(record).toHaveBeenCalledWith(expect.objectContaining({ inputTokens: 9, outputTokens: 4 })));
  });

  // I
  it.each(["openai", "gemini", "grok", "ollama"])("asks %s for stream usage", (provider) => {
    use(provider);
    expect(JSON.parse(buildBody({}, msgs, { stream: true })).stream_options).toEqual({ include_usage: true });
  });

  it("does not send stream_options to other servers, or without streaming", () => {
    use("custom");
    expect(JSON.parse(buildBody({}, msgs, { stream: true })).stream_options).toBeUndefined();
    use("openai");
    expect(JSON.parse(buildBody({}, msgs)).stream_options).toBeUndefined();
    process.env.AI_BASE_URL = "https://llm.example.com/v1";
    expect(JSON.parse(buildBody({}, msgs, { stream: true })).stream_options).toBeUndefined();
  });
});
