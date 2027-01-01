import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import DailySearch from "@/components/find-jobs/DailySearch";
import type { DailySearchRecord } from "@/lib/daily-search-store";
import type { DailySearchStatus } from "@/lib/daily-search-status";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const OFF: DailySearchStatus = { offered: true, enabled: false, last: null, monthlyUsd: null };
const RUN: DailySearchRecord = { day: "2030-12-30", startedAt: "2030-12-30T12:00:00Z", finishedAt: "2030-12-30T12:02:00Z", nextIndex: 0, ran: 3, total: 3, added: 3, error: "" };
const NAME = "Search every weekday morning";

type Reply = { status?: number; body: unknown };

function mockApi(get: Reply, put?: Reply) {
  const fetchMock = vi.fn(async (_: string, init?: RequestInit) => {
    const reply = init?.method === "PUT" ? put! : get;
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function show(status: Partial<DailySearchStatus> = {}, put?: Reply, ready = true) {
  const fetchMock = mockApi({ body: { ...OFF, ...status } }, put);
  render(<DailySearch ready={ready} />);
  await screen.findByRole("switch", { name: NAME });
  return fetchMock;
}

const toggle = () => screen.getByRole("switch", { name: NAME });

describe("DailySearch", () => {
  // Z — Zero
  it("shows nothing when the answer doesn't say whether it is offered", async () => {
    const fetchMock = mockApi({ body: {} });
    const { container } = render(<DailySearch ready />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("shows how to schedule it yourself when it isn't offered", async () => {
    mockApi({ body: { ...OFF, offered: false } });
    render(<DailySearch ready />);
    expect(await screen.findByRole("link", { name: "See how to schedule it." })).toHaveAttribute("href", "https://github.com/creativereason/deckhandAI/blob/main/docs/scheduled-job-search.md");
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  // O — One
  it("shows the switch off, with no amount, when there is nothing to estimate from", async () => {
    await show();
    expect(toggle()).not.toBeChecked();
    expect(toggle()).toHaveAccessibleDescription("Around 7 am Eastern. Costs about the same as pressing Run each weekday.");
  });

  it("shows the monthly amount when there is an estimate", async () => {
    await show({ monthlyUsd: 4.4 });
    expect(screen.getByText("Around 7 am Eastern. About $4.40 a month at your current average.")).toBeInTheDocument();
  });

  it("says under a cent when the estimate is tiny", async () => {
    await show({ monthlyUsd: 0.004 });
    expect(screen.getByText(/Under \$0\.01 a month at your current average\./)).toBeInTheDocument();
  });

  // M — Many: every way the last run can read
  it.each<[string, Partial<DailySearchRecord>, string]>([
    ["added jobs", {}, "Last ran Dec 30: added 3 jobs."],
    ["added one job", { added: 1 }, "Last ran Dec 30: added 1 job."],
    ["added none", { added: 0 }, "Last ran Dec 30: no new jobs."],
    ["ran out of time", { ran: 2 }, "Last ran Dec 30: added 3 jobs. Only 2 of 3 searches fit. The next run starts with the rest."],
    ["failed a search", { error: "Rate limited" }, "Last ran Dec 30: added 3 jobs. Rate limited"],
    ["couldn't search", { ran: 0, added: 0, error: "Add an AI key." }, "Dec 30: didn't search. Add an AI key."],
    ["was cut off", { finishedAt: null, ran: 1, added: 1 }, "Dec 30: the run hasn't finished. Added 1 job so far."],
  ])("says so when the last run %s", async (_, change, line) => {
    await show({ last: { ...RUN, ...change } });
    expect(screen.getByText(line)).toBeInTheDocument();
  });

  // B — Boundary
  it("disables the switch and says why when it can't run", async () => {
    await show({ reason: "Find jobs is turned off." });
    expect(toggle()).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Find jobs is turned off.")).toBeInTheDocument();
  });

  it("disables turning it on when searching isn't set up", async () => {
    await show({}, undefined, false);
    expect(toggle()).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Set up searching above first.")).toBeInTheDocument();
  });

  it("lets it be turned off when searching isn't set up", async () => {
    await show({ enabled: true }, undefined, false);
    expect(toggle()).not.toHaveAttribute("aria-disabled", "true");
  });

  // I — Interface
  it("saves the choice when switched on", async () => {
    const fetchMock = await show({}, { body: { ...OFF, enabled: true } });
    fireEvent.click(toggle());
    await waitFor(() => expect(toggle()).toBeChecked());
    const [url, init] = fetchMock.mock.calls.at(-1)!;
    expect([url, init?.method, init?.body]).toEqual(["/api/job-search/daily", "PUT", '{"enabled":true}']);
  });

  // E — Exception
  it("puts the switch back and says why when saving fails", async () => {
    await show({}, { status: 409, body: { error: "Apply the database update." } });
    fireEvent.click(toggle());
    expect(await screen.findByRole("alert")).toHaveTextContent("Apply the database update.");
    expect(toggle()).not.toBeChecked();
  });

  it("says it couldn't load when the setting can't be read", async () => {
    mockApi({ status: 503, body: { error: "x" } });
    render(<DailySearch ready />);
    expect(await screen.findByText("Deckhand couldn't load the daily search setting. Reload the page to try again.")).toBeInTheDocument();
  });
});
