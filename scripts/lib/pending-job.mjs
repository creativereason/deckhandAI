/**
 * Pure helpers for the standalone scrapers that add to the `pending` queue.
 * The shape matches lib/scrape-run.ts (PendingJob): scraping writes to pending
 * only, and triage moves a job into prospect/applied later.
 */

/** Every section a job can already live in, so a dedupe sees all of them. */
export const JOB_SECTIONS = ["applied", "prospect", "local", "staffing", "passed", "pending"];

/** Every job on the board, with removed (soft-deleted) rows included when the caller read them. */
export function allTrackedJobs(board) {
  return JOB_SECTIONS.flatMap((section) => board[section] ?? []);
}

/**
 * A scraped listing shaped as a pending job. Anything that is not "local" is "remote",
 * so a bad value can never put a job in a group the app does not know.
 * @param {{ company: string, role: string, url: string, salary?: string, notes?: string,
 *   scrapeGroup?: string, scrapeDate: string, fit?: string }} fields
 */
export function pendingJob({ company, role, url, salary = "", notes = "", scrapeGroup, scrapeDate, fit }) {
  return {
    company,
    role,
    url,
    salary,
    notes,
    scrapeGroup: scrapeGroup === "local" ? "local" : "remote",
    scrapeDate,
    ...(fit ? { fit } : {}),
  };
}
