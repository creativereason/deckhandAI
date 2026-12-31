import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import PeopleTab from "@/components/people/PeopleTab";
import type { Contact } from "@/lib/contacts";
import type { FoundPerson } from "@/lib/found-people";

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

const person = (over: Partial<FoundPerson> = {}): FoundPerson => ({
  name: "Marcus Oyelaran", title: "VP of Design", link: "", reason: "Leads Design", hiringManager: false, location: "", near: false,
  sourceUrl: "https://harborline.example/team", sourceLabel: "harborline.example/team", ...over,
});
const contact = (over: Partial<Contact> = {}): Contact => ({
  id: "c1", createdAt: "2026-12-30T12:00:00.000Z", companyKey: "harborline", company: "Harborline", name: "Marcus Oyelaran", title: "VP of Design",
  link: "", note: "", reason: "", sourceUrl: "", sourceLabel: "", origin: "you", jobId: null, messagedOn: null, ...over,
});
const job = { id: "j1", company: "Harborline", role: "Director of Product Design", notes: "", url: "https://example.com/job" };

type Answer = { status?: number; body: unknown };
interface Server { status?: Answer; finds?: (Answer | Promise<Answer>)[]; contacts?: Contact[]; add?: Answer }

const found = (people: FoundPerson[], costUsd: number | null = 0.04): Answer => ({ body: { people, costUsd } });

function serve({ status = { body: { available: true, estimateUsd: 0.04 } }, finds = [found([person()])], contacts = [], add }: Server = {}) {
  const queue = [...finds];
  const reply = ({ body, status: code = 200 }: Answer) => new Response(JSON.stringify(body), { status: code });
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url === "/api/contacts/find") return reply(method === "GET" ? status : await queue.shift()!);
    if (url === "/api/contacts/draft") return reply({ body: method === "GET" ? { available: true } : { message: "Hi Marcus" } });
    if (url.startsWith("/api/contacts/company")) return reply({ body: { linkedIn: null } });
    if (method === "POST") return reply(add ?? { status: 201, body: { contact: contact({ ...JSON.parse(String(init!.body)), id: "c9" }) } });
    return reply({ body: { contacts } });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
type Mock = ReturnType<typeof serve>;

const show = (id: string | undefined = job.id) => render(<PeopleTab company="Harborline" job={{ ...job, id }} jobs={[job]} onCount={vi.fn()} />);
const posts = (fetchMock: Mock, url: string) => fetchMock.mock.calls.filter(([u, init]) => String(u) === url && init?.method === "POST");
const body = (fetchMock: Mock, url: string, n = 0) => JSON.parse(String(posts(fetchMock, url)[n][1]!.body));
const press = async (name: string | RegExp) => fireEvent.click(await screen.findByRole("button", { name }));
const statusAsked = (fetchMock: Mock) => waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u) === "/api/contacts/find")).toBe(true));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Find people: before searching", () => {
  it("shows nothing when the status can't be read", async () => {
    const fetchMock = serve({ status: { status: 500, body: {} } });
    show();
    await screen.findByText("No contacts yet");
    await statusAsked(fetchMock);
    expect(screen.queryByText(/Find more people/)).not.toBeInTheDocument();
  });

  it("shows nothing when there is no job id", async () => {
    serve();
    render(<PeopleTab company="Harborline" job={{ ...job, id: undefined }} jobs={[job]} onCount={vi.fn()} />);
    await screen.findByText("No contacts yet");
    expect(screen.queryByText(/Find more people/)).not.toBeInTheDocument();
  });

  it("offers one search with its usual cost, and searches nothing by itself", async () => {
    const fetchMock = serve();
    show();
    expect(await screen.findByText(/Usually about \$0\.04\. Only people you add are saved\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Find people" })).toBeInTheDocument();
    expect(posts(fetchMock, "/api/contacts/find")).toHaveLength(0);
  });

  it("leaves the cost out when the price isn't known", async () => {
    serve({ status: { body: { available: true, estimateUsd: null } } });
    show();
    expect(await screen.findByText(/lead this kind of work\. Only people you add are saved\./)).toBeInTheDocument();
    expect(screen.queryByText(/Usually/)).not.toBeInTheDocument();
  });

  it("says why instead of offering a button when unavailable", async () => {
    serve({ status: { body: { available: false, reason: "Add a Brave Search key first." } } });
    show();
    expect(await screen.findByText("Add a Brave Search key first.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Find people" })).not.toBeInTheDocument();
  });
});

describe("Find people: searching", () => {
  it("shows progress, keeps focus and never runs twice at once", async () => {
    let finish!: (a: Answer) => void;
    const fetchMock = serve({ finds: [new Promise<Answer>((resolve) => { finish = resolve; })] });
    show();
    const button = await screen.findByRole("button", { name: "Find people" });
    button.focus();
    fireEvent.click(button);
    fireEvent.click(button);
    expect(screen.getByRole("status")).toHaveTextContent("Looking for people at Harborline. This can take a minute.");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveFocus();
    expect(posts(fetchMock, "/api/contacts/find")).toHaveLength(1);
    expect(body(fetchMock, "/api/contacts/find")).toEqual({ jobId: "j1" });
    await act(async () => finish(found([person()])));
    expect(await screen.findByText("Found just now")).toBeInTheDocument();
    expect(document.activeElement).not.toBe(document.body);
  });

  it("ignores a result that arrives after the page is gone", async () => {
    let finish!: (a: Answer) => void;
    serve({ finds: [new Promise<Answer>((resolve) => { finish = resolve; })] });
    const errors = vi.spyOn(console, "error");
    const view = show();
    await press("Find people");
    view.unmount();
    await act(async () => finish(found([person()])));
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});

describe("Find people: results", () => {
  const results = () => screen.findByRole("region", { name: "Found just now" });

  it("lists people in the server's order with their actions and sources", async () => {
    serve({ finds: [found([person({ name: "Zed Park", hiringManager: true }), person({ name: "Amy Cho", link: "https://www.linkedin.com/in/amycho" })])] });
    show();
    await press("Find people");
    const group = await results();
    const text = group.textContent!;
    expect(text.indexOf("Zed Park")).toBeLessThan(text.indexOf("Amy Cho"));
    expect(within(group).getByText("Possible hiring manager")).toBeInTheDocument();
    expect(within(group).getByRole("button", { name: "Draft a message to Amy Cho" })).toBeInTheDocument();
    expect(within(group).getByRole("link", { name: /for Amy Cho/ })).toHaveAttribute("href", "https://www.linkedin.com/in/amycho");
    expect(within(group).getAllByRole("link", { name: "harborline.example/team" })).toHaveLength(2);
    expect(screen.getByText("This search cost about $0.04")).toBeInTheDocument();
  });

  it("says nothing about cost when it isn't known", async () => {
    serve({ finds: [found([person()], null)] });
    show();
    await press("Find people");
    await results();
    expect(screen.queryByText(/This search/)).not.toBeInTheDocument();
  });

  it("marks someone already saved", async () => {
    serve({ contacts: [contact()] });
    show();
    await press("Find people");
    const group = await results();
    expect(within(group).getByText("Already in your contacts")).toBeInTheDocument();
    expect(within(group).queryByRole("button", { name: /Add/ })).not.toBeInTheDocument();
  });

  it("adds a person with where they were found", async () => {
    const fetchMock = serve({ finds: [found([person({ link: "https://www.linkedin.com/in/marcus" })])] });
    show();
    await press("Find people");
    await press("Add Marcus Oyelaran to your contacts");
    await waitFor(() => expect(posts(fetchMock, "/api/contacts")).toHaveLength(1));
    expect(body(fetchMock, "/api/contacts")).toMatchObject({
      company: "Harborline", name: "Marcus Oyelaran", title: "VP of Design", link: "https://www.linkedin.com/in/marcus", reason: "Leads Design",
      sourceUrl: "https://harborline.example/team", sourceLabel: "harborline.example/team", origin: "search", jobId: "j1",
    });
  });

  it("asks whether a namesake is the same person", async () => {
    serve({ add: { status: 409, body: { match: "possible", existing: contact({ title: "Designer" }) } } });
    show();
    await press("Find people");
    await press("Add Marcus Oyelaran to your contacts");
    expect(await screen.findByText("You already have a Marcus Oyelaran, Designer. Is this the same person?")).toBeInTheDocument();
  });

  it("drafts a message to someone found", async () => {
    const fetchMock = serve();
    show();
    await press("Find people");
    await press("Draft a message to Marcus Oyelaran");
    await screen.findByRole("dialog");
    expect(body(fetchMock, "/api/contacts/draft")).toEqual({ jobId: "j1", person: { name: "Marcus Oyelaran", title: "VP of Design", reason: "Leads Design" } });
  });

  it("clears the results back to the offer without searching again", async () => {
    const fetchMock = serve();
    show();
    await press("Find people");
    await press("Clear these");
    expect(screen.getByRole("button", { name: "Find people" })).toBeInTheDocument();
    expect(screen.queryByText("Found just now")).not.toBeInTheDocument();
    expect(posts(fetchMock, "/api/contacts/find")).toHaveLength(1);
  });

  it("says when nobody turned up, and searches again when asked", async () => {
    const fetchMock = serve({ finds: [found([]), found([person()])] });
    show();
    await press("Find people");
    expect(await screen.findByText("No one turned up with a source we could check. Try the LinkedIn searches below.")).toBeInTheDocument();
    expect(screen.getByText("This search cost about $0.04")).toBeInTheDocument();
    await press("Search again");
    expect(await results()).toBeInTheDocument();
    expect(posts(fetchMock, "/api/contacts/find")).toHaveLength(2);
  });
});

describe("Find people: failures", () => {
  it("says what went wrong and tries again", async () => {
    serve({ finds: [{ status: 502, body: { error: "The web search didn't answer." } }, found([person()])] });
    show();
    await press("Find people");
    expect(await screen.findByRole("alert")).toHaveTextContent("The web search didn't answer.");
    await press("Try again");
    expect(await screen.findByText("Found just now")).toBeInTheDocument();
  });

  it("keeps the earlier results when a new search fails", async () => {
    serve({ finds: [found([person()]), { status: 400, body: { error: "That isn't a website." } }] });
    show();
    await press("Find people");
    await press("Use its website");
    fireEvent.change(screen.getByLabelText("Company website"), { target: { value: "nope" } });
    fireEvent.click(screen.getByRole("button", { name: "Search again" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That isn't a website.");
    expect(screen.getByText("Found just now")).toBeInTheDocument();
  });
});

describe("Find people: wrong company", () => {
  it("moves focus into the website form and back on Cancel", async () => {
    serve();
    show();
    await press("Find people");
    expect(await screen.findByText("Wrong Harborline?")).toBeInTheDocument();
    await press("Use its website");
    expect(screen.getByLabelText("Company website")).toHaveFocus();
    expect(screen.getByText("Reads this site for names, and uses it to find the right LinkedIn profiles. It runs a new search.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Use its website" })).toHaveFocus();
  });

  it.each(["harborline.com", "https://www.harborline.com/about"])("sends %s as the site", async (site) => {
    const fetchMock = serve({ finds: [found([person()]), found([person({ name: "Dana Whitlock" })])] });
    show();
    await press("Find people");
    await press("Use its website");
    fireEvent.change(screen.getByLabelText("Company website"), { target: { value: site } });
    fireEvent.click(screen.getByRole("button", { name: "Search again" }));
    expect(await screen.findByText("Dana Whitlock")).toBeInTheDocument();
    expect(body(fetchMock, "/api/contacts/find", 1)).toEqual({ jobId: "j1", site });
    expect(screen.getByText(`Searched with ${site}. Possible contacts. Check the source before you write.`)).toBeInTheDocument();
    expect(screen.queryByLabelText("Company website")).not.toBeInTheDocument();
  });

  async function searchSite(second: Answer | Promise<Answer>) {
    serve({ finds: [found([person()]), second] });
    show();
    await press("Find people");
    await press("Use its website");
    fireEvent.change(screen.getByLabelText("Company website"), { target: { value: "harborline.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Search again" }));
  }

  it("says it is searching right in the form, then moves to the new results", async () => {
    let finish!: (answer: Answer) => void;
    await searchSite(new Promise((resolve) => { finish = resolve; }));
    const form = within(screen.getByRole("form", { name: "Website for Harborline" }));
    expect(form.getByRole("status")).toHaveTextContent("Searching harborline.com for people at Harborline. This can take a minute.");
    expect(form.getByRole("button", { name: "Searching" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Earlier results" })).toBeInTheDocument();
    await act(async () => finish(found([person({ name: "Dana Whitlock" })])));
    const results = await screen.findByRole("region", { name: "Found just now" });
    expect(document.activeElement).toContainElement(results);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("stays open with what went wrong, keeping the address and earlier results", async () => {
    await searchSite({ status: 400, body: { error: "That doesn't look like a company website." } });
    expect(await screen.findByRole("alert")).toHaveTextContent("That doesn't look like a company website.");
    expect(screen.getByLabelText("Company website")).toHaveValue("harborline.com");
    expect(screen.getByLabelText("Company website")).toBeInvalid();
    expect(screen.getByText("Marcus Oyelaran")).toBeInTheDocument();
  });

  it("names the website when nobody turned up with it", async () => {
    await searchSite(found([]));
    expect(await screen.findByText(/No one turned up using harborline\.com with a source/)).toBeInTheDocument();
  });
});

describe("Find people: near a place", () => {
  const at = (home: string): Answer => ({ body: { available: true, estimateUsd: 0.02, home } });
  const field = () => screen.findByLabelText("Look near");
  const showWith = (notes: string) => render(<PeopleTab company="Harborline" job={{ ...job, notes }} jobs={[job]} />);
  const priya = person({ name: "Priya Raman", title: "Recruiter", location: "Greater Austin Area", near: true });

  it("starts empty, looking anywhere, when no place is known", async () => {
    serve();
    show();
    expect(await field()).toHaveValue("");
    expect(screen.getByText(/Leave it empty to search anywhere\.$/)).toBeInTheDocument();
    expect(screen.getByText("Free. Opens in your own account.")).toBeInTheDocument();
  });
  it("starts at the place in Settings, and searches near it", async () => {
    const fetchMock = serve({ status: at("Austin, TX") });
    show();
    expect(await field()).toHaveValue("Austin, TX");
    expect(screen.getByText(/^From your settings\./)).toBeInTheDocument();
    await press("Find people");
    await screen.findByText("Marcus Oyelaran");
    expect(body(fetchMock, "/api/contacts/find")).toEqual({ jobId: "j1", near: "Austin, TX" });
  });
  it("prefers the job's own location, and follows what is typed in the LinkedIn searches too", async () => {
    const fetchMock = serve({ status: at("Austin, TX") });
    showWith("Location: Denver, CO");
    expect(await field()).toHaveValue("Denver, CO");
    expect(screen.getByText(/^From this job's location\./)).toBeInTheDocument();
    fireEvent.change(await field(), { target: { value: "Boulder, CO" } });
    expect(screen.getByText('Free. Opens in your own account. Each search includes "Boulder".')).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^All recruiters/ }).getAttribute("href")).toContain("Boulder");
    await press("Find people");
    await screen.findByText("Marcus Oyelaran");
    expect(body(fetchMock, "/api/contacts/find").near).toBe("Boulder, CO");
  });
  it("looks anywhere when asked, and goes back when that is turned off", async () => {
    const fetchMock = serve({ status: at("Austin, TX") });
    show();
    fireEvent.change(await field(), { target: { value: "Dallas, TX" } });
    const anywhere = screen.getByRole("switch", { name: "Search anywhere" });
    fireEvent.click(anywhere);
    expect(anywhere).toBeChecked();
    expect(await field()).toHaveValue("");
    expect(await field()).toBeDisabled();
    fireEvent.click(anywhere);
    expect(await field()).toHaveValue("Dallas, TX");
    fireEvent.click(anywhere);
    await press("Find people");
    expect(await screen.findByRole("region", { name: "Found just now" })).toBeInTheDocument();
    expect(body(fetchMock, "/api/contacts/find")).toEqual({ jobId: "j1" });
    expect(screen.queryByText(/Location not given/)).not.toBeInTheDocument();
  });
  it("searches when Enter is pressed in the place", async () => {
    const fetchMock = serve({ status: at("Austin, TX") });
    show();
    fireEvent.submit(await field());
    await screen.findByText("Marcus Oyelaran");
    expect(body(fetchMock, "/api/contacts/find").near).toBe("Austin, TX");
  });
  it("groups people nearby first, and says when a location isn't given", async () => {
    serve({ status: at("Austin, TX"), finds: [found([person(), priya])] });
    show();
    await press("Find people");
    const nearby = await screen.findByRole("region", { name: "Found near Austin, TX" });
    expect(within(nearby).getByText(/Greater Austin Area · /)).toBeInTheDocument();
    expect(within(nearby).queryByText("Marcus Oyelaran")).not.toBeInTheDocument();
    const rest = screen.getByRole("region", { name: "Elsewhere, or location not given" });
    expect(within(rest).getByText(/Location not given · /)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Clear these" })).toHaveLength(1);
  });
  it("leaves out the second group when everyone is nearby, and the first when nobody is", async () => {
    serve({ status: at("Austin, TX"), finds: [found([priya]), found([person()])] });
    show();
    await press("Find people");
    await screen.findByRole("region", { name: "Found near Austin, TX" });
    expect(screen.queryByRole("region", { name: /Elsewhere/ })).not.toBeInTheDocument();
    await press("Clear these");
    await press("Find people");
    expect(await screen.findByText(/^No one here gives Austin, TX as their location\./)).toBeInTheDocument();
  });
  it("adds someone without sending where they are, which isn't saved", async () => {
    const fetchMock = serve({ status: at("Austin, TX"), finds: [found([priya])] });
    show();
    await press("Find people");
    await press("Add Priya Raman to your contacts");
    await waitFor(() => expect(posts(fetchMock, "/api/contacts")).toHaveLength(1));
    expect(Object.keys(body(fetchMock, "/api/contacts"))).not.toEqual(expect.arrayContaining(["near"]));
    expect(body(fetchMock, "/api/contacts")).not.toHaveProperty("location");
  });
  it("keeps the place when searching with the company's website", async () => {
    const fetchMock = serve({ status: at("Austin, TX"), finds: [found([priya]), found([priya])] });
    show();
    await press("Find people");
    await press("Use its website");
    fireEvent.change(screen.getByLabelText("Company website"), { target: { value: "harborline.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Search again" }));
    await screen.findByText(/^Searched with harborline\.com\./);
    expect(body(fetchMock, "/api/contacts/find", 1)).toEqual({ jobId: "j1", site: "harborline.com", near: "Austin, TX" });
  });
});
