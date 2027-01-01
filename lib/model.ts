import type { AiConfig } from "@/lib/config";
import { resolveAiKey } from "@/lib/ai-key";
import { defaultModelFor, outputSettings } from "@/lib/ai-models";
import { demoLimitFor } from "@/lib/demo-limit";
import { aiCall, anthropicUsage, billingProvider, openAiUsage, reportsStreamUsage, type AiFeature, type TokenUsage } from "@/lib/usage";
import { startUsageRun, type UsageRun } from "@/lib/usage-recorder";

export interface GenerateRequest {
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  stream: boolean;
}

export const missingKeyMessage =
  "No AI key is set yet. Add one in Deckhand under AI & bots > Setup.";

/** The provider in use: env AI_PROVIDER, then config, then Anthropic. */
export function aiProvider(config: AiConfig = {}): NonNullable<AiConfig["provider"]> {
  return (process.env.AI_PROVIDER as AiConfig["provider"]) ?? config.provider ?? "anthropic";
}

/** The model in use: env AI_MODEL, then config, then the Anthropic default. */
export function aiModel(config: AiConfig = {}): string {
  return process.env.AI_MODEL || config.model || defaultModelFor("anthropic");
}

// Ollama and custom endpoints can run without a key; the hosted providers can't.
const KEYLESS_PROVIDERS = new Set(["ollama", "custom"]);

// A one-click deploy starts without a key; say how to add one instead of passing on a 401.
function requireKey(provider: string, apiKey: string): void {
  if (!apiKey && !KEYLESS_PROVIDERS.has(provider)) throw new Error(missingKeyMessage);
}

function resolveEndpoint(config: AiConfig, apiKey: string): { url: string; headers: Record<string, string> } {
  // Env vars override config.json — useful for Vercel deployments without editing the data repo
  const provider = (process.env.AI_PROVIDER as AiConfig["provider"]) ?? config.provider ?? "anthropic";
  requireKey(provider, apiKey);

  if (provider === "anthropic") {
    return {
      url: "https://api.anthropic.com/v1/messages",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
    };
  }

  // OpenAI-compatible: openai, ollama, gemini, grok, custom, etc.
  const BUILTIN_BASE: Partial<Record<string, string>> = {
    openai: "https://api.openai.com/v1",
    gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
    grok: "https://api.x.ai/v1",
  };
  const baseUrl = process.env.AI_BASE_URL || config.base_url || BUILTIN_BASE[provider] || "https://api.openai.com/v1";

  return {
    url: `${baseUrl}/chat/completions`,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
  };
}

function isGeminiEndpoint(config: AiConfig): boolean {
  const provider = (process.env.AI_PROVIDER as AiConfig["provider"]) ?? config.provider ?? "anthropic";
  const baseUrl = process.env.AI_BASE_URL || config.base_url || "";
  return provider === "gemini" || baseUrl.includes("generativelanguage.googleapis.com");
}

const DEFAULT_MAX_TOKENS = 2048;

/** The provider whose price applies to this request. */
function billedProvider(config: AiConfig): string {
  return billingProvider(aiProvider(config), process.env.AI_BASE_URL || config.base_url);
}

/**
 * `maxTokens` is the output limit; raise it for long structured answers such as a tailored resume.
 * `apiKey` tries a key before it is saved; otherwise the key comes from lib/ai-key.ts.
 */
export interface GenerateOptions { stream?: boolean; maxTokens?: number; apiKey?: string }

export function buildBody(config: AiConfig, messages: GenerateRequest["messages"], { stream = false, maxTokens = DEFAULT_MAX_TOKENS }: GenerateOptions = {}): string {
  const model = process.env.AI_MODEL || config.model || defaultModelFor("anthropic");
  const provider = (process.env.AI_PROVIDER as AiConfig["provider"]) ?? config.provider ?? "anthropic";

  if (provider === "anthropic") {
    const systemMsg = messages.find((m) => m.role === "system");
    const userMsgs = messages.filter((m) => m.role !== "system");
    return JSON.stringify({
      model,
      ...outputSettings({ provider }, model, maxTokens),
      stream,
      system: systemMsg?.content ?? "",
      messages: userMsgs,
    });
  }

  // Gemini 2.5 models can think by default, and that reasoning shares the same
  // max_tokens budget as the visible answer — on longer prompts the thinking
  // can consume the whole budget and leave an empty/truncated response.
  // Gemini 3 and later replaced thinking_budget with levels and can't turn thinking off.
  const extraBody = isGeminiEndpoint(config) && model.startsWith("gemini-2.5")
    ? { extra_body: { google: { thinking_config: { thinking_budget: 0 } } } }
    : {};

  // Without this an OpenAI-compatible stream reports no usage.
  const usageOption = stream && reportsStreamUsage(billedProvider(config)) ? { stream_options: { include_usage: true } } : {};

  return JSON.stringify({ model, messages, stream, ...usageOption, ...outputSettings({ provider, baseUrl: process.env.AI_BASE_URL || config.base_url }, model, maxTokens), ...extraBody });
}

export interface FetchGenerateOptions extends Pick<GenerateOptions, "maxTokens" | "apiKey"> {
  /** What this call is for, so usage can be shown by feature. */
  feature: AiFeature;
  /** Joins a run that makes other requests too, such as a web search. */
  run?: UsageRun;
}

function recordCall(config: AiConfig, usage: TokenUsage, { feature, run }: Pick<FetchGenerateOptions, "feature" | "run">): void {
  const target = run ?? startUsageRun(feature);
  target.record(aiCall(billedProvider(config), aiModel(config), usage));
  if (!run) target.done();
}

export async function fetchGenerate(
  config: AiConfig,
  messages: GenerateRequest["messages"],
  options: FetchGenerateOptions
): Promise<string> {
  const { url, headers } = resolveEndpoint(config, options.apiKey ?? await resolveAiKey());
  const body = buildBody(config, messages, { stream: false, maxTokens: options.maxTokens });

  const res = await fetch(url, { method: "POST", headers, body });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(demoLimitFor(res.status) ?? `AI provider error ${res.status}: ${text}`);
  }

  const provider = (process.env.AI_PROVIDER as AiConfig["provider"]) ?? config.provider ?? "anthropic";
  const json = await res.json();
  recordCall(config, provider === "anthropic" ? anthropicUsage(json.usage) : openAiUsage(json.usage), options);

  if (provider === "anthropic") {
    return (json.content as { type: string; text: string }[])
      .filter((c) => c.type === "text")
      .map((c) => c.text)
      .join("");
  }
  return json.choices?.[0]?.message?.content ?? "";
}

export async function streamGenerate(
  config: AiConfig,
  messages: GenerateRequest["messages"],
  feature: AiFeature
): Promise<ReadableStream<Uint8Array>> {
  const { url, headers } = resolveEndpoint(config, await resolveAiKey());
  const body = buildBody(config, messages, { stream: true });

  const res = await fetch(url, { method: "POST", headers, body });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(demoLimitFor(res.status) ?? `AI provider error ${res.status}: ${text}`);
  }
  if (!res.body) throw new Error("No response body from AI provider");

  const provider = (process.env.AI_PROVIDER as AiConfig["provider"]) ?? config.provider ?? "anthropic";

  // Started now, while the request is open: usage arrives at the end of the stream.
  const run = startUsageRun(feature);
  const reader = provider === "anthropic" ? anthropicReader() : openAiReader();
  return textStream(res.body, reader, () => {
    run.record(aiCall(billedProvider(config), aiModel(config), reader.usage()));
    run.done();
  });
}

export type KeyCheck = { ok: true } | { ok: false; error: string };

// Provider errors can run long (a whole JSON body); the first line or so is enough to act on.
function shortProviderError(message: string): string {
  if (/AI provider error (401|403)/.test(message)) return "The provider turned this key down. Check that you copied all of it.";
  return message.length > 240 ? `${message.slice(0, 240)}...` : message;
}

/** Sends the smallest possible request with `apiKey`, so a typo shows up before the key is saved. */
export async function checkAiKey(config: AiConfig, apiKey: string): Promise<KeyCheck> {
  try {
    await fetchGenerate(config, [{ role: "user", content: "Reply with OK." }], { feature: "key-check", apiKey, maxTokens: 16 });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: shortProviderError(err instanceof Error ? err.message : String(err)) };
  }
}

// One provider's stream events: the text in each, and the usage seen along the way.
interface EventReader {
  read(event: StreamEvent): string;
  usage(): TokenUsage;
}

interface StreamEvent {
  type?: string;
  delta?: { text?: string };
  message?: { usage?: Record<string, unknown> };
  choices?: { delta?: { content?: string } }[];
  usage?: Record<string, unknown> | null;
}

// message_start carries the prompt's tokens and message_delta the final output count. A stream
// that stops early has no final count, so the output stays unknown rather than the first one.
function anthropicReader(): EventReader {
  let seen: Record<string, unknown> = {};
  return {
    read(event) {
      if (event.type === "message_start") seen = { ...event.message?.usage, output_tokens: undefined };
      if (event.type === "message_delta") seen = { ...seen, ...event.usage };
      return event.delta?.text ?? "";
    },
    usage: () => anthropicUsage(seen),
  };
}

function openAiReader(): EventReader {
  let seen: unknown;
  return {
    read(event) {
      if (event.usage) seen = event.usage;
      return event.choices?.[0]?.delta?.content ?? "";
    },
    usage: () => openAiUsage(seen),
  };
}

function textOfLine(line: string, reader: EventReader): string {
  if (!line.startsWith("data:")) return "";
  const data = line.slice(5).trim();
  if (data === "[DONE]") return "";
  try {
    return reader.read(JSON.parse(data) as StreamEvent);
  } catch {
    return ""; // skip malformed
  }
}

/** Turns server-sent events into plain text chunks. `onEnd` runs once, however the stream ends. */
function textStream(body: ReadableStream<Uint8Array>, events: EventReader, onEnd: () => void): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const reader = body.getReader();
  let buffer = "";
  // A reader who leaves doesn't stop the bill, so the stream is still read to its end for the usage.
  let gone = false;

  return new ReadableStream({
    cancel() {
      gone = true;
    },
    async start(controller) {
      const send = (text: string) => {
        if (!gone) controller.enqueue(encoder.encode(text));
      };
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            const text = textOfLine(line, events);
            if (text) send(text);
          }
        }
      } finally {
        onEnd();
        reader.releaseLock();
        if (!gone) controller.close();
      }
    },
  });
}
