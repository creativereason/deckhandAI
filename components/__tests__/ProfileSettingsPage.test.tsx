import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import ProfileSettings from "@/app/settings/page";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const config = { candidate: { name: "Ada Lovelace", email: "ada@example.com" }, preferences: { titles: ["Head of Design"] } };

function mockApi() {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const body = url === "/api/ai-key" ? { configured: true, source: "stored", storable: true } : url === "/api/config" ? config : {};
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Settings > Profile", () => {
  // O — One: the setup wizard can be run again from Settings and closed without saving
  it("opens the setup wizard from saved settings and closes it", async () => {
    mockApi();
    render(<ProfileSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Run setup again" }));

    expect(await screen.findByText(/Step 1 of 8/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByText(/Step 1 of 8/)).not.toBeInTheDocument());
    expect(screen.getByLabelText("Name")).toHaveValue("Ada Lovelace");
  });
});
