import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

  it("starts with nothing ticked when the profile already covers it", async () => {
    const profile = { writing_rules: ["Be brief."], experience: [{ company: "Harborline \u2014 Growth", role: "Director", start: "2022", end: null, bullets: [] }] };
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/profile" ? profile : {}), { status: 200 })));
    render(<ProfileAiSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Bring in answers" }));
    fireEvent.change(screen.getByLabelText("Answer from ChatGPT"), { target: { value: '{"writingStyle": ["Keep it short."], "workHistory": [{"company": "Harborline", "role": "Design Lead"}]}' } });
    fireEvent.click(screen.getByRole("button", { name: "Read 1 answer" }));

    expect(await screen.findByRole("button", { name: "Nothing to save" })).toBeDisabled();
    expect(screen.getByText(/Looks like Director at Harborline \u2014 Growth/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Save Harborline, Design Lead" })).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(screen.getByRole("checkbox", { name: "Save Keep it short." }));
    expect(screen.getByRole("button", { name: "Save 1 answer" })).toBeEnabled();
  });

  describe("staying up to date", () => {
    const page = async (first: object) => {
      const saved: { current: object } = { current: first };
      vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/api/profile" && init?.method === "PUT") saved.current = JSON.parse(String(init.body));
        return new Response(JSON.stringify(url === "/api/profile" ? saved.current : {}), { status: 200 });
      }));
      render(<ProfileAiSettings />);
      await screen.findByLabelText("Rule 1");
      return saved;
    };
    const comeBack = () => act(async () => { window.dispatchEvent(new Event("focus")); });

    it("shows changes made elsewhere when the person comes back", async () => {
      const saved = await page({ writing_rules: ["Old"] });
      saved.current = { writing_rules: ["New"] };
      await comeBack();
      await waitFor(() => expect(screen.getByLabelText("Rule 1")).toHaveValue("New"));
    });

    it("never replaces an unsaved edit", async () => {
      const saved = await page({ writing_rules: ["Old"] });
      fireEvent.change(screen.getByLabelText("Rule 1"), { target: { value: "Mine" } });
      saved.current = { writing_rules: ["New"] };
      await comeBack();
      expect(screen.getByLabelText("Rule 1")).toHaveValue("Mine");
    });

    it("keeps what it shows when the profile can't be read", async () => {
      const saved = await page({ writing_rules: ["Old"] });
      saved.current = {};
      await comeBack();
      expect(screen.getByLabelText("Rule 1")).toHaveValue("Old");
    });

    it("after an import shows what is saved, including changes made elsewhere", async () => {
      const saved = await page({ writing_rules: ["Old rule"] });
      fireEvent.click(screen.getByRole("button", { name: "Bring in answers" }));
      fireEvent.change(screen.getByLabelText("Answer from ChatGPT"), { target: { value: '{"writingStyle": ["Plain words"]}' } });
      fireEvent.click(screen.getByRole("button", { name: "Read 1 answer" }));
      fireEvent.click(await screen.findByRole("checkbox", { name: "Save Plain words" }));
      saved.current = { writing_rules: ["Old rule", "Added elsewhere"] };
      fireEvent.click(screen.getByRole("button", { name: "Save 1 answer" }));
      fireEvent.click(await screen.findByRole("button", { name: "Done" }));
      expect(await screen.findByLabelText("Rule 3")).toHaveValue("Plain words");
      expect(screen.getByLabelText("Rule 2")).toHaveValue("Added elsewhere");
    });
  });
});
