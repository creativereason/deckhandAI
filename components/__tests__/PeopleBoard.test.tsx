import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import PeopleBoard from "@/components/people/PeopleBoard";
import type { Contact } from "@/lib/contacts";
import type { JobsData } from "@/lib/jobs";

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

const job = (id: string, company: string) => ({ id, company, role: "Design Director", fit: "good", salary: "", notes: "", url: "" });
const board = { applied: [], prospect: [job("j1", "Harborline"), job("j2", "Tidewell")], local: [], staffing: [], passed: [] } as unknown as JobsData;
const contact = (over: Partial<Contact> = {}): Contact => ({
  id: "c1", createdAt: "2026-12-30T12:00:00.000Z", companyKey: "harborline", company: "Harborline", name: "Priya Raman", title: "Senior Recruiter",
  link: "", note: "", reason: "", sourceUrl: "", sourceLabel: "", origin: "you", jobId: null, messagedOn: null, ...over,
});

interface Server { contacts?: Contact[]; all?: { status: number; body: unknown }; available?: boolean; find?: Promise<unknown> }

function serve({ contacts = [contact()], all, available = true, find }: Server = {}) {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const [url, method] = [String(input), init?.method ?? "GET"];
    if (url === "/api/contacts/all") return all ? json(all.body, all.status) : json({ contacts });
    if (url === "/api/contacts/find") return json(method === "GET" ? (available ? { available, estimateUsd: 0.02 } : { available, reason: "Off" }) : ((await find) ?? { people: [], costUsd: 0.02 }));
    if (url === "/api/contacts/draft") return json({ available: false, reason: "Off" });
    if (url.startsWith("/api/contacts/company")) return json({ linkedIn: null });
    if (method === "POST") return json({ contact: contact({ ...JSON.parse(String(init!.body)), id: "c9", companyKey: "tidewell" }) }, 201);
    return json({ contacts: contacts.filter((c) => url.toLowerCase().includes(c.companyKey)) });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const searches = (fetchMock: ReturnType<typeof serve>) => fetchMock.mock.calls.filter(([url, init]) => url === "/api/contacts/find" && init?.method === "POST");
const show = (search = "", data = board) => render(<PeopleBoard board={data} search={search} />);
const press = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("PeopleBoard", () => {
  it("says how companies get here when there are none", async () => {
    serve();
    show("", { ...board, prospect: [] });
    expect(await screen.findByText("No companies yet")).toBeInTheDocument();
  });

  it("shows each company's contacts, or ways to find someone, and searches nothing by itself", async () => {
    const fetchMock = serve();
    show();
    expect(await screen.findByText("Priya Raman, Senior Recruiter")).toBeInTheDocument();
    expect(screen.getByText("1 not messaged")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "See contacts at Harborline" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add someone at Tidewell" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Find people at Tidewell" })).toBeInTheDocument();
    expect(screen.getByText(/Finding people usually costs about \$0\.02 a company\./)).toBeInTheDocument();
    expect(searches(fetchMock)).toHaveLength(0);
  });

  it("leaves out Find people and its cost when it can't run", async () => {
    serve({ available: false });
    show();
    await screen.findByRole("button", { name: "Add someone at Tidewell" });
    expect(screen.queryByRole("button", { name: /Find people/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/usually costs/)).not.toBeInTheDocument();
  });

  it("opens and closes a company in place, keeping focus", async () => {
    serve();
    show();
    await press("See contacts at Harborline");
    expect(await screen.findByRole("region", { name: "Your contacts at Harborline" })).toBeVisible();
    await press("Close Harborline");
    expect(screen.queryByRole("region", { name: "Your contacts at Harborline" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "See contacts at Harborline" })).toHaveFocus();
  });

  it("adds someone and updates the row, keeping it listed until closed", async () => {
    serve();
    show();
    await press("No contacts yet");
    await press("Add someone at Tidewell");
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Jonah Feld" } });
    await press("Add to contacts");
    await waitFor(() => expect(screen.getAllByText("Jonah Feld")).toHaveLength(2));
    await press("Close Tidewell");
    expect(screen.getByText("No companies match")).toBeInTheDocument();
  });

  it("opens the form again on a second press", async () => {
    serve();
    show();
    await press("Add someone at Tidewell");
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await press("Close Tidewell");
    await press("Add someone at Tidewell");
    expect(await screen.findByLabelText("Name")).toBeInTheDocument();
  });

  it("searches once when Find people is pressed, even if closed and opened again meanwhile", async () => {
    let finish!: (answer: unknown) => void;
    const fetchMock = serve({ find: new Promise((resolve) => { finish = resolve; }) });
    show();
    await press("Find people at Tidewell");
    expect(await screen.findByText(/Looking for people at Tidewell/)).toBeInTheDocument();
    await press("Close Tidewell");
    await press("Find people at Tidewell");
    await act(async () => finish({ people: [{ name: "Dana Whitlock", title: "Recruiter", link: "", reason: "", hiringManager: false, sourceUrl: "", sourceLabel: "" }], costUsd: 0.02 }));
    expect(await screen.findByText("Dana Whitlock")).toBeVisible();
    expect(searches(fetchMock)).toHaveLength(1);
  });

  it("filters by search and by who hasn't been messaged", async () => {
    serve();
    const { rerender } = show("priya");
    await screen.findByText("Priya Raman, Senior Recruiter");
    const rows = () => within(screen.getByRole("list")).getAllByRole("listitem").filter((row) => !row.classList.contains("hidden"));
    expect(rows()).toHaveLength(1);
    rerender(<PeopleBoard board={board} search="" />);
    expect(rows()).toHaveLength(2);
    await press("Not messaged");
    expect(rows()).toHaveLength(1);
  });

  it("says what to do when contacts aren't set up, and tries again after a failure", async () => {
    serve({ all: { status: 503, body: { notSetUp: true } } });
    show();
    expect(await screen.findByText(/Apply the contacts database update/)).toBeInTheDocument();
    cleanup();
    serve({ all: { status: 500, body: {} } });
    show();
    await screen.findByText("Couldn't load your contacts.");
    serve();
    await press("Try again");
    expect(await screen.findByText("Priya Raman, Senior Recruiter")).toBeInTheDocument();
  });
});
