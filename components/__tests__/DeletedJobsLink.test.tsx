import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { BoardToolbar } from "@/components/board/BoardToolbar";

const noop = () => {};
function renderToolbar(deletedJobs: boolean) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ scraping: { canScrape: false }, deletedJobs })));
  vi.stubGlobal("fetch", fetchMock);
  render(<BoardToolbar layout="list" onLayout={noop} search="" onSearch={noop} onAdd={noop} />);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("BoardToolbar deleted jobs link", () => {
  it("links to the deleted jobs page when this install keeps them", async () => {
    renderToolbar(true);
    expect(await screen.findByRole("link", { name: "Deleted jobs" })).toHaveAttribute("href", "/deleted");
  });

  it("shows no link when this install doesn't keep them", async () => {
    const fetchMock = renderToolbar(false);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((done) => setTimeout(done, 0));
    expect(screen.queryByRole("link", { name: "Deleted jobs" })).not.toBeInTheDocument();
  });
});
