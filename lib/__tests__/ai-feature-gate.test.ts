import { beforeEach, describe, expect, it, vi } from "vitest";
import { mayRunByItself, refuseIfOff } from "@/lib/ai-feature-gate";
import { readDataFile } from "@/lib/data-store";

vi.mock("@/lib/data-store", () => ({ readDataFile: vi.fn() }));

const saved = (ai_features: object) => vi.mocked(readDataFile).mockResolvedValue(JSON.stringify({ ai_features }));
const fails = (message: string) => vi.mocked(readDataFile).mockRejectedValue(new Error(message));

beforeEach(() => {
  vi.mocked(readDataFile).mockReset();
});

describe("mayRunByItself", () => {
  // Z
  it("returns true when nothing was ever saved", async () => {
    for (const message of ['Document "config" not found', "GitHub read error 404: Not Found"]) {
      fails(message);
      expect(await mayRunByItself("score")).toBe(true);
    }
  });

  // O, M
  it("returns true only for the deckhand choice", async () => {
    for (const [choice, expected] of [["deckhand", true], ["ask", false], ["bots", false], ["off", false]] as const) {
      saved({ score: choice });
      expect(await mayRunByItself("score")).toBe(expected);
    }
  });

  // E: an unreadable config must not spend money
  it("returns false when the settings can't be read", async () => {
    fails("Supabase read of \"config\" failed: timeout");
    expect(await mayRunByItself("summary")).toBe(false);
  });
});

describe("refuseIfOff", () => {
  it("returns null when the choice is anything but off", async () => {
    saved({ score: "bots" });
    expect(await refuseIfOff("score")).toBeNull();
  });

  it("returns a 403 that names the feature and where to turn it on", async () => {
    saved({ chat: "off" });

    const response = (await refuseIfOff("chat"))!;

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "Ask Deckhand is turned off. Turn it on in AI & bots > Usage and cost." });
  });

  // E: neither off nor on: the person is told to try again
  it("returns a 503 when the settings can't be read", async () => {
    fails("GitHub read error 500: boom");
    expect((await refuseIfOff("chat"))!.status).toBe(503);
  });
});
