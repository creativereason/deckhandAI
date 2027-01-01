// What Find people sends back. Client-safe types: the search is lib/find-people.ts.

/** Someone a public page names at the company. Nothing here is saved until the person adds them. */
export interface FoundPerson {
  name: string;
  title: string;
  /** Their own LinkedIn profile when a search result was that profile, else "". */
  link: string;
  reason: string;
  /** The posting says the role reports to someone with this title. */
  hiringManager: boolean;
  /** As their own profile gives it, else "". */
  location: string;
  /** That location is in or around the place searched near. */
  near: boolean;
  sourceUrl: string;
  sourceLabel: string;
}

/** GET /api/contacts/find */
export type FindPeopleStatus =
  | { available: true; /** null: this model has no known price. */ estimateUsd: number | null; /** The place in Settings, or "". */ home?: string }
  | { available: false; reason: string };

/** POST /api/contacts/find, with { jobId, site?, near? }. A failure is { error } instead. */
export interface FindPeopleResult {
  people: FoundPerson[];
  /** null: the price isn't known. */
  costUsd: number | null;
}
