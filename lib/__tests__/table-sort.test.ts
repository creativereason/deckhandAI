import { describe, expect, it } from "vitest";
import { nextSort, sortRows, type SortState } from "@/lib/table-sort";

type Row = { company: string; fit: string; status: string; date: string };

const getValue = (row: Row, column: string): string => row[column as keyof Row];

const row = (company: string, fit = "", status = "", date = ""): Row => ({ company, fit, status, date });

const companies = (rows: Row[]) => rows.map((r) => r.company);

describe("nextSort", () => {
  // Z — Zero: with no current sort, any column starts ascending
  it("returns ascending on the clicked column when there is no current sort", () => {
    expect(nextSort(null, "company")).toEqual({ column: "company", dir: "asc" });
  });

  // O — One: clicking a different column starts that column ascending
  it("returns ascending on the new column when the current sort is on another column", () => {
    const current: SortState = { column: "company", dir: "desc" };
    expect(nextSort(current, "date")).toEqual({ column: "date", dir: "asc" });
  });

  // M — Many: clicking the same column again toggles the direction
  it("toggles from ascending to descending on the same column", () => {
    expect(nextSort({ column: "fit", dir: "asc" }, "fit")).toEqual({ column: "fit", dir: "desc" });
  });

  // B — Boundary: the toggle returns to ascending after a descending click
  it("toggles from descending back to ascending on the same column", () => {
    expect(nextSort({ column: "fit", dir: "desc" }, "fit")).toEqual({ column: "fit", dir: "asc" });
  });
});

describe("sortRows", () => {
  // Z — Zero: empty input sorts to an empty array on every column
  describe("when there are no rows", () => {
    it("returns an empty array for a text column", () => {
      expect(sortRows<Row>([], { column: "company", dir: "asc" }, getValue)).toEqual([]);
    });

    it("returns an empty array for the fit column", () => {
      expect(sortRows<Row>([], { column: "fit", dir: "desc" }, getValue)).toEqual([]);
    });
  });

  // O — One: a single row comes back unchanged in either direction
  describe("when there is one row", () => {
    it("returns that row for every direction and column", () => {
      const only = row("Acme", "strong", "applied", "2026-01-01");
      expect(sortRows([only], { column: "date", dir: "desc" }, getValue)).toEqual([only]);
      expect(sortRows([only], { column: "status", dir: "asc" }, getValue)).toEqual([only]);
    });
  });

  describe("text columns", () => {
    const rows = [row("beta"), row("Acme"), row("Gamma")];

    // M — Many: text sorts case-insensitively in both directions
    it("sorts company names ascending without regard to case", () => {
      expect(companies(sortRows(rows, { column: "company", dir: "asc" }, getValue))).toEqual(["Acme", "beta", "Gamma"]);
    });

    it("sorts company names descending", () => {
      expect(companies(sortRows(rows, { column: "company", dir: "desc" }, getValue))).toEqual(["Gamma", "beta", "Acme"]);
    });
  });

  describe("fit column", () => {
    const rows = [row("A", "weak"), row("B", "strong"), row("C", "caution"), row("D", "good")];

    // M — Many: fit follows strong, good, caution, weak when ascending
    it("orders strong, good, caution, weak when ascending", () => {
      expect(companies(sortRows(rows, { column: "fit", dir: "asc" }, getValue))).toEqual(["B", "D", "C", "A"]);
    });

    it("reverses the fit order when descending", () => {
      expect(companies(sortRows(rows, { column: "fit", dir: "desc" }, getValue))).toEqual(["A", "C", "D", "B"]);
    });

    // B — Boundary: matching ignores case, so "Strong" ranks as strong
    it("ranks a capitalised fit the same as a lowercase one", () => {
      const mixed = [row("X", "weak"), row("Y", "Strong")];
      expect(companies(sortRows(mixed, { column: "fit", dir: "asc" }, getValue))).toEqual(["Y", "X"]);
    });

    // E — Exception: an unknown fit sorts after every known fit when ascending
    it("puts an unknown fit last when ascending", () => {
      const withUnknown = [row("U", "maybe"), row("S", "strong")];
      expect(companies(sortRows(withUnknown, { column: "fit", dir: "asc" }, getValue))).toEqual(["S", "U"]);
    });

    // BUG (found while writing this suite, not fixed here): an unknown fit ranks 99, so
    // descending order puts it first. `it.fails` keeps the suite green and flips to a
    // failure once the bug is fixed: then remove `.fails`.
    it.fails("puts an unknown fit last when descending (BUG: it sorts first)", () => {
      const withUnknown = [row("U", "maybe"), row("S", "strong")];
      expect(companies(sortRows(withUnknown, { column: "fit", dir: "desc" }, getValue))).toEqual(["S", "U"]);
    });
  });

  describe("status column", () => {
    const rows = [row("A", "", "declined"), row("B", "", "applied"), row("C", "", "interview")];

    it("orders applied, interview, declined when ascending", () => {
      expect(companies(sortRows(rows, { column: "status", dir: "asc" }, getValue))).toEqual(["B", "C", "A"]);
    });

    it("reverses the status order when descending", () => {
      expect(companies(sortRows(rows, { column: "status", dir: "desc" }, getValue))).toEqual(["A", "C", "B"]);
    });
  });

  describe("date column", () => {
    const rows = [row("Old", "", "", "2025-12-01"), row("New", "", "", "2026-01-05"), row("Mid", "", "", "2026-01-01")];

    // M — Many: dates order chronologically in both directions
    it("orders oldest first when ascending", () => {
      expect(companies(sortRows(rows, { column: "date", dir: "asc" }, getValue))).toEqual(["Old", "Mid", "New"]);
    });

    it("orders newest first when descending", () => {
      expect(companies(sortRows(rows, { column: "date", dir: "desc" }, getValue))).toEqual(["New", "Mid", "Old"]);
    });

    // B — Boundary: a missing date is last in ascending order
    it("puts a missing date last when ascending", () => {
      const withMissing = [row("None", "", "", ""), ...rows];
      expect(companies(sortRows(withMissing, { column: "date", dir: "asc" }, getValue)).at(-1)).toBe("None");
    });

    // B — Boundary: a missing date is still last when descending
    it("puts a missing date last when descending", () => {
      const withMissing = [row("None", "", "", ""), ...rows];
      expect(companies(sortRows(withMissing, { column: "date", dir: "desc" }, getValue)).at(-1)).toBe("None");
    });

    // E — Exception: two missing dates compare equal and keep their input order
    it("keeps the input order of two rows with no date", () => {
      const twoMissing = [row("First"), row("Second")];
      expect(companies(sortRows(twoMissing, { column: "date", dir: "asc" }, getValue))).toEqual(["First", "Second"]);
    });
  });

  // I — Interface: the caller's array is never reordered
  it("does not mutate the input array", () => {
    const rows = [row("beta"), row("Acme")];
    const snapshot = [...rows];
    sortRows(rows, { column: "company", dir: "asc" }, getValue);
    expect(rows).toEqual(snapshot);
    expect(rows[0]).toBe(snapshot[0]);
  });
});
