import { describe, expect, it } from "vitest";
import { botStatus, checkInText, daysSince } from "@/lib/bot-status";

const NOW = new Date("2026-12-30T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

describe("botStatus", () => {
  describe("when the bot has never checked in", () => {
    it("returns unused when lastUsedAt is null", () => {
      expect(botStatus(null, NOW)).toBe("unused");
    });

    it("returns unused when lastUsedAt is not a date", () => {
      expect(botStatus("not a date", NOW)).toBe("unused");
    });
  });

  describe("when the bot checked in recently", () => {
    it("returns working when it checked in a moment ago", () => {
      expect(botStatus(ago(60_000), NOW)).toBe("working");
    });

    it("returns working when it checked in exactly 3 days ago", () => {
      expect(botStatus(ago(3 * DAY), NOW)).toBe("working");
    });
  });

  describe("when the bot has been quiet for more than 3 days", () => {
    it("returns quiet one millisecond past 3 days", () => {
      expect(botStatus(ago(3 * DAY + 1), NOW)).toBe("quiet");
    });

    it("returns quiet for 4 days", () => {
      expect(botStatus(ago(4 * DAY), NOW)).toBe("quiet");
    });
  });
});

describe("daysSince", () => {
  it("returns whole days elapsed", () => {
    expect(daysSince(ago(4 * DAY + 5 * 60 * 60 * 1000), NOW)).toBe(4);
  });
});

describe("checkInText", () => {
  it("says never when there is no check-in", () => {
    expect(checkInText(null, NOW)).toBe("Never");
  });

  it("says today with the time when the check-in is on the same day", () => {
    const sameDay = new Date(2026, 11, 30, 6, 10).toISOString();
    const now = new Date(2026, 11, 30, 12, 0);
    expect(checkInText(sameDay, now)).toMatch(/^Today, 6:10/);
  });

  it("says yesterday when the check-in was the day before", () => {
    const yesterday = new Date(2026, 11, 29, 23, 0).toISOString();
    expect(checkInText(yesterday, new Date(2026, 11, 30, 8, 0))).toBe("Yesterday");
  });

  it("says how many days ago for older check-ins", () => {
    expect(checkInText(ago(4 * DAY), NOW)).toBe("4 days ago");
  });
});
