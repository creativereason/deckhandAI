import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { BotSearchSection } from "@/components/find-jobs/BotSearchSection";
import type { AgentRecord } from "@/lib/agents";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const BOT: AgentRecord = { id: "1", name: "Muse", keyPrefix: "dk_abc", scopes: [], createdAt: "2026-12-01T00:00:00Z", revokedAt: null, lastUsedAt: null };

function renderSection() {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ available: false }), { status: 200 })));
  render(<BotSearchSection bots={[BOT]} />);
}

describe("BotSearchSection links", () => {
  // E — exception: the outline button keeps its border, so the link is not transparent-bordered
  it("draws Add a bot with the outline border, not the transparent one", () => {
    renderSection();
    const link = screen.getByRole("link", { name: /Add a bot/ });
    expect(link.className).toContain("border-input");
    expect(link.className).not.toContain("border-transparent");
  });

  // O — one: "See who does what" opens the page of that name
  it("points See who does what at /ai/who-does-what", () => {
    renderSection();
    expect(screen.getByRole("link", { name: "See who does what" })).toHaveAttribute("href", "/ai/who-does-what");
  });
});
