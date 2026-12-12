import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import SetupChecklist from "@/components/onboarding/SetupChecklist";
import type { ChecklistItem } from "@/lib/profile-checklist";

afterEach(cleanup);

const item = (label: string, status: ChecklistItem["status"], detail: string): ChecklistItem => ({ label, status, detail, usedFor: "fit scores" });

describe("SetupChecklist", () => {
  // Z — Zero: no items gives an empty list
  it("renders an empty list", () => {
    render(<SetupChecklist items={[]} />);
    expect(within(screen.getByRole("list", { name: "What the AI will use" })).queryAllByRole("listitem")).toHaveLength(0);
  });

  // M — Many: each item says its status in words, its detail and what it is used for
  it("names each item's status for screen readers", () => {
    render(
      <SetupChecklist
        items={[item("Target titles", "done", "2 titles"), item("Pay floor", "missing", "Not set"), item("Work history", "partial", "1 role, 1 without bullets"), item("Education", "optional", "Optional")]}
      />,
    );
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Target titles, Done: 2 titles");
    expect(rows[1]).toHaveTextContent("Pay floor, Missing: Not set");
    expect(rows[2]).toHaveTextContent("Work history, Partly done: 1 role, 1 without bullets");
    expect(rows[3]).toHaveTextContent("Education, Optional: Optional");
    expect(rows[0]).toHaveTextContent("Used for fit scores");
  });
});
