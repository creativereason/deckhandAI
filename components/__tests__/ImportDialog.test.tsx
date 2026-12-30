import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import ImportDialog from "@/components/import/ImportDialog";

type Call = [string, RequestInit | undefined];

function mockApi({ config = {}, profile = {}, outcome = "saved", match }: { config?: object; profile?: object; outcome?: string; match?: object } = {}) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    let body: unknown = url === "/api/config" ? config : profile;
    if (init?.method === "PUT") body = { ok: true };
    if (url === "/api/jobs/import") {
      const sent = JSON.parse(String(init?.body));
      body = { results: sent.jobs.map((j: { company: string; role: string }) => ({ company: j.company, role: j.role, outcome: sent.preview ? "new" : outcome, match })) };
    }
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const writes = (fetchMock: ReturnType<typeof mockApi>) =>
  (fetchMock.mock.calls as Call[]).filter(([, init]) => init?.method === "PUT" || (init?.method === "POST" && !JSON.parse(String(init.body)).preview));

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const paste = (label: RegExp, value: object | string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value: typeof value === "string" ? value : JSON.stringify(value) } });
const open = (props: Partial<React.ComponentProps<typeof ImportDialog>> = {}) =>
  render(<ImportDialog onClose={vi.fn()} onSaved={vi.fn()} {...props} />);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ImportDialog", () => {
  // Z
  it("has nothing to read until something is pasted", () => {
    mockApi();
    open();
    expect(screen.getByRole("button", { name: "Read answers" })).toBeDisabled();
  });

  // E
  it("says so when a paste has no readable answers", () => {
    mockApi();
    open();
    paste(/Answer from ChatGPT/, "I don't know you.");
    click("Read 1 answer");
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't find any answers");
  });

  // O
  it("writes nothing until Save, and the button says how much", async () => {
    const fetchMock = mockApi();
    const onSaved = vi.fn();
    open({ onSaved });
    paste(/Answer from ChatGPT/, { dealBreakers: ["Ad tech"], jobs: [{ company: "Acme", role: "PM" }] });
    click("Read 1 answer");
    const save = await screen.findByRole("button", { name: "Save 1 answer and 1 job" });
    expect(writes(fetchMock)).toEqual([]);

    fireEvent.click(save);
    expect(await screen.findByText("1 job added to your Inbox.")).toBeInTheDocument();
    expect(writes(fetchMock).map(([url]) => url)).toEqual(["/api/config", "/api/jobs/import"]);
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ dealBreakers: ["Ad tech"] }));
  });

  // M
  it("folds the first answer away when another is added, and reads both", async () => {
    mockApi();
    open();
    paste(/Answer from ChatGPT/, { minSalary: 185000 });
    click("Add another answer");
    paste(/Answer from Claude/, { minSalary: 175000 });
    expect(screen.getByRole("button", { name: "Remove ChatGPT answer" })).toBeInTheDocument();
    click("Read 2 answers");

    expect(await screen.findByText("Minimum salary doesn't match")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nothing to save" })).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: /\$175,000/ }));
    expect(screen.getByRole("button", { name: "Save 1 answer" })).toBeEnabled();
  });

  // B
  it("leaves a job that is already tracked unticked and says where it is", async () => {
    mockApi({ match: { match: "same", section: "passed", archived: false, company: "Acme", role: "PM" } });
    open();
    paste(/Answer from ChatGPT/, { jobs: [{ company: "Acme", role: "PM" }] });
    click("Read 1 answer");
    expect(await screen.findByText(/Already in your Passed list/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Save Acme, PM" })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Nothing to save" })).toBeDisabled();
  });

  // E
  it("names what didn't save and offers to try again", async () => {
    const fetchMock = mockApi({ outcome: "failed" });
    open();
    paste(/Answer from ChatGPT/, { jobs: [{ company: "Acme", role: "PM" }] });
    click("Read 1 answer");
    fireEvent.click(await screen.findByRole("button", { name: "Save 1 job" }));
    expect(await screen.findByText(/Didn't save: Acme, PM/)).toBeInTheDocument();
    click("Try again");
    await waitFor(() => expect(writes(fetchMock)).toHaveLength(2));
  });

  it("sends only the failed jobs again, so the saved ones still say they saved", async () => {
    let call = 0;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== "/api/jobs/import") return new Response("{}", { status: 200 });
      const { jobs, preview } = JSON.parse(String(init?.body));
      const first = !preview && call++ === 0;
      const results = jobs.map((j: { company: string; role: string }, i: number) => ({ company: j.company, role: j.role, outcome: preview ? "new" : first && i === 1 ? "failed" : "saved" }));
      return new Response(JSON.stringify({ results }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    open();
    paste(/Answer from ChatGPT/, { jobs: [{ company: "Acme", role: "PM" }, { company: "Beta", role: "PM" }] });
    click("Read 1 answer");
    fireEvent.click(await screen.findByRole("button", { name: "Save 2 jobs" }));
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("2 jobs added to your Inbox.")).toBeInTheDocument();
    expect(JSON.parse(String(fetchMock.mock.calls.at(-1)?.[1]?.body)).jobs.map((j: { company: string }) => j.company)).toEqual(["Beta"]);
  });

  // I
  it("shows pasted markup as plain text", async () => {
    mockApi();
    open();
    paste(/Answer from ChatGPT/, { dealBreakers: ["<img src=x onerror=alert(1)>"] });
    click("Read 1 answer");
    expect(await screen.findByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
  });
});
