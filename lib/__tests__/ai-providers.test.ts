import { describe, expect, it } from "vitest";
import { HOSTED_PROVIDERS, KEY_PAGES, presetAi } from "@/lib/ai-providers";

describe("presetAi", () => {
  // O — One: Anthropic needs no base URL
  it("gives Anthropic its default model and no base URL", () => {
    expect(presetAi("anthropic")).toEqual({ provider: "anthropic", model: "claude-sonnet-4-6", base_url: null });
  });

  // M — Many: OpenAI-compatible hosts carry their base URL
  it("gives Gemini its OpenAI-compatible base URL", () => {
    expect(presetAi("gemini").base_url).toBe("https://generativelanguage.googleapis.com/v1beta/openai");
  });
});

describe("HOSTED_PROVIDERS", () => {
  // I — Interface: every provider the wizard offers has a page to get a key from
  it("offers only providers with a key page", () => {
    expect(HOSTED_PROVIDERS.map((p) => p.value)).toEqual(["anthropic", "openai", "gemini", "grok"]);
    for (const p of HOSTED_PROVIDERS) expect(KEY_PAGES[p.value]?.url).toMatch(/^https:\/\//);
  });
});
