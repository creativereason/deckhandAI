import { describe, it, expect, afterEach, vi } from "vitest";
import { buildBody, checkAiKey, fetchGenerate, missingKeyMessage, streamGenerate } from "@/lib/model";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("buildBody", () => {
  describe("when the endpoint is Gemini's OpenAI-compatible API", () => {
    it("omits thinking_budget for Gemini 3 models, which replaced it with thinking levels", () => {
      const body = JSON.parse(buildBody({ provider: "gemini", model: "gemini-3.5-flash-lite" }, [{ role: "user", content: "hi" }]));
      expect(body.extra_body).toBeUndefined();
    });

    it("disables thinking via extra_body so the reasoning budget doesn't eat the visible answer", () => {
      // Arrange
      process.env.AI_PROVIDER = "custom";
      process.env.AI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";
      process.env.AI_MODEL = "gemini-2.5-flash";

      // Act
      const body = JSON.parse(buildBody({}, [{ role: "user", content: "hi" }], { stream: false }));

      // Assert
      expect(body.extra_body).toEqual({ google: { thinking_config: { thinking_budget: 0 } } });
    });
  });

  describe("when the provider is anthropic", () => {
    it("does not include a Gemini extra_body", () => {
      // Arrange
      process.env.AI_PROVIDER = "anthropic";
      delete process.env.AI_BASE_URL;
      process.env.AI_MODEL = "claude-sonnet-4-6";

      // Act
      const body = JSON.parse(buildBody({}, [{ role: "user", content: "hi" }], { stream: false }));

      // Assert
      expect(body.extra_body).toBeUndefined();
    });
  });

  describe("per-model request settings from the catalog", () => {
    const msgs = [{ role: "user" as const, content: "hi" }];

    it("turns thinking off for Haiku 5.5, which thinks by default and would use up the answer's tokens", () => {
      const body = JSON.parse(buildBody({ provider: "anthropic", model: "claude-haiku-5-5" }, msgs));
      expect(body.thinking).toEqual({ type: "disabled" });
      expect(body.max_tokens).toBe(2048);
    });

    it("leaves room for Sonnet 5.6's thinking, which can't be turned off", () => {
      const body = JSON.parse(buildBody({ provider: "anthropic", model: "claude-sonnet-5-6" }, msgs));
      expect(body.output_config).toEqual({ effort: "low" });
      expect(body.max_tokens).toBeGreaterThan(2048);
    });

    it("sends OpenAI max_completion_tokens, since its newer models reject max_tokens", () => {
      const body = JSON.parse(buildBody({ provider: "openai", model: "gpt-6-luna" }, msgs));
      expect(body).toMatchObject({ max_completion_tokens: 2048, reasoning_effort: "none" });
      expect(body.max_tokens).toBeUndefined();
    });

    it("keeps max_tokens when the openai provider points at another server", () => {
      const body = JSON.parse(buildBody({ provider: "openai", model: "llama3", base_url: "https://llm.example.com/v1" }, msgs));
      expect(body.max_tokens).toBe(2048);
      expect(body.max_completion_tokens).toBeUndefined();
    });

    it("keeps max_tokens for other OpenAI-compatible servers", () => {
      const body = JSON.parse(buildBody({ provider: "custom", model: "llama3" }, msgs));
      expect(body.max_tokens).toBe(2048);
    });
  });

  describe("output length", () => {
    const msgs = [{ role: "user" as const, content: "hi" }];

    // O — the default stays as it was for every existing caller
    it("allows 2048 output tokens by default", () => {
      process.env.AI_PROVIDER = "anthropic";
      expect(JSON.parse(buildBody({}, msgs, { stream: false })).max_tokens).toBe(2048);
    });

    // B — a long structured answer (a tailored resume) can ask for more, on either request shape
    it("uses the requested limit for Anthropic requests", () => {
      process.env.AI_PROVIDER = "anthropic";
      expect(JSON.parse(buildBody({}, msgs, { stream: false, maxTokens: 8192 })).max_tokens).toBe(8192);
    });

    it("uses the requested limit for OpenAI requests", () => {
      process.env.AI_PROVIDER = "openai";
      expect(JSON.parse(buildBody({}, msgs, { stream: false, maxTokens: 8192 })).max_completion_tokens).toBe(8192);
    });
  });
});

describe("missing AI key", () => {
  const msgs = [{ role: "user" as const, content: "hi" }];

  // Z — Zero: a one-click deploy starts with no key, so AI features explain what to do
  it("fetchGenerate explains how to add a key instead of calling the provider", async () => {
    delete process.env.AI_API_KEY;
    delete process.env.AI_PROVIDER;
    await expect(fetchGenerate({}, msgs, { feature: "score" })).rejects.toThrow(missingKeyMessage);
  });

  // O — One
  it("streamGenerate explains how to add a key", async () => {
    process.env.AI_API_KEY = "";
    process.env.AI_PROVIDER = "openai";
    await expect(streamGenerate({}, msgs, "cover-letter")).rejects.toThrow(missingKeyMessage);
  });

  // B — Boundary: a local Ollama model needs no key, so the request goes ahead
  it("does not ask for a key when the provider is Ollama", async () => {
    delete process.env.AI_API_KEY;
    process.env.AI_PROVIDER = "ollama";
    process.env.AI_BASE_URL = "http://127.0.0.1:9/v1";
    await expect(fetchGenerate({}, msgs, { feature: "score" })).rejects.not.toThrow(missingKeyMessage);
  });

  // I — Interface: the message points to the page in the app where the key goes
  it("names the AI setup page", () => {
    expect(missingKeyMessage).toContain("AI & bots > Setup");
  });
});

describe("calling the provider", () => {
  const msgs = [{ role: "user" as const, content: "hi" }];

  function respond(body: BodyInit, ok = true, status = 200): void {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status: ok ? status : status || 500 })));
  }

  function streamOf(lines: string[]): ReadableStream<Uint8Array> {
    const encoder = new TextEncoder();
    return new ReadableStream({
      start(controller) {
        for (const line of lines) controller.enqueue(encoder.encode(line));
        controller.close();
      },
    });
  }

  async function readAll(stream: ReadableStream<Uint8Array>): Promise<string> {
    return new Response(stream).text();
  }

  afterEach(() => vi.unstubAllGlobals());

  // O — One: Anthropic's text blocks are joined
  it("fetchGenerate returns Anthropic's text", async () => {
    process.env.AI_API_KEY = "key";
    process.env.AI_PROVIDER = "anthropic";
    respond(JSON.stringify({ content: [{ type: "text", text: "Hel" }, { type: "tool_use", text: "x" }, { type: "text", text: "lo" }] }));
    expect(await fetchGenerate({}, msgs, { feature: "score" })).toBe("Hello");
  });

  // O — One: OpenAI-compatible answers come from the first choice
  it("fetchGenerate returns an OpenAI-compatible answer", async () => {
    process.env.AI_API_KEY = "key";
    process.env.AI_PROVIDER = "grok";
    respond(JSON.stringify({ choices: [{ message: { content: "Hi there" } }] }));
    expect(await fetchGenerate({}, msgs, { feature: "score" })).toBe("Hi there");
  });

  // Z — Zero: an empty OpenAI-compatible answer is an empty string
  it("fetchGenerate returns an empty string when there are no choices", async () => {
    process.env.AI_API_KEY = "key";
    process.env.AI_PROVIDER = "openai";
    respond(JSON.stringify({}));
    expect(await fetchGenerate({}, msgs, { feature: "score" })).toBe("");
  });

  // E — Exceptions
  it("fetchGenerate passes on the provider's error", async () => {
    process.env.AI_API_KEY = "key";
    process.env.AI_PROVIDER = "openai";
    respond("rate limited", false, 429);
    await expect(fetchGenerate({}, msgs, { feature: "score" })).rejects.toThrow("AI provider error 429: rate limited");
  });

  // M — Many: Anthropic's stream events become plain text, skipping other lines
  it("streamGenerate turns Anthropic events into text", async () => {
    process.env.AI_API_KEY = "key";
    process.env.AI_PROVIDER = "anthropic";
    respond(streamOf(["event: x\n", 'data: {"delta":{"text":"Hel"}}\n', "data: not json\n", 'data: {"delta":{"te', 'xt":"lo"}}\n', "data: {}\n"]));
    expect(await readAll(await streamGenerate({}, msgs, "cover-letter"))).toBe("Hello");
  });

  // M — Many: OpenAI-compatible chunks become plain text, and [DONE] ends nothing early
  it("streamGenerate turns OpenAI-compatible chunks into text", async () => {
    process.env.AI_API_KEY = "key";
    process.env.AI_PROVIDER = "openai";
    const chunk = (text: string) => `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n`;
    respond(streamOf([": comment\n", chunk("Hel"), "data: oops\n", chunk("lo"), "data: {}\n", "data: [DONE]\n"]));
    expect(await readAll(await streamGenerate({}, msgs, "cover-letter"))).toBe("Hello");
  });

  // E — Exceptions
  it("streamGenerate passes on the provider's error", async () => {
    process.env.AI_API_KEY = "key";
    process.env.AI_PROVIDER = "openai";
    respond("bad key", false, 401);
    await expect(streamGenerate({}, msgs, "cover-letter")).rejects.toThrow("AI provider error 401: bad key");
  });

  // E — Exceptions
  it("streamGenerate fails when the provider sends no body", async () => {
    process.env.AI_API_KEY = "key";
    process.env.AI_PROVIDER = "openai";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 200 })));
    await expect(streamGenerate({}, msgs, "cover-letter")).rejects.toThrow("No response body from AI provider");
  });
});

describe("checkAiKey", () => {
  const anthropic = { provider: "anthropic" as const };

  function respond(body: string, status = 200) {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(body, { status }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  afterEach(() => vi.unstubAllGlobals());

  // O — One: a working key passes, and the key tried is the one sent
  it("accepts a key the provider answers to", async () => {
    delete process.env.AI_API_KEY;
    delete process.env.AI_PROVIDER;
    const fetchMock = respond(JSON.stringify({ content: [{ type: "text", text: "OK" }] }));

    expect(await checkAiKey(anthropic, "sk-try")).toEqual({ ok: true });

    const init = fetchMock.mock.calls[0][1];
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("sk-try");
    expect(JSON.parse(String(init.body)).max_tokens).toBe(16);
  });

  // B — Boundary: an OpenAI-compatible provider gets the key as a bearer token
  it("sends the key as a bearer token to OpenAI-compatible providers", async () => {
    delete process.env.AI_PROVIDER;
    const fetchMock = respond(JSON.stringify({ choices: [{ message: { content: "OK" } }] }));

    await checkAiKey({ provider: "gemini" }, "AIza-try");

    expect((fetchMock.mock.calls[0][1].headers as Record<string, string>).Authorization).toBe("Bearer AIza-try");
  });

  // E — Exceptions: a rejected key gets a plain explanation, other errors are cut short
  it("explains a rejected key", async () => {
    delete process.env.AI_PROVIDER;
    respond('{"error":{"type":"authentication_error"}}', 401);

    expect(await checkAiKey(anthropic, "sk-bad")).toEqual({
      ok: false,
      error: "The provider turned this key down. Check that you copied all of it.",
    });
  });

  it("shortens a long provider error", async () => {
    delete process.env.AI_PROVIDER;
    respond("x".repeat(1000), 500);

    const result = await checkAiKey(anthropic, "sk");

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.length).toBeLessThanOrEqual(243);
  });

  it("reports an empty key without calling the provider", async () => {
    delete process.env.AI_PROVIDER;
    const fetchMock = respond("{}");

    expect(await checkAiKey(anthropic, "")).toEqual({ ok: false, error: missingKeyMessage });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
