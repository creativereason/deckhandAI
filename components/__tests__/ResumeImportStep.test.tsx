import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import ResumeImportStep from "@/components/ResumeImportStep";
import type { ResumeImport } from "@/lib/resume-import";

const importResume = vi.fn();
vi.mock("@/lib/resume-import-client", () => ({ importResume: (input: unknown) => importResume(input) }));

const result = {
  candidate: { name: "Ada Lovelace", email: "", phone: "", website: "", linkedin: "" },
  titles: [],
  profile: { experience: [{ company: "A", role: "B", start: "", end: null, bullets: [] }], education: [] },
} as unknown as ResumeImport;

afterEach(() => {
  cleanup();
  importResume.mockReset();
});

describe("ResumeImportStep", () => {
  // Z — Zero: with no AI key there is nothing to read with
  it("explains that reading a resume needs an AI key", () => {
    render(<ResumeImportStep aiReady={false} result={null} onImported={vi.fn()} />);
    expect(screen.getByText("Reading a resume needs an AI key")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  // B — Boundary: the button waits for a file or some text
  it("keeps the button off until there is something to read", () => {
    render(<ResumeImportStep aiReady result={null} onImported={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Read my resume" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Or paste the text"), { target: { value: "   " } });
    expect(screen.getByRole("button", { name: "Read my resume" })).toBeDisabled();
  });

  // O — One: a chosen file is sent and the paste box steps aside
  it("sends the chosen file and reports what it found", async () => {
    importResume.mockResolvedValue({ ok: true, result });
    const onImported = vi.fn();
    render(<ResumeImportStep aiReady result={null} onImported={onImported} />);
    const file = new File(["%PDF"], "resume.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText(/Resume file/), { target: { files: [file] } });
    expect(screen.getByLabelText("Or paste the text")).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Read my resume" }));

    await waitFor(() => expect(onImported).toHaveBeenCalledWith(result));
    expect(importResume).toHaveBeenCalledWith({ file, text: "" });
  });

  // M — Many: after a read the summary shows and the button offers a second read
  it("shows the summary of an earlier read", () => {
    render(<ResumeImportStep aiReady result={result} onImported={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("Found 1 role and 0 schools.");
    expect(screen.getByRole("button", { name: "Read it again" })).toBeInTheDocument();
  });

  // E — Exceptions: the server's reason shows under the paste box
  it("shows why the resume couldn't be read", async () => {
    importResume.mockResolvedValue({ ok: false, error: "The AI didn't return a readable profile." });
    const onImported = vi.fn();
    render(<ResumeImportStep aiReady result={null} onImported={onImported} />);
    fireEvent.change(screen.getByLabelText("Or paste the text"), { target: { value: "Ada" } });
    fireEvent.click(screen.getByRole("button", { name: "Read my resume" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("readable profile");
    expect(onImported).not.toHaveBeenCalled();
  });
});
