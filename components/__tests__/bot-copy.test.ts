import { describe, expect, it } from "vitest";
import { quietNote, waitingText, weekText, workerText, WORK_LABELS } from "@/components/ai-page/bot-copy";
import type { BotCounts, WaitingWork } from "@/components/ai-page/bot-activity-types";

const COUNTS: BotCounts = { added: 9, kept: 4, scored: 2, refused: 0 };
const work = (overrides: Partial<WaitingWork> = {}): WaitingWork => ({ kind: "summary", waiting: 0, worker: "bots", bots: ["Muse", "Duet"], ...overrides });

describe("weekText", () => {
  it("says what was added and kept", () => {
    expect(weekText(COUNTS)).toBe("9 added, 4 kept");
  });

  it("adds repeats removed only when there were some", () => {
    expect(weekText({ ...COUNTS, refused: 3 })).toBe("9 added, 4 kept, 3 repeats removed");
  });

  it("says nothing extra for zero added", () => {
    expect(weekText({ added: 0, kept: 0, scored: 0, refused: 0 })).toBe("0 added, 0 kept");
  });
});

describe("quietNote", () => {
  it("names the bot, the days, and that it may have used up its free usage", () => {
    expect(quietNote("Grok", 4, false)).toBe("Grok hasn't checked in for 4 days. It may have used up its free usage for now.");
  });

  it("adds that the other bots can still take its work when another bot is working", () => {
    expect(quietNote("Grok", 4, true)).toBe("Grok hasn't checked in for 4 days. It may have used up its free usage for now. Your other bots can still take its work.");
  });
});

describe("waitingText", () => {
  it("says None for no waiting jobs", () => {
    expect(waitingText(0)).toBe("None");
  });

  it("counts waiting jobs", () => {
    expect(waitingText(1)).toBe("1 job");
    expect(waitingText(4)).toBe("4 jobs");
  });
});

describe("workerText", () => {
  it("lists the bots that can take the work", () => {
    expect(workerText(work({ worker: "bots", bots: ["Muse", "Duet"] }))).toBe("Muse, Duet");
  });

  it("says no bot is allowed when the bot list is empty", () => {
    expect(workerText(work({ worker: "bots", bots: [] }))).toBe("No bot is allowed to do this yet");
  });

  it("names Deckhand's AI for deckhand", () => {
    expect(workerText(work({ worker: "deckhand" }))).toBe("Deckhand's AI");
  });

  it("says only when you ask for ask", () => {
    expect(workerText(work({ worker: "ask" }))).toBe("Only when you ask");
  });

  it("says Off for off", () => {
    expect(workerText(work({ worker: "off" }))).toBe("Off");
  });
});

describe("WORK_LABELS", () => {
  it("names each kind of work in plain words", () => {
    expect(WORK_LABELS).toEqual({ summary: "Summarize new jobs", score: "Score new jobs" });
  });
});
