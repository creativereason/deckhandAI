import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "sonner";
import WatchCompanies from "@/components/find-jobs/WatchCompanies";
import type { WatchList, WatchRow } from "@/lib/watch-companies";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const CAPS = { scraping: { canScrape: false, reason: "serverless", message: "no browser" }, braveSearch: false, webSearch: true, agentApi: true };
type Put = { url: string; body: Record<string, unknown> };
type Post = Record<string, unknown>;

const EMPTY: WatchList = { companies: [], needsTitles: false };
const acme = { company: "Acme", careers_url: "https://jobs.lever.co/acme" };
const acmeRow: WatchRow = { company: "Acme", careersUrl: acme.careers_url, board: "Lever", avoided: false };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type ApiOptions = {
  caps?: object;
  putOk?: boolean;
  watch?: WatchList;
  /** Answers each POST to /api/watch-companies. Defaults to a check that adds nothing. */
  post?: () => Promise<Response>;
};

/** Stubs fetch: config, capabilities and the watch list, with PUTs and POSTs recorded. */
function mockApi(config: Record<string, unknown>, opts: ApiOptions = {}) {
  const puts: Put[] = [];
  const posts: Post[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "PUT") {
      puts.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(opts.putOk === false ? "disk full" : "{}", { status: opts.putOk === false ? 500 : 200 });
    }
    if (url === "/api/watch-companies" && init?.method === "POST") {
      posts.push(JSON.parse(String(init.body)));
      return opts.post ? opts.post() : json({ added: 0, ...(opts.watch ?? EMPTY) });
    }
    if (url === "/api/capabilities") return json(opts.caps ?? CAPS);
    if (url === "/api/watch-companies") return json(opts.watch ?? EMPTY);
    return json(config);
  }));
  return { puts, posts };
}

async function addCompany(company: string, link = "") {
  fireEvent.click(await screen.findByRole("button", { name: "Add company" }));
  fireEvent.change(screen.getByLabelText(/^Company/), { target: { value: company } });
  if (link) fireEvent.change(screen.getByLabelText(/^Job board or careers link/), { target: { value: link } });
  fireEvent.click(screen.getAllByRole("button", { name: "Add company" }).at(-1)!);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.success).mockClear();
});

describe("Watch companies when the settings can't be read", () => {
  // E — Exception: an empty-looking list would replace the saved one on the next save
  it("shows the problem and offers no way to save over the list", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url === "/api/config" ? json({ error: "x" }, 503) : json(EMPTY))));
    render(<WatchCompanies />);
    expect(await screen.findByText(/Couldn't read your settings/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add company" })).not.toBeInTheDocument();
  });
});

describe("Watch companies", () => {
  // Z — Zero: no companies yet
  it("shows an empty company list and no check button", async () => {
    mockApi({ preferences: { titles: ["Head of Design"] } });
    render(<WatchCompanies />);
    expect(await screen.findByText("No companies yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Check now" })).not.toBeInTheDocument();
  });

  // O — One: adding a company saves it to config with the rest of the settings kept
  it("adds a company with its careers page and saves the config", async () => {
    const { puts } = mockApi({ preferences: { titles: ["Head of Design"] } });
    render(<WatchCompanies />);
    await addCompany(" Acme ", "https://www.acme.com/careers");

    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0].body).toEqual({ preferences: { titles: ["Head of Design"] }, search_companies: [{ company: "Acme", careers_url: "https://www.acme.com/careers" }] });
    expect(await screen.findByText("No job board found, so Find jobs searches the web for this company.")).toBeInTheDocument();
  });

  // O — One: a job board link typed in the add form is saved as the careers link
  it("saves a Lever link typed in the add form", async () => {
    const { puts } = mockApi({});
    render(<WatchCompanies />);
    await addCompany("Acme", acme.careers_url);

    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0].body.search_companies).toEqual([acme]);
  });

  // I — Interface: the add form names the boards it can check, and never guesses a link
  it("names Greenhouse, Lever and Ashby in the add form and leaves the link empty", async () => {
    mockApi({});
    render(<WatchCompanies />);
    fireEvent.click(await screen.findByRole("button", { name: "Add company" }));
    fireEvent.change(screen.getByLabelText(/^Company/), { target: { value: "Acme" } });

    expect(screen.getByText(/Greenhouse, Lever and Ashby/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Job board or careers link/)).toHaveValue("");
  });

  // M — Many: each company shows where it's searched, and removing one saves the rest
  it("lists companies and removes one", async () => {
    const { puts } = mockApi({ search_companies: [{ company: "Acme", careers_url: "https://careers.acme.com" }, { company: "Globex" }] });
    render(<WatchCompanies />);

    expect(await screen.findAllByText("No job board found, so Find jobs searches the web for this company.")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Stop watching Acme" }));

    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0].body.search_companies).toEqual([{ company: "Globex" }]);
    await waitFor(() => expect(screen.queryByText("Acme")).not.toBeInTheDocument());
  });

  // B — Boundary: a company needs a name, so nothing saves without one
  it("refuses a company with no name", async () => {
    const { puts } = mockApi({});
    render(<WatchCompanies />);
    await addCompany("   ");

    expect(toast.error).toHaveBeenCalledWith("Add the company's name");
    expect(puts).toHaveLength(0);
  });

  // I — Interface: the search plan on the page follows the list
  it("says when the list changed", async () => {
    mockApi({});
    const onSaved = vi.fn();
    render(<WatchCompanies onSaved={onSaved} />);
    await addCompany("Acme");
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  });

  // E — Exceptions: a failed save keeps the form open and the list unchanged
  it("keeps the form open when the save fails", async () => {
    mockApi({}, { putOk: false });
    render(<WatchCompanies />);
    await addCompany("Acme");

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Save failed: disk full"));
    expect(screen.getByText("New company")).toBeInTheDocument();
    expect(screen.queryByText("No job board found, so Find jobs searches the web for this company.")).not.toBeInTheDocument();
  });

  // S — State: a board that has not been checked says so
  it("says a board has not been checked yet", async () => {
    mockApi({ search_companies: [acme] }, { watch: { needsTitles: false, companies: [{ ...acmeRow, openRoles: 6 }] } });
    render(<WatchCompanies />);

    expect(await screen.findByText("Lever, 6 open roles")).toBeInTheDocument();
    expect(screen.getByText("Not checked yet")).toBeInTheDocument();
    expect(screen.queryByText("No matches")).not.toBeInTheDocument();
  });

  // O — One: a checked board shows what was found
  it("shows the board, open roles, matches and when it was checked", async () => {
    mockApi({ search_companies: [acme] }, { watch: { needsTitles: false, companies: [{ ...acmeRow, openRoles: 6, matches: 1, checkedAt: "2026-06-01T12:00:00Z" }] } });
    render(<WatchCompanies />);

    expect(await screen.findByText("Lever, 6 open roles")).toBeInTheDocument();
    expect(screen.getByText("1 match")).toBeInTheDocument();
    expect(screen.getByText(/^Last checked/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check now" })).toBeInTheDocument();
  });

  // B — Boundary: one match is singular, and a board with none says so
  it("says No matches when a checked board has none", async () => {
    mockApi({ search_companies: [acme] }, { watch: { needsTitles: false, companies: [{ ...acmeRow, openRoles: 2, matches: 0, checkedAt: "2026-06-01T12:00:00Z" }] } });
    render(<WatchCompanies />);

    expect(await screen.findByText("No matches")).toBeInTheDocument();
  });

  it("says two matches in the plural", async () => {
    mockApi({ search_companies: [acme] }, { watch: { needsTitles: false, companies: [{ ...acmeRow, openRoles: 9, matches: 2, checkedAt: "2026-06-01T12:00:00Z" }] } });
    render(<WatchCompanies />);

    expect(await screen.findByText("2 matches")).toBeInTheDocument();
  });

  // S — State: a company on the avoid list is listed but not checked
  it("says a company on the avoid list is not checked", async () => {
    mockApi({ search_companies: [acme] }, { watch: { needsTitles: false, companies: [{ ...acmeRow, avoided: true }] } });
    render(<WatchCompanies />);

    expect(await screen.findByText("On your avoid list, so it isn't checked.")).toBeInTheDocument();
    expect(screen.queryByText("1 match")).not.toBeInTheDocument();
  });

  // E — Exceptions: each check error shows its readable text
  it.each([
    ["not-found", /No job board was found at this link/],
    ["rate-limited", /asked for a pause/],
    ["unreachable", /Couldn't reach the job board/],
    ["too-large", /too large to read/],
    ["bad-answer", /sent something Deckhand couldn't read/],
  ] as const)("shows the text for a %s check error", async (error, text) => {
    mockApi({ search_companies: [acme] }, { watch: { needsTitles: false, companies: [{ ...acmeRow, error }] } });
    render(<WatchCompanies />);

    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  // E — Exceptions: a failed check says what to do, and a missing board asks for the link again
  it("explains a board that could not be found and offers the link again", async () => {
    mockApi({ search_companies: [acme] }, { watch: { needsTitles: false, companies: [{ ...acmeRow, error: "not-found" }] } });
    render(<WatchCompanies />);

    expect(await screen.findByText(/No job board was found at this link/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add board link for Acme" })).toBeInTheDocument();
  });

  // I — Interface: a pasted board link replaces the careers link; anything else is refused
  it("saves a pasted board link", async () => {
    const { puts } = mockApi({ search_companies: [{ company: "Acme" }] });
    render(<WatchCompanies />);
    fireEvent.click(await screen.findByRole("button", { name: "Add board link for Acme" }));
    const input = screen.getByLabelText("Job board link for Acme");
    fireEvent.change(input, { target: { value: "https://acme.com/careers" } });
    fireEvent.click(screen.getByRole("button", { name: "Save link" }));
    expect(screen.getByRole("alert")).toHaveTextContent("That isn't a job board link.");
    expect(puts).toHaveLength(0);

    fireEvent.change(input, { target: { value: acme.careers_url } });
    fireEvent.click(screen.getByRole("button", { name: "Save link" }));
    await waitFor(() => expect(puts[0].body.search_companies).toEqual([acme]));
  });

  // N — Notice: a watched list with no target titles links to where they are set
  it("links to the job preferences when Deckhand needs target titles", async () => {
    mockApi({ search_companies: [acme] }, { watch: { needsTitles: true, companies: [acmeRow] } });
    render(<WatchCompanies />);

    expect(await screen.findByRole("link", { name: "Settings > Job preferences" })).toHaveAttribute("href", "/settings");
  });

  it("shows no titles notice when the titles are set", async () => {
    mockApi({ search_companies: [acme] }, { watch: { needsTitles: false, companies: [acmeRow] } });
    render(<WatchCompanies />);

    await screen.findByText("Lever, 6 open roles", { exact: false }).catch(() => undefined);
    expect(screen.queryByRole("link", { name: "Settings > Job preferences" })).not.toBeInTheDocument();
  });

  // S — State: Check now is offered only when a company has a board
  it("shows Check now only when a company has a job board", async () => {
    mockApi({ search_companies: [{ company: "Globex" }] });
    render(<WatchCompanies />);

    expect(await screen.findByText("No job board found, so Find jobs searches the web for this company.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Check now" })).not.toBeInTheDocument();
  });

  // O — One: Check now POSTs force and reports the jobs added to the Inbox
  it("checks now and says how many jobs went to the Inbox", async () => {
    const { posts } = mockApi({ search_companies: [acme] }, { post: async () => json({ added: 2, ...{ companies: [acmeRow], needsTitles: false } }) });
    render(<WatchCompanies />);
    fireEvent.click(await screen.findByRole("button", { name: "Check now" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Added 2 jobs to your Inbox"));
    expect(posts).toEqual([{ force: true }]);
  });

  it("says one job in the singular", async () => {
    mockApi({ search_companies: [acme] }, { post: async () => json({ added: 1, companies: [acmeRow], needsTitles: false }) });
    render(<WatchCompanies />);
    fireEvent.click(await screen.findByRole("button", { name: "Check now" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Added 1 job to your Inbox"));
  });

  it("says No new jobs when the check added none", async () => {
    mockApi({ search_companies: [acme] }, { post: async () => json({ added: 0, companies: [acmeRow], needsTitles: false }) });
    render(<WatchCompanies />);
    fireEvent.click(await screen.findByRole("button", { name: "Check now" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("No new jobs"));
  });

  // S — State: the button cannot start a second check while one runs
  it("disables Check now while the check runs", async () => {
    let finish!: (res: Response) => void;
    const running = new Promise<Response>((resolve) => { finish = resolve; });
    mockApi({ search_companies: [acme] }, { post: () => running });
    render(<WatchCompanies />);
    fireEvent.click(await screen.findByRole("button", { name: "Check now" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Check now" })).toBeDisabled());
    finish(json({ added: 0, companies: [acmeRow], needsTitles: false }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Check now" })).toBeEnabled());
  });

  // E — Exceptions: a failed check shows the server's message as it is
  it("shows the server's message when a check fails", async () => {
    mockApi({ search_companies: [acme] }, { post: async () => json({ error: "Checking job boards is off in the demo." }, 403) });
    render(<WatchCompanies />);
    fireEvent.click(await screen.findByRole("button", { name: "Check now" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Checking job boards is off in the demo."));
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Check now" })).toBeEnabled();
  });
});
