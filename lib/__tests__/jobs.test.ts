import { describe, expect, it } from "vitest";
import { jobKey, resolveJobType } from "@/lib/jobs";

describe("jobKey", () => {
  // Z — Zero: empty strings must not collide with each other
  it("returns a non-empty string when both arguments are empty", () => {
    expect(jobKey("", "")).toBe("::");
  });

  // O — One: single valid pair produces a deterministic key
  it("returns company::role for a normal pair", () => {
    expect(jobKey("Meta", "Product Designer")).toBe("Meta::Product Designer");
  });

  // M — Many: separator prevents prefix collisions across multiple pairs
  it("produces distinct keys for pairs that share a concatenated prefix", () => {
    const a = jobKey("Meta", "Product Designer");
    const b = jobKey("Met", "aProduct Designer");
    expect(a).not.toBe(b);
  });

  // B — Boundary: special characters and whitespace are preserved as-is
  it("preserves whitespace and special characters in both parts", () => {
    expect(jobKey("A & B", "Sr. Engineer (IC)")).toBe("A & B::Sr. Engineer (IC)");
  });

  // I — Interface: output is always a string of the form `${company}::${role}`
  it("always contains exactly one :: separator", () => {
    const key = jobKey("Acme Corp", "Staff Designer");
    const parts = key.split("::");
    expect(parts).toHaveLength(2);
    expect(parts[0]).toBe("Acme Corp");
    expect(parts[1]).toBe("Staff Designer");
  });

  // E — Exception: neither argument can be undefined at the type level,
  // but the function must not throw when called with empty strings
  it("does not throw for empty-string arguments", () => {
    expect(() => jobKey("", "")).not.toThrow();
  });

  // S — Simple: end-to-end — key from one call matches key from another
  it("produces the same key for identical inputs called twice", () => {
    expect(jobKey("Stripe", "Design Lead")).toBe(jobKey("Stripe", "Design Lead"));
  });
});

describe("resolveJobType", () => {
  // Z — Zero: no type, no section hint and no text falls back to remote
  it("returns remote for an empty job in the applied section", () => {
    expect(resolveJobType("applied", {})).toBe("remote");
  });

  // O — One: with no type, the staffing section means contract
  it("returns contract for a staffing job with no type", () => {
    expect(resolveJobType("staffing", { notes: "Kforce role" })).toBe("contract");
  });

  // M — Many: every section maps without needing any text
  describe("when the type is missing and the section is known", () => {
    it("returns hybrid for the local section", () => {
      expect(resolveJobType("local", {})).toBe("hybrid");
    });

    it("returns contract for the staffing section even when the notes say remote", () => {
      expect(resolveJobType("staffing", { notes: "remote" })).toBe("contract");
    });

    it.each(["prospect", "pending", "passed", "applied"] as const)(
      "falls back to the text for the %s section",
      (section) => {
        expect(resolveJobType(section, { notes: "Hybrid, 3 days in office" })).toBe("hybrid");
      }
    );
  });

  describe("when the type is missing and the text names an arrangement", () => {
    it("returns contract for the word contract", () => {
      expect(resolveJobType("prospect", { notes: "6-month contract" })).toBe("contract");
    });

    it("returns contract for an hourly rate", () => {
      expect(resolveJobType("prospect", { salary: "$65/hr" })).toBe("contract");
    });

    it("returns contract for the word hourly", () => {
      expect(resolveJobType("prospect", { notes: "Hourly, no benefits" })).toBe("contract");
    });

    it("returns contract for the word staffing in the role", () => {
      expect(resolveJobType("prospect", { role: "Staffing UX Designer" })).toBe("contract");
    });

    it("returns hybrid for the word hybrid", () => {
      expect(resolveJobType("prospect", { notes: "hybrid" })).toBe("hybrid");
    });

    it("returns local for on-site, onsite and in-office", () => {
      expect(resolveJobType("prospect", { notes: "On-site in Chicago" })).toBe("local");
      expect(resolveJobType("prospect", { notes: "Onsite required" })).toBe("local");
      expect(resolveJobType("prospect", { notes: "in-office 5 days" })).toBe("local");
    });

    it("returns remote for the word remote", () => {
      expect(resolveJobType("prospect", { role: "Remote Product Designer" })).toBe("remote");
    });
  });

  // B — Boundary: when several arrangements appear, contract wins over hybrid, hybrid over local, local over remote
  it("prefers contract over remote when both appear in the text", () => {
    expect(resolveJobType("prospect", { notes: "Remote contract role" })).toBe("contract");
  });

  it("prefers hybrid over remote when both appear in the text", () => {
    expect(resolveJobType("prospect", { notes: "Remote-first, hybrid in NYC" })).toBe("hybrid");
  });

  // B — Boundary: a word that only contains a keyword does not match it
  it("does not treat contractor as contract", () => {
    expect(resolveJobType("prospect", { notes: "contractors welcome" })).toBe("remote");
  });

  // I — Interface: an explicit type always wins over the section and the text
  it("returns the explicit type over a staffing section", () => {
    expect(resolveJobType("staffing", { type: "remote" })).toBe("remote");
  });

  it("returns the explicit type over the words in the notes", () => {
    expect(resolveJobType("prospect", { type: "hybrid", notes: "remote only" })).toBe("hybrid");
  });

  // E — Exception: missing notes, role and salary must not throw
  it("does not throw when the text fields are missing", () => {
    expect(() => resolveJobType("prospect", {})).not.toThrow();
    expect(resolveJobType("prospect", { notes: undefined, role: undefined, salary: undefined })).toBe("remote");
  });
});
