import { afterEach, describe, expect, it, vi } from "vitest";
import { patchConfig, switchAiModel } from "@/lib/config-client";

function mockConfig(stored: object, getOk = true) {
  const puts: unknown[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === "PUT") { puts.push(JSON.parse(String(init.body))); return new Response("{}"); }
    return new Response(JSON.stringify(stored), { status: getOk ? 200 : 500 });
  }));
  return puts;
}

afterEach(() => vi.unstubAllGlobals());

describe("patchConfig", () => {
  // Z
  it("writes the stored config unchanged when the patch is empty", async () => {
    const puts = mockConfig({ search_source: "brave" });
    await patchConfig({});
    expect(puts).toEqual([{ search_source: "brave" }]);
  });

  // O
  it("changes only the patched key and keeps what was saved meanwhile", async () => {
    const puts = mockConfig({ search_source: "brave", ai: { provider: "anthropic" } });
    await patchConfig({ ai: { provider: "openai" } });
    expect(puts).toEqual([{ search_source: "brave", ai: { provider: "openai" } }]);
  });

  // E
  it("writes nothing when the stored config can't be read", async () => {
    const puts = mockConfig({ error: "boom" }, false);
    await expect(patchConfig({ search_source: "brave" })).rejects.toThrow("boom");
    expect(puts).toEqual([]);
  });
});

describe("switchAiModel", () => {
  // O — One: the switch changes ai.model and keeps the rest of the stored ai settings and config
  it("saves only ai.model and keeps the other ai settings", async () => {
    const puts = mockConfig({ search_source: "brave", ai: { provider: "openai", model: "gpt-4o", base_url: null } });
    await switchAiModel("gpt-6-luna");
    expect(puts).toEqual([{ search_source: "brave", ai: { provider: "openai", model: "gpt-6-luna", base_url: null } }]);
  });

  // E — Exceptions: a failed read writes nothing
  it("writes nothing when the stored config can't be read", async () => {
    const puts = mockConfig({ error: "boom" }, false);
    await expect(switchAiModel("gpt-6-luna")).rejects.toThrow();
    expect(puts).toEqual([]);
  });
});
