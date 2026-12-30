import { beforeEach, describe, expect, it, vi } from "vitest";
import { after } from "next/server";
import { aiCall, anthropicUsage } from "@/lib/usage";
import { recordUsage, startUsageRun } from "@/lib/usage-recorder";
import { usageStore } from "@/lib/usage-store";

vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/usage-store", () => ({ usageStore: vi.fn() }));

const record = vi.fn();
const call = aiCall("anthropic", "m", anthropicUsage({ input_tokens: 1, output_tokens: 1 }));
const kept = () => vi.mocked(after).mock.calls[0][0] as Promise<unknown>;

beforeEach(() => {
  vi.mocked(after).mockReset();
  record.mockReset().mockResolvedValue(undefined);
  vi.mocked(usageStore).mockReturnValue({ record, history: vi.fn() });
});

describe("recording usage", () => {
  // O
  it("writes one row naming the feature and model", async () => {
    recordUsage("score", call);
    await kept();
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ feature: "score", provider: "anthropic", model: "m", inputTokens: 1 }));
  });

  // M
  it("gives the calls of one run the same run id", async () => {
    const run = startUsageRun("chat");
    run.record(call);
    run.record(call);
    run.done();
    await kept();
    expect(record.mock.calls[0][0].runId).toBe(record.mock.calls[1][0].runId);
  });

  // B
  it("keeps the request alive until every write of the run has finished", async () => {
    let finishWrite = () => {};
    record.mockReturnValue(new Promise<void>((resolve) => { finishWrite = resolve; }));
    let settled = false;
    const run = startUsageRun("chat");
    void kept().then(() => { settled = true; });
    run.record(call);
    run.done();
    await new Promise((r) => setTimeout(r));
    expect(settled).toBe(false);
    finishWrite();
    await kept();
  });

  // E
  it("swallows a failed write after a warning", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    record.mockRejectedValue(new Error("down"));
    recordUsage("score", call);
    await expect(kept()).resolves.not.toThrow();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("swallows a store that can't be built", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(usageStore).mockImplementation(() => { throw new Error("no credentials"); });
    expect(() => recordUsage("score", call)).not.toThrow();
    await kept();
    warn.mockRestore();
  });

  it("still writes outside a request, where after() throws", async () => {
    vi.mocked(after).mockImplementation(() => { throw new Error("outside a request scope"); });
    expect(() => recordUsage("score", call)).not.toThrow();
    await new Promise((r) => setTimeout(r));
    expect(record).toHaveBeenCalled();
  });
});
