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

  it("defaults Gemini to a model Google still serves on the free tier", () => {
    // gemini-2.0-flash shut down June 1, 2026, which made a valid new key fail its check.
    expect(presetAi("gemini").model).toBe("gemini-3.5-flash-lite");
  });

  it("does not tell people to expect the retired AIza key format", () => {
    expect(KEY_PAGES.gemini?.note).not.toContain("AIza");
  });
});
