import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import ScrapeReviewQueue from "@/components/ScrapeReviewQueue";
import { submitReview } from "@/lib/review-client";
import type { PendingJob } from "@/lib/jobs";

vi.mock("@/lib/review-client", () => ({ submitReview: vi.fn() }));
vi.mock("@/components/use-score-pending", () => ({ useScorePending: () => false }));

const twin = (id: string, salary: string): PendingJob => ({
  id, company: "Acme", role: "Designer", url: `https://x.test/${id}`, salary,
  notes: "", scrapeGroup: "remote", scrapeDate: "2026-01-01", fit: "good", scoreRationale: `why ${id}`,
});
const twins = [twin("a", "$100k"), twin("b", "$200k")];

beforeEach(() => {
  vi.mocked(submitReview).mockReset();
  vi.mocked(submitReview).mockResolvedValue({ ok: true });
});

describe("ScrapeReviewQueue with two jobs that share a company and role", () => {
  const dismissSecond = () => fireEvent.click(screen.getAllByRole("button", { name: "Dismiss Acme" })[1]);

  it("sends the id of the job that was clicked", async () => {
    render(<ScrapeReviewQueue pending={twins} onUpdate={() => {}} />);

    dismissSecond();

    await waitFor(() => expect(submitReview).toHaveBeenCalledWith(expect.objectContaining({ job: twins[1] })));
  });

  it("hides only the job that was acted on", async () => {
    render(<ScrapeReviewQueue pending={twins} onUpdate={() => {}} />);

    dismissSecond();

    await waitFor(() => expect(screen.queryByText("$200k")).not.toBeInTheDocument());
    expect(screen.getByText("$100k")).toBeInTheDocument();
  });

  it("keeps each job's fit choice to itself", () => {
    render(<ScrapeReviewQueue pending={twins} onUpdate={() => {}} />);
    const strong = () => screen.getAllByRole("radio", { name: /strong/i });

    fireEvent.click(strong()[1]);

    expect(strong()[0]).not.toBeChecked();
    expect(strong()[1]).toBeChecked();
  });
});
