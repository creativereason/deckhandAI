import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import ProfileAiSettings from "@/app/settings/profile-ai/page";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Settings > Experience import", () => {
  it("opens the import and shows what was added without a reload", async () => {
    let profile = { name: "Ada" };
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/profile" && init?.method === "PUT") profile = JSON.parse(String(init.body));
      return new Response(JSON.stringify(url === "/api/profile" ? profile : {}), { status: 200 });
    }));
    render(<ProfileAiSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Bring in answers" }));
    fireEvent.change(screen.getByLabelText("Answer from ChatGPT"), { target: { value: '{"writingStyle": ["Plain"]}' } });
    fireEvent.click(screen.getByRole("button", { name: "Read 1 answer" }));
    fireEvent.click(await screen.findByRole("button", { name: "Save 1 answer" }));
    fireEvent.click(await screen.findByRole("button", { name: "Done" }));

    expect(await screen.findByLabelText("Rule 1")).toHaveValue("Plain");
    expect(profile).toEqual({ name: "Ada", writing_rules: ["Plain"] });
  });
});
