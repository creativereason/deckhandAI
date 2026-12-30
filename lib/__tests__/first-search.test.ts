import { describe, expect, it } from "vitest";
import { firstSearchOffer } from "@/lib/first-search";
import type { AppConfig } from "@/lib/config";

const withTitles = (provider: NonNullable<AppConfig["ai"]>["provider"], titles = ["VP Design"]): AppConfig => ({
  ai: { provider },
  preferences: { titles, locations: { remote: true } },
});

describe("firstSearchOffer", () => {
  // Z — Zero
  it("offers nothing without target titles", () => {
    expect(firstSearchOffer(withTitles("anthropic", []), { hasKey: true, braveSearch: true })).toBeNull();
  });

  it("offers nothing without an AI key", () => {
    expect(firstSearchOffer(withTitles("anthropic"), { hasKey: false, braveSearch: true })).toBeNull();
  });

  // O — One
  it("offers Claude's web search with an Anthropic key, three web searches per query", () => {
    expect(firstSearchOffer(withTitles("anthropic"), { hasKey: true, braveSearch: false }))
      .toEqual({ source: "anthropic", searches: 1, maxWebSearches: 3 });
  });

  it("treats a config with no provider as Anthropic", () => {
    expect(firstSearchOffer({ preferences: { titles: ["VP Design"] } }, { hasKey: true, braveSearch: false })?.source).toBe("anthropic");
  });

  // M — Many
  it("counts every query from several titles", () => {
    expect(firstSearchOffer(withTitles("anthropic", ["VP Design", "Head of Design"]), { hasKey: true, braveSearch: false }))
      .toEqual({ source: "anthropic", searches: 2, maxWebSearches: 6 });
  });

  // B — Boundary
  it("uses Brave for other providers when it's set up", () => {
    expect(firstSearchOffer(withTitles("grok"), { hasKey: true, braveSearch: true }))
      .toEqual({ source: "brave", searches: 1, maxWebSearches: 1 });
  });

  it("lets a keyless provider use Brave", () => {
    expect(firstSearchOffer(withTitles("ollama"), { hasKey: false, braveSearch: true })?.source).toBe("brave");
  });

  it("quotes Brave's cost when an Anthropic user chose Brave", () => {
    expect(firstSearchOffer({ ...withTitles("anthropic"), search_source: "brave" }, { hasKey: true, braveSearch: true }))
      .toEqual({ source: "brave", searches: 1, maxWebSearches: 1 });
  });

  // E — Exception
  it("offers nothing for other providers without Brave", () => {
    expect(firstSearchOffer(withTitles("openai"), { hasKey: true, braveSearch: false })).toBeNull();
  });
});

describe("firstSearchOffer with a provider's own search", () => {
  const config = { ai: { provider: "grok" as const, model: "grok-4.3" }, preferences: { titles: ["VP Design"] } };

  it("offers Grok's search and counts up to three web searches each", () => {
    expect(firstSearchOffer(config, { hasKey: true, braveSearch: false })).toEqual({ source: "grok", searches: 1, maxWebSearches: 3 });
  });
});
