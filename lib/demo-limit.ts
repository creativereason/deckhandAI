// The public demo runs on free allowances that every visitor shares. When one is used up, visitors see
// this instead of the provider's raw error. Anywhere else the real error is more use.

export const DEMO_LIMIT_MESSAGE =
  "The demo's free AI allowance is used up for now. Everyone shares it and it refills daily, so try again later. The rest of the demo still works.";

// 402: out of credit. 429: too many requests, by the minute or by the day.
const USED_UP = new Set([402, 429]);

/** What to tell a demo visitor about this response, or null when the usual error applies. */
export const demoLimitFor = (status: number): string | null =>
  process.env.DEMO_MODE === "true" && USED_UP.has(status) ? DEMO_LIMIT_MESSAGE : null;

/** The demo's message when that is what went wrong, else the route's own. */
export const messageFor = (err: unknown, usual: string): string =>
  err instanceof Error && err.message === DEMO_LIMIT_MESSAGE ? DEMO_LIMIT_MESSAGE : usual;
