import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cheapestModel, defaultModelFor, modelsFor, priceLabel, requestSettings, retirementOf, searchPriceLabel } from "@/lib/ai-models";
import { HOSTED_PROVIDERS } from "@/lib/ai-providers";
import { catalogProblems } from "../../scripts/lib/ai-model-check.mjs";
import catalog from "@/lib/ai-models.json";

describe("ai-models lookups", () => {
  // Z — Zero: providers and models we know nothing about never get a made-up answer
  it("returns nothing for a provider or model that isn't listed", () => {
    expect(modelsFor("custom")).toEqual([]);
    expect(cheapestModel("custom")).toBeUndefined();
    expect(requestSettings("my-local-model")).toEqual({ body: {}, extraOutputTokens: 0 });
    expect(retirementOf("my-local-model")).toBeUndefined();
  });

  // O — One
  it("formats a price per million tokens", () => {
    expect(priceLabel({ id: "x", label: "X", input: 0.1, output: 0.5 })).toBe("$0.10 in, $0.50 out per 1M tokens");
  });

  it("says when a model is also free on a free tier", () => {
    expect(priceLabel({ id: "x", label: "X", input: 0.3, output: 2.5, freeTier: true })).toBe("Free tier, then $0.30 in, $2.50 out per 1M tokens");
  });

  // M — Many: cheapest is worked out from the prices, so it can't disagree with them
  it("picks the lowest-priced model for each hosted provider", () => {
    for (const { value } of HOSTED_PROVIDERS) {
      const cheapest = cheapestModel(value)!;
      for (const m of modelsFor(value)) expect(cheapest.input + cheapest.output).toBeLessThanOrEqual(m.input + m.output);
    }
  });

  // B — Boundary: a model retires on its date, not the day before
  it("tells a retiring model from a retired one", () => {
    expect(retirementOf("gpt-4o", "2027-01-13")).toEqual({ on: "2027-01-14", use: "gpt-6-luna", retired: false });
    expect(retirementOf("gpt-4o", "2027-01-14")?.retired).toBe(true);
  });
});

describe("searchPriceLabel", () => {
  it("gives the plain rate when there are no free credits", () => {
    expect(searchPriceLabel("anthropic")).toBe("$10 per 1,000 web searches");
  });

  it("works out how many searches the monthly credits cover", () => {
    expect(searchPriceLabel("brave")).toBe("$5 per 1,000 web searches, with about 1,000 free each month");
  });
});

describe("the catalog file", () => {
  it("lists every hosted provider's default, and never a retiring one", () => {
    for (const { value, defaultModel } of HOSTED_PROVIDERS) {
      expect(defaultModel).toBe(defaultModelFor(value));
      expect(modelsFor(value).map((m) => m.id)).toContain(defaultModel);
      expect(retirementOf(defaultModel)).toBeUndefined();
    }
  });

  it("points every retiring model at one that is listed", () => {
    for (const provider of Object.values(catalog.providers)) {
      const ids = provider.models.map((m) => m.id);
      for (const { use } of Object.values(provider.retiring)) expect(ids).toContain(use);
    }
  });

  it("matches the defaults the provider guide shows", () => {
    const guide = readFileSync("docs/reference/ai-providers.md", "utf8");
    for (const { defaultModel } of HOSTED_PROVIDERS) expect(guide).toContain(`| \`${defaultModel}\` |`);
  });
});

describe("catalogProblems", () => {
  const model = { id: "a", label: "A", input: 1, output: 2 };
  const fresh = (over = {}) => ({ checkedOn: "2026-12-01", providers: { p: { default: "a", models: [model], retiring: {}, ...over } } });

  it("finds nothing in a recently checked catalog", () => {
    expect(catalogProblems(fresh(), "2026-12-23")).toEqual([]);
  });

  it("reports a catalog nobody has checked in over 45 days", () => {
    expect(catalogProblems(fresh(), "2027-01-15")).toEqual([]);
    expect(catalogProblems(fresh(), "2027-01-16")[0]).toContain("last checked");
  });

  it("reports a default that is missing or retiring", () => {
    expect(catalogProblems(fresh({ default: "b" }), "2026-12-23")[0]).toContain("b");
    expect(catalogProblems(fresh({ retiring: { a: { on: "2027-06-01", use: "a" } } }), "2026-12-23")[0]).toContain("2027-06-01");
  });
});
