import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultDeps } from "@/lib/job-search";
import { aiModel, aiProvider, fetchGenerate } from "@/lib/model";
import { jobRepository } from "@/lib/jobs-repository";
import { searchWeb } from "@/lib/web-search";

vi.mock("@/lib/jobs-repository", () => ({ jobRepository: vi.fn(() => ({})) }));
vi.mock("@/lib/config-repository", () => ({ readConfig: vi.fn() }));
vi.mock("@/lib/ai-key", () => ({ hasAiKey: vi.fn(), resolveAiKey: vi.fn() }));
vi.mock("@/lib/web-search", () => ({ searchWeb: vi.fn() }));
vi.mock("@/lib/model", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/model")>()), fetchGenerate: vi.fn() }));

afterEach(() => {
  delete process.env.AI_PROVIDER;
  delete process.env.AI_MODEL;
});

describe("defaultDeps", () => {
  it("writes as the job-search actor, so the event log says where jobs came from", () => {
    defaultDeps().repository();

    expect(jobRepository).toHaveBeenCalledWith("job-search");
  });

  it("wires Brave and the AI provider", async () => {
    const deps = defaultDeps();
    await deps.searchBrave("design jobs");
    await deps.generate({ provider: "openai" }, "prompt");

    expect(searchWeb).toHaveBeenCalledWith({ query: "design jobs" });
    expect(fetchGenerate).toHaveBeenCalledWith({ provider: "openai" }, [{ role: "user", content: "prompt" }], { maxTokens: 4096 });
  });

  it("dates jobs with today's date", () => {
    expect(defaultDeps().today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("aiProvider and aiModel", () => {
  it("default to Anthropic and its default model", () => {
    expect(aiProvider()).toBe("anthropic");
    expect(aiModel()).toBe("claude-sonnet-4-6");
  });

  it("prefer env over config", () => {
    process.env.AI_PROVIDER = "grok";
    process.env.AI_MODEL = "grok-4.3";

    expect(aiProvider({ provider: "openai" })).toBe("grok");
    expect(aiModel({ model: "gpt-4o" })).toBe("grok-4.3");
  });

  it("use config when env is unset", () => {
    expect(aiProvider({ provider: "openai" })).toBe("openai");
    expect(aiModel({ model: "gpt-4o" })).toBe("gpt-4o");
  });
});
