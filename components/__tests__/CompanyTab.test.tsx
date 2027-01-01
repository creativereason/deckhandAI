import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import CompanyTab from "@/components/company/CompanyTab";
import type { BriefRecord } from "@/lib/company-brief-types";

const fact = (value: string, over = {}) => ({ value, sourceUrl: "https://news.example/h", sourceLabel: "news.example/h", ...over });
const record: BriefRecord = {
  site: "harborline.example", researchedAt: "2026-12-28T12:00:00.000Z",
  brief: {
    about: { text: "Harborline makes scheduling software for ports.", sources: [{ url: "https://harborline.example/about", label: "harborline.example/about" }] },
    stage: fact("Series C, $60M raised", { date: "2026-03" }), size: null, layoffs: null, news: [fact("Opened a Rotterdam office", { date: "2026-10-14" })],
    openRoles: { count: 14, inArea: 3, area: "design", sourceUrl: "https://boards.greenhouse.io/harborline", sourceLabel: "Greenhouse" },
    careersUrl: "https://boards.greenhouse.io/harborline",
  },
};
const ready = { available: true, estimateUsd: 0.04 };
type Answer = { status?: number; body: unknown };

function serve({ saved = null as BriefRecord | null, status = ready as object, posts = [] as Answer[] } = {}) {
  const queue = [...posts];
  const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const { body, status: code = 200 } = init?.method === "POST" ? queue.shift()! : { body: { brief: saved, status } };
    return new Response(JSON.stringify(body), { status: code });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const researched = (over = {}): Answer => ({ body: { brief: record, costUsd: 0.04, saved: true, ...over } });
const show = (active = true) => render(<CompanyTab company="Harborline" jobId="j1" active={active} />);
const press = async (name: string | RegExp) => fireEvent.click(await screen.findByRole("button", { name }));
const sent = (fetchMock: ReturnType<typeof serve>) => fetchMock.mock.calls.flatMap(([, init]) => (init?.method === "POST" ? [JSON.parse(String(init.body))] : []));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("CompanyTab", () => {
  it("asks for nothing when the tab was never opened", () => {
    const fetchMock = serve();
    show(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("offers research with its cost, without starting it", async () => {
    const fetchMock = serve();
    show();
    expect(await screen.findByRole("button", { name: "Research this company" })).toBeEnabled();
    expect(screen.getByText(/Usually about \$0\.04/)).toBeInTheDocument();
    expect(sent(fetchMock)).toEqual([]);
  });
  it("says why when research isn't available", async () => {
    serve({ status: { available: false, reason: "Company briefs are turned off." } });
    show();
    expect(await screen.findByText("Company briefs are turned off.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Research this company" })).not.toBeInTheDocument();
  });
  it("shows the brief and what it cost after research", async () => {
    const fetchMock = serve({ posts: [researched()] });
    show();
    await press("Research this company");
    expect(await screen.findByRole("heading", { name: "About Harborline" })).toBeInTheDocument();
    expect(screen.getByText("This research cost about $0.04")).toBeInTheDocument();
    expect(sent(fetchMock)).toEqual([{ jobId: "j1" }]);
  });
  it("shows a saved brief with its sources and Not found for the rest", async () => {
    serve({ saved: record });
    show();
    expect(await screen.findByText("Series C, $60M raised")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "news.example/h, Mar 2026" })).toHaveAttribute("href", "https://news.example/h");
    expect(screen.getByRole("link", { name: "news.example/h, Oct 14, 2026" })).toBeInTheDocument();
    expect(screen.getByText("14, 3 in design")).toBeInTheDocument();
    expect(screen.getAllByText("Not found")).toHaveLength(2);
    expect(screen.getByText("That doesn't mean there were none.")).toBeInTheDocument();
    expect(screen.getByText(/Researched Dec 28/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh, about $0.04" })).toBeInTheDocument();
  });
  it("says a size is an estimate and shows another source's when they differ", async () => {
    serve({ saved: { ...record, brief: { ...record.brief, size: fact("1,200 employees"), otherSize: fact("90 employees", { estimate: true, sourceLabel: "data.example" }) } } });
    show();
    expect(await screen.findByText("1,200 employees")).toBeInTheDocument();
    expect(screen.getByText(/Another source's estimate: 90 employees/)).toBeInTheDocument();
    expect(screen.queryByText("Estimate")).not.toBeInTheDocument();
  });
  it("links to the careers page when roles couldn't be counted", async () => {
    serve({ saved: { ...record, brief: { ...record.brief, openRoles: null } } });
    show();
    expect(await screen.findByRole("link", { name: "See the careers page" })).toHaveAttribute("href", record.brief.careersUrl);
  });
  it("researches again with the website when it is the wrong company", async () => {
    const fetchMock = serve({ saved: record, posts: [researched()] });
    show();
    await press("Choose another company");
    fireEvent.change(screen.getByLabelText("Company website"), { target: { value: "fernwood.example" } });
    await press("Research again");
    await waitFor(() => expect(screen.queryByLabelText("Company website")).not.toBeInTheDocument());
    expect(sent(fetchMock)).toEqual([{ jobId: "j1", site: "fernwood.example" }]);
  });
  it("shows the error and keeps the brief when a refresh fails", async () => {
    serve({ saved: record, posts: [{ status: 502, body: { error: "The research didn't work. Try again." } }] });
    show();
    await press(/^Refresh/);
    expect(await screen.findByRole("alert")).toHaveTextContent("didn't work");
    expect(screen.getByText("Series C, $60M raised")).toBeInTheDocument();
  });
  it("says the brief is the earlier one when a refresh finds nothing", async () => {
    serve({ saved: record, posts: [researched({ foundNothing: true })] });
    show();
    await press(/^Refresh/);
    expect(await screen.findByText("Nothing found this time, so this is still the earlier brief.")).toBeInTheDocument();
    expect(screen.getByText("Series C, $60M raised")).toBeInTheDocument();
  });
  it("says so when the brief couldn't be saved", async () => {
    serve({ posts: [researched({ saved: false })] });
    show();
    await press("Research this company");
    expect(await screen.findByText(/couldn't be saved/)).toBeInTheDocument();
  });
  it("offers to try again when the saved brief can't be loaded", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "Company briefs aren't set up yet." }), { status: 503 })));
    show();
    expect(await screen.findByRole("alert")).toHaveTextContent("aren't set up");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
