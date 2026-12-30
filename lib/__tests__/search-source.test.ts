import { describe, expect, it } from "vitest";
import { chooseSearchSource, modelToPick, ownSearch } from "@/lib/search-source";

const openai = { provider: "openai", model: "gpt-6-luna" };
const grok = { provider: "grok", model: "grok-4.3", baseUrl: "https://api.x.ai/v1" };

describe("ownSearch", () => {
  // Z
  it("is null for a provider with no search of its own", () => {
    expect(ownSearch({ provider: "gemini", model: "gemini-3.5-flash-lite" })).toBeNull();
    expect(ownSearch({ provider: "ollama", model: "llama3" })).toBeNull();
    expect(ownSearch({ provider: "openai" })).toBeNull();
  });

  // O
  it("names the provider when its model can search", () => {
    expect(ownSearch(openai)).toBe("openai");
    expect(ownSearch(grok)).toBe("grok");
    expect(ownSearch({ provider: "anthropic" })).toBe("anthropic");
  });

  // B
  it("is null when the key points at another server", () => {
    expect(ownSearch({ ...openai, baseUrl: "https://llm.acme.com/v1" })).toBeNull();
  });

  it("is null for a model that isn't listed as able to search", () => {
    expect(ownSearch({ provider: "openai", model: "gpt-4o" })).toBeNull();
  });
});

describe("chooseSearchSource", () => {
  it("uses the provider's own search by default", () => {
    expect(chooseSearchSource({ ...openai, braveSearch: true })).toBe("openai");
  });

  it("keeps Brave when it was chosen and a key exists", () => {
    expect(chooseSearchSource({ ...grok, braveSearch: true, preferred: "brave" })).toBe("brave");
    expect(chooseSearchSource({ ...grok, braveSearch: false, preferred: "brave" })).toBe("grok");
  });

  it("falls back to Brave for a model that can't search", () => {
    expect(chooseSearchSource({ provider: "openai", model: "gpt-4o", braveSearch: true })).toBe("brave");
    expect(chooseSearchSource({ provider: "openai", model: "gpt-4o", braveSearch: false })).toBeNull();
  });
});

describe("modelToPick", () => {
  it("names a model to pick when the chosen one can't search", () => {
    expect(modelToPick({ provider: "openai", model: "gpt-4o" })).toBe("GPT-6 Luna");
  });

  it("is undefined when picking a model wouldn't help", () => {
    expect(modelToPick(openai)).toBeUndefined();
    expect(modelToPick({ provider: "gemini", model: "gemini-3.5-flash-lite" })).toBeUndefined();
    expect(modelToPick({ provider: "openai", model: "x", baseUrl: "https://llm.acme.com/v1" })).toBeUndefined();
  });
});
