import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/chat/route";
import { executeTool } from "@/lib/chat-tools";

const usage = { record: vi.fn(), done: vi.fn() };
vi.mock("@/lib/ai-feature-gate", () => ({ refuseIfOff: vi.fn().mockResolvedValue(null), mayRunByItself: vi.fn().mockResolvedValue(true) }));
vi.mock("@/lib/usage-recorder", () => ({ startUsageRun: vi.fn(() => usage) }));
vi.mock("@/lib/config-repository", () => ({ readConfig: vi.fn().mockResolvedValue({}) }));
vi.mock("@/lib/chat-tools", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/chat-tools")>()),
  executeTool: vi.fn().mockResolvedValue("{\"ok\":true}"),
}));

const ORIGINAL_ENV = { ...process.env };

const toolUse = (id: string) => ({
  stop_reason: "tool_use",
  content: [{ type: "tool_use", id, name: "update_job", input: {} }],
});
const answer = (text: string) => ({ stop_reason: "end_turn", content: [{ type: "text", text }] });

function reply(...bodies: unknown[]) {
  const fetchMock = vi.fn();
  for (const body of bodies) fetchMock.mockResolvedValueOnce({ ok: true, json: async () => body });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function ask(text: string) {
  const res = await POST(new NextRequest("http://localhost/api/chat", {
    method: "POST",
    body: JSON.stringify({ messages: [{ role: "user", content: text }] }),
  }));
  const events = (await res.text()).trim().split("\n").map((l) => JSON.parse(l) as { type: string; text?: string });
  return events.find((e) => e.type === "text")?.text ?? "";
}

beforeEach(() => {
  process.env.AI_PROVIDER = "anthropic";
  process.env.AI_API_KEY = "test";
  vi.mocked(executeTool).mockClear();
  usage.record.mockClear();
  usage.done.mockClear();
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  vi.unstubAllGlobals();
});

describe("POST /api/chat", () => {
  // S — Simple: the ordinary path still returns the model's answer
  it("returns the model's answer after a tool call", async () => {
    reply(toolUse("t1"), answer("Marked 1 job declined."));

    expect(await ask("decline it")).toBe("Marked 1 job declined.");
  });

  // B — Boundary: the regression — a model that keeps calling tools used to produce a blank reply
  it("tells the user it stopped when the model keeps calling tools past the step limit", async () => {
    reply(...Array.from({ length: 10 }, (_, i) => toolUse(`t${i}`)));

    const text = await ask("move all the jobs");

    expect(text).toMatch(/step limit/i);
    expect(text).toMatch(/10 actions/);
    expect(executeTool).toHaveBeenCalledTimes(10);
  });

  // Z — Zero: an empty final message must not render as a blank bubble
  it("never returns an empty reply", async () => {
    reply({ stop_reason: "end_turn", content: [] });

    expect(await ask("hello")).toMatch(/no reply/i);
  });

  // M — Many: a message can take several calls, and each one is recorded in the same run
  it("records the usage of every call a message makes", async () => {
    reply(
      { ...toolUse("t1"), usage: { input_tokens: 10, output_tokens: 1 } },
      { ...answer("done"), usage: { input_tokens: 20, output_tokens: 2 } },
    );

    await ask("decline it");

    expect(usage.record.mock.calls.map(([c]) => c.inputTokens)).toEqual([10, 20]);
    expect(usage.done).toHaveBeenCalledTimes(1);
  });

  // I — Interface: a tool that searches with Brave adds the search to this message's run
  it("counts a tool's Brave search under chat", async () => {
    vi.mocked(executeTool).mockImplementationOnce(async (_name, _input, hooks) => {
      hooks?.onBraveSearch?.();
      return "{}";
    });
    reply(toolUse("t1"), answer("found"));

    await ask("search");

    expect(usage.record).toHaveBeenCalledWith(expect.objectContaining({ searchService: "brave", webSearches: 1 }));
  });

  // E — Exceptions: a failed message still closes its run
  it("closes the run when the provider fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));

    await ask("hello");

    expect(usage.done).toHaveBeenCalledTimes(1);
  });

  it("records an OpenAI-compatible call", async () => {
    process.env.AI_PROVIDER = "openai";
    reply({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: "hi" } }], usage: { prompt_tokens: 4, completion_tokens: 2 } });

    await ask("hello");

    expect(usage.record).toHaveBeenCalledWith(expect.objectContaining({ provider: "openai", inputTokens: 4 }));
  });
});
