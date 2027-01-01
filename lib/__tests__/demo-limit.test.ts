// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEMO_LIMIT_MESSAGE, demoLimitFor, messageFor } from "@/lib/demo-limit";
import { fetchGenerate, streamGenerate } from "@/lib/model";
import { searchWeb } from "@/lib/web-search";

vi.mock("@/lib/usage-recorder", () => ({ startUsageRun: vi.fn(() => ({ record: vi.fn(), done: vi.fn() })) }));

const refused = (status: number) => vi.stubGlobal("fetch", vi.fn(async () => new Response('{"error":"RESOURCE_EXHAUSTED"}', { status })));
const demo = () => { vi.stubEnv("DEMO_MODE", "true"); vi.stubEnv("AI_API_KEY", "k"); };
const ask = [{ role: "user" as const, content: "hi" }];

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("demoLimitFor", () => {
  it("returns null outside the demo", () => {
    vi.stubEnv("DEMO_MODE", "");
    expect(demoLimitFor(429)).toBeNull();
  });
  it.each([402, 429])("returns the message in the demo when the status is %i", (status) => {
    demo();
    expect(demoLimitFor(status)).toBe(DEMO_LIMIT_MESSAGE);
  });
  it.each([400, 401, 500, 503])("returns null in the demo when the status is %i", (status) => {
    demo();
    expect(demoLimitFor(status)).toBeNull();
  });
});

describe("messageFor", () => {
  it("returns the demo's message only when that is the error", () => {
    expect(messageFor(new Error(DEMO_LIMIT_MESSAGE), "Try again.")).toBe(DEMO_LIMIT_MESSAGE);
    expect(messageFor(new Error("secret detail"), "Try again.")).toBe("Try again.");
  });
});

describe("the demo with its allowance used up", () => {
  it("throws the message from both kinds of AI call", async () => {
    demo();
    refused(429);
    await expect(fetchGenerate({ provider: "gemini" }, ask, { feature: "score" })).rejects.toThrow(DEMO_LIMIT_MESSAGE);
    await expect(streamGenerate({ provider: "gemini" }, ask, "cover-letter")).rejects.toThrow(DEMO_LIMIT_MESSAGE);
  });
  it("returns the message from a web search", async () => {
    demo();
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "b");
    refused(429);
    expect(await searchWeb({ query: "x" })).toEqual({ error: DEMO_LIMIT_MESSAGE });
  });
});
