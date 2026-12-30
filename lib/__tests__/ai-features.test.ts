import { describe, expect, it } from "vitest";
import { allowed, runsByItself, workerFor, WORKER_CHOICES, type Worker } from "@/lib/ai-features";

describe("ai features", () => {
  // Z — Zero: an install that never chose keeps working as before
  it("lets Deckhand do everything when nothing is chosen", () => {
    expect(workerFor({}, "score")).toBe("deckhand");
    expect(runsByItself({}, "score")).toBe(true);
    expect(allowed({}, "chat")).toBe(true);
  });

  // M — Many: each choice decides both questions
  it.each<[Worker, boolean, boolean]>([
    ["deckhand", true, true], ["ask", false, true], ["bots", false, true], ["off", false, false],
  ])("%s: runs by itself %s, allowed when asked %s", (score, itself, asked) => {
    expect(runsByItself({ ai_features: { score } }, "score")).toBe(itself);
    expect(allowed({ ai_features: { score } }, "score")).toBe(asked);
  });

  // B — Boundary: one feature's choice leaves the others alone
  it("changes only the feature that was chosen", () => {
    expect(allowed({ ai_features: { score: "off" } }, "summary")).toBe(true);
  });

  // E — Exception: hand-edited values that make no sense are ignored
  it("ignores a choice the feature doesn't offer", () => {
    expect(workerFor({ ai_features: { chat: "bots" } }, "chat")).toBe("deckhand");
    expect(workerFor({ ai_features: { score: "robot" as Worker } }, "score")).toBe("deckhand");
  });

  it("offers off for every feature", () => {
    for (const choices of Object.values(WORKER_CHOICES)) expect(choices).toContain("off");
  });
});
