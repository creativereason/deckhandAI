import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { afterEach } from "vitest";
import PeopleTab from "@/components/people/PeopleTab";
import type { Contact } from "@/lib/contacts";

const toasts = vi.hoisted(() => ({ calls: [] as { text: string; action?: { onClick: () => void } }[] }));
vi.mock("sonner", () => ({
  toast: Object.assign((text: string, options?: { action?: { onClick: () => void } }) => void toasts.calls.push({ text, ...options }), { success: vi.fn(), error: vi.fn() }),
}));

const contact = (over: Partial<Contact> = {}): Contact => ({
  id: "c1", createdAt: "2026-12-30T12:00:00.000Z", companyKey: "harborline", company: "Harborline", name: "Jonah Feld", title: "Product Designer",
  link: "", note: "Met at a meetup", reason: "", sourceUrl: "", sourceLabel: "", origin: "you", jobId: null, messagedOn: null, ...over,
});
const job = { id: "j1", company: "Harborline", role: "Director of Product Design", notes: "Recruiter: Priya Raman", url: "https://example.com/job" };

interface Server { contacts?: Contact[]; get?: number; post?: { status: number; body: unknown }; ai?: { available: boolean; reason?: string }; linkedIn?: string | null; find?: { status: number; body: unknown } }
function serve({ contacts = [], get = 200, post, ai = { available: true }, linkedIn = null, find = { status: 200, body: { candidates: [] } } }: Server = {}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (url === "/api/contacts/draft") return method === "GET" ? reply(ai) : reply({ message: "Hi Jonah" });
    if (url === "/api/contacts/company/find") return reply(find.body, find.status);
    if (url.startsWith("/api/contacts/company")) {
      if (get !== 200) return reply({ error: "no", notSetUp: get === 503 }, get);
      if (method === "PUT") return JSON.parse(String(init!.body)).link.includes("linkedin.com/company/") ? reply({ linkedIn: "harborline" }) : reply({ error: "That isn't a LinkedIn company page." }, 400);
      return reply({ linkedIn: method === "DELETE" ? null : linkedIn });
    }
    if (method === "GET") return get === 200 ? reply({ contacts }) : reply({ error: "no", notSetUp: get === 503 }, get);
    if (method === "POST") return post ? reply(post.body, post.status) : reply({ contact: contact({ id: "c2", name: "Elena Marsh" }) }, 201);
    return reply({ ok: true });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const show = (jobs = [job]) => render(<PeopleTab company="Harborline" job={job} jobs={jobs} onCount={vi.fn()} />);
const sentBody = (fetchMock: ReturnType<typeof serve>, method: string) =>
  JSON.parse(String(fetchMock.mock.calls.find(([, init]) => init?.method === method)![1]!.body));

// Dates show their year once it isn't this year, so the day is fixed.
beforeEach(() => { toasts.calls.length = 0; vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-31T12:00:00.000Z") }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("PeopleTab", () => {
  it("says there are no contacts yet and still offers searches and posting names", async () => {
    serve();
    show();
    expect(await screen.findByText("No contacts yet")).toBeInTheDocument();
    expect(screen.getByText("Named in the posting")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Design recruiters at Harborline/ })).toHaveAttribute("href", expect.stringContaining("linkedin.com/search/results/people"));
    expect(screen.queryByText(/They show on/)).not.toBeInTheDocument();
  });

  it("explains when contacts aren't set up, without Add buttons", async () => {
    serve({ get: 503 });
    show();
    expect(await screen.findByText("Contacts aren't set up yet. Apply the contacts database update, then reload.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Add/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Design recruiters at Harborline/ })).toBeInTheDocument();
  });

  it("shows contacts, and how many jobs they show on", async () => {
    serve({ contacts: [contact({ messagedOn: "2026-12-29" })] });
    show([job, { ...job, id: "j2" }]);
    expect(await screen.findByText(/Added by you, Dec 30 · Met at a meetup/)).toBeInTheDocument();
    expect(screen.getByText("Messaged Dec 29")).toBeInTheDocument();
    expect(screen.getByText("They show on both jobs you have here.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "More actions for Jonah Feld" })).toBeInTheDocument();
  });

  it("marks a posting name already saved, with no Add", async () => {
    serve({ contacts: [contact({ name: "Priya Raman", title: "Recruiter" })] });
    show();
    expect(await screen.findByText("Already in your contacts")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add Priya Raman to your contacts" })).not.toBeInTheDocument();
  });

  it("moves focus to Name on open and back to Add someone on close", async () => {
    serve();
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Add someone" }));
    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus());
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Add someone" })).toHaveFocus());
  });

  it("asks whether a namesake is the same person, and adds them when not", async () => {
    const fetchMock = serve({ post: { status: 409, body: { match: "possible", existing: contact({ name: "Priya Raman", title: "Designer" }), error: "x" } } });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Add Priya Raman to your contacts" }));
    expect(await screen.findByText("You already have a Priya Raman, Designer. Is this the same person?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Someone else" }));
    await waitFor(() => expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(2));
    expect(JSON.parse(String(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")[1][1]!.body))).toMatchObject({ differentPerson: true, origin: "posting", jobId: "j1" });
  });

  it("says when the person typed is already saved", async () => {
    serve({ post: { status: 409, body: { match: "same", existing: contact(), error: "x" } } });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Add someone" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Jonah Feld" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to contacts" }));
    expect(await screen.findByText("Jonah Feld is already in your contacts.")).toBeInTheDocument();
  });

  it("removes at once and puts the same details back on Undo", async () => {
    const fetchMock = serve({ contacts: [contact({ messagedOn: "2026-12-29" })] });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "More actions for Jonah Feld" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Remove" }));
    await waitFor(() => expect(screen.getByText("No contacts yet")).toBeInTheDocument());
    toasts.calls[0].action!.onClick();
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(true));
    expect(sentBody(fetchMock, "POST")).toMatchObject({ name: "Jonah Feld", note: "Met at a meetup", messagedOn: "2026-12-29", addedAt: "2026-12-30T12:00:00.000Z", differentPerson: true });
  });

  it("drafts a message in a dialog without adding a contact", async () => {
    const fetchMock = serve();
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Draft a message" }));
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dialog).getByRole("textbox")).toHaveValue("Hi Jonah"));
    expect(within(dialog).queryByRole("button", { name: "Mark as messaged" })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([url, init]) => String(url) === "/api/contacts" && init?.method === "POST")).toEqual([]);
  });

  it("says why there is no Draft button when drafting is off", async () => {
    serve({ ai: { available: false, reason: "Messages to contacts is turned off." } });
    show();
    expect(await screen.findByText("Messages to contacts is turned off.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Draft a message" })).not.toBeInTheDocument();
  });

  const recruiters = () => screen.getByRole("link", { name: /All recruiters at Harborline/ });

  it("limits searches to the company once its LinkedIn page is pasted", async () => {
    serve();
    show();
    expect(recruiters()).toHaveAttribute("href", expect.stringContaining("keywords=recruiter%20Harborline"));
    fireEvent.click(await screen.findByRole("button", { name: "Limit to this company" }));
    const box = await screen.findByLabelText("Paste the link");
    fireEvent.change(box, { target: { value: "https://example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Save link" }));
    expect(await screen.findByText("That isn't a LinkedIn company page.")).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "https://www.linkedin.com/company/harborline/" } });
    fireEvent.click(screen.getByRole("button", { name: "Save link" }));
    expect(await screen.findByRole("link", { name: /^Harborline on LinkedIn/ })).toBeInTheDocument();
    expect(recruiters()).toHaveAttribute("href", "https://www.linkedin.com/company/harborline/people/?keywords=recruiter");
    expect(screen.getByRole("link", { name: /Everyone at Harborline/ })).toBeInTheDocument();
  });

  it("goes back to searching by name when the saved company is removed", async () => {
    serve({ linkedIn: "1234567" });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Change company" }));
    fireEvent.click(screen.getByRole("button", { name: "Stop limiting" }));
    expect(await screen.findByRole("button", { name: "Limit to this company" })).toBeInTheDocument();
    expect(recruiters()).toHaveAttribute("href", expect.stringContaining("Harborline"));
  });

  it("never limits executive recruiters to the company", async () => {
    serve({ linkedIn: "1234567" });
    show();
    await screen.findByRole("link", { name: /^Harborline on LinkedIn/ });
    const href = screen.getByRole("link", { name: /Executive recruiters for design/ }).getAttribute("href")!;
    expect(href).not.toContain("1234567");
    expect(href).not.toContain("Harborline");
  });

  it("doesn't offer to save a company when contacts aren't set up", async () => {
    serve({ get: 503 });
    show();
    await screen.findByText(/Contacts aren't set up yet/);
    expect(screen.queryByRole("button", { name: "Limit to this company" })).not.toBeInTheDocument();
  });

  const searches = (fetchMock: ReturnType<typeof serve>) => fetchMock.mock.calls.filter(([url]) => String(url) === "/api/contacts/company/find");

  it("searches the web when asked and saves only the page that is picked", async () => {
    const candidates = [{ linkedIn: "harborline", name: "Harborline", about: "Boat software" }, { linkedIn: "harborline-uk", name: "Harborline", about: "Harbour tours" }];
    const fetchMock = serve({ find: { status: 200, body: { candidates } } });
    show();
    const limit = await screen.findByRole("button", { name: "Limit to this company" });
    expect(searches(fetchMock)).toHaveLength(0);
    fireEvent.click(limit);
    expect(await screen.findByText("Is this Harborline?")).toBeInTheDocument();
    expect(screen.queryByText("Harbour tours")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Paste the link")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /All recruiters/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show 1 other match" }));
    expect(screen.getByRole("heading", { name: "Which one is Harborline?" })).toHaveFocus();
    expect(screen.getByText("Harbour tours")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PUT")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Use this: Harborline, harborline" }));
    expect(await screen.findByRole("link", { name: /^Harborline on LinkedIn/ })).toBeInTheDocument();
    expect(sentBody(fetchMock, "PUT")).toEqual({ company: "Harborline", link: "https://www.linkedin.com/company/harborline/" });
  });

  it("doesn't pay for the same search twice", async () => {
    const fetchMock = serve({ find: { status: 200, body: { candidates: [{ linkedIn: "harborline", name: "Harborline", about: "" }] } } });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Limit to this company" }));
    await screen.findByText("Is this Harborline?");
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    fireEvent.click(screen.getByRole("button", { name: "Limit to this company" }));
    expect(screen.getByText("Is this Harborline?")).toBeInTheDocument();
    expect(searches(fetchMock)).toHaveLength(1);
  });

  it("says when nothing was found, and still takes a pasted link", async () => {
    serve();
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Limit to this company" }));
    expect(await screen.findByText("Couldn't find Harborline's LinkedIn page. Paste the link instead.")).toBeInTheDocument();
    expect(screen.getByLabelText("Paste the link")).toBeInTheDocument();
  });

  it("says why a search couldn't run, and offers to try again", async () => {
    const fetchMock = serve({ find: { status: 409, body: { error: "Deckhand needs a Brave Search key." } } });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Limit to this company" }));
    expect(await screen.findByText("Deckhand needs a Brave Search key.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Search the web" }));
    await waitFor(() => expect(searches(fetchMock)).toHaveLength(2));
  });

  it("doesn't search again when a saved company is being changed", async () => {
    const fetchMock = serve({ linkedIn: "1234567" });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Change company" }));
    expect(screen.getByRole("button", { name: "Search the web" })).toBeInTheDocument();
    expect(searches(fetchMock)).toHaveLength(0);
  });

  it("confirms the best match in one press", async () => {
    const fetchMock = serve({ find: { status: 200, body: { candidates: [{ linkedIn: "harborline", name: "Harborline", about: "" }] } } });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Limit to this company" }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes, use this: Harborline, harborline" }));
    expect(await screen.findByRole("link", { name: /^Harborline on LinkedIn/ })).toBeInTheDocument();
    expect(sentBody(fetchMock, "PUT").link).toBe("https://www.linkedin.com/company/harborline/");
  });

  it("opens the link box from the match, ready to type in", async () => {
    serve({ find: { status: 200, body: { candidates: [{ linkedIn: "harborline", name: "Harborline", about: "" }] } } });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Limit to this company" }));
    await screen.findByText("Is this Harborline?");
    fireEvent.click(screen.getByRole("button", { name: "Paste a link instead" }));
    expect(screen.getByLabelText("Paste the link")).toHaveFocus();
  });

  it("offers the people you know, by name or by the company's number", async () => {
    serve({ linkedIn: "1234567" });
    show();
    const known = screen.getByRole("group", { name: "People you know" });
    const href = () => within(known).getByRole("link", { name: /^Your connections at Harborline/ }).getAttribute("href");
    expect(href()).toContain("?company=Harborline&");
    expect(within(known).getByText(/add Harborline under Current companies again/)).toBeInTheDocument();
    await screen.findByRole("link", { name: /^Harborline on LinkedIn/ });
    expect(href()).toContain("1234567");
    expect(within(known).queryByText(/add Harborline under Current companies again/)).not.toBeInTheDocument();
  });
});
