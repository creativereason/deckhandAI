// Server-only: checks the watched job boards that are due and adds new matching roles to the
// Inbox. No AI. Jobs go to pending only, compared with every tracked job (archived ones included)
// and with what earlier checks already found.
import { boardKey, BOARD_NAMES, type BoardRef } from "@/lib/company-boards";
import { BoardError, fetchDetail, fetchPostings } from "@/lib/company-boards-fetch";
import type { Posting, PostingDetail } from "@/lib/company-boards-parse";
import type { AppConfig } from "@/lib/config";
import { readConfig } from "@/lib/config-repository";
import { normalizeForSection } from "@/lib/job-normalize";
import { jobRepository } from "@/lib/jobs-repository";
import { bestMatch, cleanJobUrl, listingKeys, type KeyedListing, type MatchableListing } from "@/lib/listing-match";
import type { TrackedJob } from "@/lib/supabase-jobs";
import { watchedFromConfig, watchRow, type Watched, type WatchError, type WatchList, type WatchResult, type WatchState } from "@/lib/watch-companies";
import { matchPosting, type WatchMatch } from "@/lib/watch-match";
import { watchStore, type WatchStates, type WatchStore } from "@/lib/watch-store";

const DAY_MS = 86_400_000;
/** "Check now" pressed twice, or in two tabs, checks once. */
const FORCE_GAP_MS = 60_000;
const BOARDS_PER_RUN = 30;
const ADDS_PER_BOARD = 25;
const AT_ONCE = 4;
const SEEN_LIMIT = 1000;

type Job = Record<string, unknown>;

export interface WatchDeps {
  readConfig: () => Promise<AppConfig>;
  store: WatchStore;
  fetchPostings: (ref: BoardRef) => Promise<Posting[]>;
  fetchDetail: (ref: BoardRef, id: string) => Promise<PostingDetail>;
  listForMatching: () => Promise<TrackedJob[]>;
  addJobs: (jobs: Job[]) => Promise<void>;
  now: () => Date;
}

export function defaultWatchDeps(): WatchDeps {
  return {
    readConfig,
    store: watchStore(),
    fetchPostings: (ref) => fetchPostings(ref),
    fetchDetail: (ref, id) => fetchDetail(ref, id),
    listForMatching: () => jobRepository("scraper").listForMatching(),
    addJobs: (jobs) => jobRepository("scraper").addMany("pending", jobs),
    now: () => new Date(),
  };
}

type Board = Watched & { ref: BoardRef; key: string };

interface Find {
  posting: Posting;
  match: WatchMatch;
  /** A tracked job with the same words in another order. */
  like?: MatchableListing;
}

interface BoardResult {
  board: Board;
  open?: number;
  matches?: number;
  finds: Find[];
  seen: string[];
  error?: WatchError;
}

/** One board per name, only those that can be checked. */
function boardsOf(watched: Watched[]): Board[] {
  const boards = watched.filter((w): w is Watched & { ref: BoardRef } => !!w.ref && !w.avoided);
  return [...new Map(boards.map((w) => [boardKey(w.ref), { ...w, key: boardKey(w.ref) }])).values()];
}

async function claimDue(boards: Board[], force: boolean, deps: WatchDeps): Promise<Board[]> {
  if (!boards.length) return [];
  const now = deps.now();
  const cutoff = new Date(now.getTime() - (force ? FORCE_GAP_MS : DAY_MS));
  const states = await deps.store.read();
  const lastChecked = (b: Board) => Date.parse(states[b.key]?.checkedAt ?? "") || 0;
  const due = boards.filter((b) => lastChecked(b) < cutoff.getTime()).sort((a, b) => lastChecked(a) - lastChecked(b));
  const claimed = new Set(await deps.store.claim(due.slice(0, BOARDS_PER_RUN).map((b) => b.key), now, cutoff));
  return boards.filter((b) => claimed.has(b.key));
}

async function inBatches<T, R>(items: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += AT_ONCE) out.push(...(await Promise.all(items.slice(i, i + AT_ONCE).map(work))));
  return out;
}

type Fetched = { board: Board; postings: Posting[]; error?: WatchError };

/** After one "slow down" from a board service, the rest of its boards wait too. */
function fetcher(deps: WatchDeps) {
  const paused = new Set<string>();
  return async (board: Board): Promise<Fetched> => {
    const service = BOARD_NAMES[board.ref.provider];
    if (paused.has(service)) return { board, postings: [], error: "rate-limited" };
    try {
      return { board, postings: await deps.fetchPostings(board.ref) };
    } catch (err) {
      const error = err instanceof BoardError ? err.code : "unreachable";
      if (error === "rate-limited") paused.add(service);
      return { board, postings: [], error };
    }
  };
}

type Tracked = KeyedListing & MatchableListing;

const tracked = (listing: MatchableListing, archived = false): Tracked => ({ ...listing, archived, keys: listingKeys(listing) });

/** Decides which of a board's openings are new. Adds them to `known`, so a batch can't repeat itself. */
function sift({ board, postings, error }: Fetched, config: AppConfig, state: WatchState | undefined, known: Tracked[]): BoardResult {
  if (error) return { board, error, finds: [], seen: [] };
  const seenBefore = new Set(state?.seen);
  const result: BoardResult = { board, open: postings.length, matches: 0, finds: [], seen: [] };
  for (const posting of postings) {
    const match = matchPosting(posting, config.preferences);
    if (!match) continue;
    result.matches! += 1;
    const listing = { company: board.company, role: posting.title, url: cleanJobUrl(posting.url) };
    const { url, role } = listingKeys(listing);
    const keys = [url, `role:${role}`];
    const hit = bestMatch(listing, known);
    const isKnown = keys.some((k) => seenBefore.has(k)) || (hit && hit.reason !== "word-order");
    if (!isKnown && result.finds.length >= ADDS_PER_BOARD) continue;
    result.seen.push(...keys);
    if (isKnown) continue;
    result.finds.push({ posting: { ...posting, url: listing.url }, match, like: hit?.found });
    known.push(tracked(listing));
  }
  return result;
}

async function detailed(board: Board, find: Find, deps: WatchDeps): Promise<Find> {
  if (board.ref.provider !== "greenhouse") return find;
  try {
    const detail = await deps.fetchDetail(board.ref, find.posting.id);
    return { ...find, posting: { ...find.posting, ...detail } };
  } catch {
    // The role is still worth showing; its page has the rest.
    return find;
  }
}

function notes({ company, ref }: Board, { posting, match, like }: Find): string {
  return [
    `From ${company}'s ${BOARD_NAMES[ref.provider]} job board.`,
    posting.places.length ? `Location: ${posting.places.join("; ")}.` : "Location: not listed.",
    posting.remote ? "The posting says remote." : "",
    match.note,
    like ? `Possible duplicate of ${like.role} at ${like.company}.` : "",
    posting.summary ? `\n${posting.summary}` : "Open the posting for details.",
  ].filter(Boolean).join("\n");
}

function pendingJob(board: Board, find: Find, today: string): Job {
  const { title, url, salary } = find.posting;
  return normalizeForSection({ company: board.company, role: title, url, salary, notes: notes(board, find), scrapeGroup: find.match.group, scrapeDate: today }, "pending");
}

async function addFinds(results: BoardResult[], deps: WatchDeps): Promise<number> {
  const finds = results.flatMap((r) => r.finds.map((find) => ({ board: r.board, find })));
  if (!finds.length) return 0;
  const today = deps.now().toISOString().slice(0, 10);
  const jobs = await inBatches(finds, async ({ board, find }) => pendingJob(board, await detailed(board, find, deps), today));
  await deps.addJobs(jobs);
  return jobs.length;
}

/** A failed check keeps the last counts, and remembers nothing it did not save. */
function nextState(result: BoardResult, before: WatchState | undefined, saved: boolean, checkedAt: string): WatchState {
  const error = result.error ?? (!saved && result.finds.length ? ("save-failed" as const) : undefined);
  if (result.error) return { ...before, seen: before?.seen ?? [], checkedAt, error };
  // With nothing to add, every key here is a job already tracked, so it is safe to keep.
  const fresh = saved || !result.finds.length ? result.seen : [];
  const seen = [...new Set([...(before?.seen ?? []), ...fresh])].slice(-SEEN_LIMIT);
  return { checkedAt, openRoles: result.open, matches: result.matches, error, seen };
}

async function checkBoards(boards: Board[], config: AppConfig, deps: WatchDeps): Promise<number> {
  const before = await deps.store.read();
  const fetched = await inBatches(boards, fetcher(deps));
  let results: BoardResult[] = fetched.map(({ board, error }) => ({ board, error: error ?? "save-failed", finds: [], seen: [] }));
  let added = 0;
  let saved = false;
  try {
    const known = (await deps.listForMatching()).map((job) => tracked(job, job.archived));
    results = fetched.map((f) => sift(f, config, before[f.board.key], known));
    added = await addFinds(results, deps);
    saved = true;
  } catch (err) {
    console.error("Watch companies: could not save new jobs", err);
  }
  const checkedAt = deps.now().toISOString();
  const states: WatchStates = Object.fromEntries(results.map((r) => [r.board.key, nextState(r, before[r.board.key], saved, checkedAt)]));
  await deps.store.save(states);
  return added;
}

async function listing(config: AppConfig, deps: WatchDeps): Promise<WatchList> {
  const watched = watchedFromConfig(config);
  const states = watched.some((w) => w.ref) ? await deps.store.read() : {};
  return {
    companies: watched.map((w) => watchRow(w, w.ref && states[boardKey(w.ref)])),
    needsTitles: !(config.preferences?.titles ?? []).some((title) => title.trim()),
  };
}

export async function watchedRows(deps: WatchDeps): Promise<WatchList> {
  return listing(await deps.readConfig(), deps);
}

async function run({ force }: { force: boolean }, deps: WatchDeps): Promise<WatchResult> {
  const config = await deps.readConfig();
  const boards = await claimDue(boardsOf(watchedFromConfig(config)), force, deps);
  const added = boards.length ? await checkBoards(boards, config, deps) : 0;
  return { added, ...(await listing(config, deps)) };
}

// One run at a time, so a second one reads what the first one wrote.
let queue: Promise<unknown> = Promise.resolve();

export function checkWatched(options: { force: boolean }, deps: WatchDeps): Promise<WatchResult> {
  const next = queue.then(() => run(options, deps));
  queue = next.catch(() => {});
  return next;
}
