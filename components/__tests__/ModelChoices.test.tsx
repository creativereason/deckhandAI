import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import ModelChoices from "@/components/settings/ModelChoices";

afterEach(cleanup);

describe("ModelChoices", () => {
  it("shows nothing for a provider with no listed models", () => {
    const { container } = render(<ModelChoices provider="custom" model="x" onPick={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("switches to the cheapest model when it is picked", () => {
    const onPick = vi.fn();
    render(<ModelChoices provider="anthropic" model="claude-sonnet-4-6" onPick={onPick} />);
    expect(screen.getByText("Lowest price")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Use Claude Haiku 5.5" }));
    expect(onPick).toHaveBeenCalledWith("claude-haiku-5-5");
  });

  it("warns when the saved model has been shut down and names the replacement", () => {
    render(<ModelChoices provider="gemini" model="gemini-2.0-flash" onPick={vi.fn()} />);
    expect(screen.getByText(/gemini-2\.0-flash was shut down/)).toBeInTheDocument();
    expect(screen.getByText(/Switch to gemini-3\.5-flash-lite/)).toBeInTheDocument();
  });

  it("shows what web search costs beside the model prices", () => {
    render(<ModelChoices provider="gemini" model="gemini-3.5-flash-lite" onPick={vi.fn()} />);
    expect(screen.getByText(/Brave Search.*\$5 per 1,000 web searches/)).toBeInTheDocument();
    cleanup();
    render(<ModelChoices provider="anthropic" model="claude-haiku-5-5" onPick={vi.fn()} />);
    expect(screen.getByText(/\$10 per 1,000 web searches/)).toBeInTheDocument();
  });

  it("offers no buttons when the environment sets the model", () => {
    render(<ModelChoices provider="openai" model="gpt-6-luna" onPick={vi.fn()} disabled />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
