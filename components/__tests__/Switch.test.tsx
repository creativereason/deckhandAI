import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Switch } from "@/components/ui/switch";

afterEach(cleanup);

describe("Switch", () => {
  // Z
  it("starts off and is named by its label", () => {
    render(<Switch label="Daily search" />);
    expect(screen.getByRole("switch", { name: "Daily search" })).not.toBeChecked();
  });

  // O
  it("turns on when clicked and reports it", () => {
    const onChange = vi.fn();
    render(<Switch label="Daily search" onCheckedChange={onChange} />);
    fireEvent.click(screen.getByRole("switch"));
    expect(screen.getByRole("switch")).toBeChecked();
    expect(onChange).toHaveBeenCalledWith(true, expect.anything());
  });

  // E
  it("does nothing when disabled", () => {
    const onChange = vi.fn();
    render(<Switch label="Daily search" disabled onCheckedChange={onChange} />);
    fireEvent.click(screen.getByRole("switch"));
    expect(onChange).not.toHaveBeenCalled();
  });
});
