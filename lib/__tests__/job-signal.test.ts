import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getAppliedIcon,
  getProspectIcon,
  getSignalLabel,
  iconSortKey,
} from "@/lib/job-signal";

const NOW = new Date("2026-12-31T00:00:00Z");

const applied = (overrides: Partial<Parameters<typeof getAppliedIcon>[0]> = {}) => ({
  status: "applied" as const,
  date: "",
  notes: "",
  isGhost: false,
  ...overrides,
});

describe("getAppliedIcon", () => {
  beforeEach(() => {
    // Only Date is faked, so timers and promises keep running normally.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // Z — Zero: an application with no date yet is active
  it("returns the active icon when the job has no date", () => {
    expect(getAppliedIcon(applied())).toBe("🟢");
  });

  // O — One: a recent application is active
  it("returns the active icon for an application made today", () => {
    expect(getAppliedIcon(applied({ date: "2026-12-31" }))).toBe("🟢");
  });

  describe("when the job is marked as a ghost", () => {
    it("returns the ghost icon regardless of status", () => {
      expect(getAppliedIcon(applied({ isGhost: true, status: "interview" }))).toBe("👻");
    });

    it("returns the ghost icon regardless of date", () => {
      expect(getAppliedIcon(applied({ isGhost: true, date: "2020-01-01" }))).toBe("👻");
    });

    it("returns the ghost icon even when the application was declined", () => {
      expect(getAppliedIcon(applied({ isGhost: true, status: "declined" }))).toBe("👻");
    });
  });

  describe("when the application was declined", () => {
    it("returns the red icon", () => {
      expect(getAppliedIcon(applied({ status: "declined" }))).toBe("🔴");
    });
  });

  describe("when the application is in screening, interview or offer", () => {
    it.each(["screening", "interview", "offer"] as const)("returns the needs-attention icon for %s", (status) => {
      expect(getAppliedIcon(applied({ status }))).toBe("⚡");
    });

    it("returns the needs-attention icon even when the date is older than 14 days", () => {
      expect(getAppliedIcon(applied({ status: "screening", date: "2026-11-01" }))).toBe("⚡");
    });
  });

  describe("when the application is still only applied", () => {
    // B — Boundary: exactly 14 days old is not yet stale
    it("returns the active icon at exactly 14 days", () => {
      expect(getAppliedIcon(applied({ date: "2026-12-17" }))).toBe("🟢");
    });

    // B — Boundary: one day past 14 days is stale
    it("returns the stale icon at 15 days", () => {
      expect(getAppliedIcon(applied({ date: "2026-12-16" }))).toBe("🟡");
    });

    it("returns the stale icon for an application months old", () => {
      expect(getAppliedIcon(applied({ date: "2026-01-01" }))).toBe("🟡");
    });
  });
});

describe("getProspectIcon", () => {
  // M — Many: each fit maps to its own icon
  it("maps strong to the needs-attention icon", () => {
    expect(getProspectIcon({ fit: "strong" })).toBe("⚡");
  });

  it("maps good to the active icon", () => {
    expect(getProspectIcon({ fit: "good" })).toBe("🟢");
  });

  it("maps caution to the stale icon", () => {
    expect(getProspectIcon({ fit: "caution" })).toBe("🟡");
  });

  it("maps weak to the red icon", () => {
    expect(getProspectIcon({ fit: "weak" })).toBe("🔴");
  });
});

describe("iconSortKey", () => {
  // Z — Zero: an empty icon sorts after every known icon
  it("returns the last sort key for an empty string", () => {
    expect(iconSortKey("")).toBe("9");
  });

  // O — One: a known icon returns its rank
  it("returns 0 for the needs-attention icon", () => {
    expect(iconSortKey("⚡")).toBe("0");
  });

  // M — Many: sorting by key puts attention first and declined last
  it("orders the icons from needs attention to declined", () => {
    const icons = ["🔴", "🟡", "👻", "🟢", "⚡"];
    const sorted = [...icons].sort((a, b) => iconSortKey(a).localeCompare(iconSortKey(b)));
    expect(sorted).toEqual(["⚡", "🟢", "🟡", "👻", "🔴"]);
  });

  // E — Exception: an unknown icon sorts after every known one instead of throwing
  it("returns the last sort key for an unknown icon", () => {
    expect(iconSortKey("❓")).toBe("9");
  });
});

describe("getSignalLabel", () => {
  // Z — Zero: an unknown icon has no label
  it("returns an empty label for an unknown icon", () => {
    expect(getSignalLabel("❓")).toBe("");
  });

  // O — One: the applied labels are the default context
  it("labels the applied icons when no context is given", () => {
    expect(getSignalLabel("⚡")).toBe("Needs attention");
    expect(getSignalLabel("🟡")).toBe("Stale");
  });

  // M — Many: the prospect context uses fit wording
  it("labels the prospect icons with fit wording", () => {
    expect(getSignalLabel("⚡", "prospect")).toBe("Strong fit");
    expect(getSignalLabel("🟢", "prospect")).toBe("Good fit");
    expect(getSignalLabel("🟡", "prospect")).toBe("Caution");
    expect(getSignalLabel("🔴", "prospect")).toBe("Poor fit");
  });

  // B — Boundary: an icon that only exists for applied jobs has no prospect label
  it("returns an empty label for the ghost icon in the prospect context", () => {
    expect(getSignalLabel("👻", "prospect")).toBe("");
  });

  // I — Interface: the applied labels apply to the applied context and nothing else
  it("labels the ghost icon as a ghost job in the applied context", () => {
    expect(getSignalLabel("👻", "applied")).toBe("Ghost job");
  });
});
