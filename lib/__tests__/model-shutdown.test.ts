import { beforeEach, describe, expect, it, vi } from "vitest";
import { canDismiss, dateInWords, daysBetween, modelName, readDismissed, rememberDismissed } from "@/lib/model-shutdown";

beforeEach(() => localStorage.clear());

describe("canDismiss", () => {
  const retirement = { on: "2027-01-14", use: "gpt-6-luna", retired: false };

  // B — Boundary: 8 days out it can wait, 7 days out it can't, and never once it has happened
  it("returns true more than 7 days before the date", () => {
    expect(canDismiss(retirement, "2027-01-06")).toBe(true);
  });

  it("returns false from the 7th day before the date onward", () => {
    expect(canDismiss(retirement, "2027-01-07")).toBe(false);
    expect(canDismiss(retirement, "2027-02-01")).toBe(false);
  });
});

describe("dismissal storage", () => {
  // O — One: a dismissal is remembered for that model only
  it("remembers a dismissal per model", () => {
    rememberDismissed("gpt-4o");
    expect(readDismissed("gpt-4o")).toBe(true);
    expect(readDismissed("gpt-4o-mini")).toBe(false);
  });

  // E — Exceptions: storage that throws reads as not dismissed and never breaks the page
  it("reads as not dismissed when localStorage throws", () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(readDismissed("gpt-4o")).toBe(false);
    spy.mockRestore();
  });
});

describe("daysBetween", () => {
  // Z — Zero: the same day is zero days apart
  it("returns 0 for the same day", () => {
    expect(daysBetween("2026-12-30", "2026-12-30")).toBe(0);
  });

  // B — Boundary: counts across a month end
  it("counts across a month end", () => {
    expect(daysBetween("2026-12-30", "2027-01-14")).toBe(15);
  });
});

describe("dateInWords", () => {
  // O — One: the same year as today leaves the year out
  it("writes the month and day when the year is this year", () => {
    expect(dateInWords("2027-01-14", "2027-01-01")).toBe("January 14");
  });

  // B — Boundary: a different year is written out
  it("adds the year when it is not this year", () => {
    expect(dateInWords("2027-01-14", "2026-12-30")).toBe("January 14, 2027");
  });
});

describe("modelName", () => {
  // O — One: a listed model shows its label
  it("returns the catalog label for a listed model", () => {
    expect(modelName("gpt-6-luna")).toBe("GPT-6 Luna");
  });

  // E — Exceptions: an unlisted model shows its id
  it("returns the id for a model the catalog does not list", () => {
    expect(modelName("my-own-model")).toBe("my-own-model");
  });
});
