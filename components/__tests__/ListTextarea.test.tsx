import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useState } from "react";
import { ListTextarea } from "@/components/profile/ListTextarea";

function Harness({ initial, separator, spy }: { initial: string[]; separator: "lines" | "commas"; spy?: (v: string[]) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <ListTextarea aria-label="List" separator={separator} value={value} onChange={(v) => { setValue(v); spy?.(v); }} />
      <button onClick={() => setValue(["Replaced"])}>Replace</button>
    </>
  );
}

const box = () => screen.getByLabelText("List");
afterEach(cleanup);

describe("ListTextarea", () => {
  // Z — Zero: an empty list shows an empty box
  it("starts empty for an empty list", () => {
    render(<Harness initial={[]} separator="commas" />);
    expect(box()).toHaveValue("");
  });

  // O — One: a comma-separated list joins with a comma and a space
  it("shows a list joined by its separator", () => {
    render(<Harness initial={["Research", "Systems"]} separator="commas" />);
    expect(box()).toHaveValue("Research, Systems");
  });

  // M — Many: a trailing comma stays while the person types the next item
  it("keeps a trailing comma as typed and reports the parsed list", () => {
    const spy = vi.fn();
    render(<Harness initial={[]} separator="commas" spy={spy} />);
    fireEvent.change(box(), { target: { value: "Research," } });
    expect(box()).toHaveValue("Research,");
    expect(spy).toHaveBeenLastCalledWith(["Research"]);
  });

  // B — Boundary: an empty new line stays in a line list
  it("keeps an empty new line in a line list", () => {
    render(<Harness initial={["One"]} separator="lines" />);
    fireEvent.change(box(), { target: { value: "One\n" } });
    expect(box()).toHaveValue("One\n");
  });

  // I — Interface: a change from outside replaces what is shown
  it("shows a list that changes from outside", () => {
    render(<Harness initial={["One"]} separator="lines" />);
    fireEvent.click(screen.getByRole("button", { name: "Replace" }));
    expect(box()).toHaveValue("Replaced");
  });
});
