// Server-only: reads a company's public job board. The host is always one of the fixed ones below
// and the board name is checked and encoded, so nothing in config can point a request elsewhere.
// No keys, no cookies, no redirects.
import { BOARD_TOKEN, type BoardProvider, type BoardRef } from "@/lib/company-boards";
import { MAX_POSTINGS, parseAshby, parseGreenhouse, parseGreenhouseDetail, parseLever, type Posting, type PostingDetail } from "@/lib/company-boards-parse";

export const MAX_BYTES = 15_000_000;
const TIMEOUT_MS = 10_000;

export type BoardErrorCode = "not-found" | "rate-limited" | "unreachable" | "too-large" | "bad-answer";

export class BoardError extends Error {
  constructor(readonly code: BoardErrorCode) { super(`Job board: ${code}`); }
}

type Http = (url: string, init: RequestInit) => Promise<Response>;

const GREENHOUSE = "https://boards-api.greenhouse.io/v1/boards";

const BOARDS: Record<BoardProvider, { list: (name: string) => string; parse: (body: unknown) => Posting[] }> = {
  greenhouse: { list: (name) => `${GREENHOUSE}/${name}/jobs`, parse: parseGreenhouse },
  lever: { list: (name) => `https://api.lever.co/v0/postings/${name}?mode=json&limit=${MAX_POSTINGS}`, parse: parseLever },
  "lever-eu": { list: (name) => `https://api.eu.lever.co/v0/postings/${name}?mode=json&limit=${MAX_POSTINGS}`, parse: parseLever },
  ashby: { list: (name) => `https://api.ashbyhq.com/posting-api/job-board/${name}?includeCompensation=true`, parse: parseAshby },
};

function encodedName(ref: BoardRef): string {
  if (!BOARD_TOKEN.test(ref.token)) throw new BoardError("not-found");
  return encodeURIComponent(ref.token);
}

function statusError(status: number): BoardError {
  if (status === 404) return new BoardError("not-found");
  return new BoardError(status === 429 ? "rate-limited" : "unreachable");
}

/** Stops as soon as the answer passes the limit, whatever its headers claimed. */
async function boundedText(res: Response): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) throw new BoardError("too-large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf-8");
}

async function download(url: string, http: Http): Promise<string> {
  try {
    const res = await http(url, { redirect: "manual", credentials: "omit", cache: "no-store", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw statusError(res.status);
    return await boundedText(res);
  } catch (err) {
    throw err instanceof BoardError ? err : new BoardError("unreachable");
  }
}

async function read<T>(url: string, parse: (body: unknown) => T, http: Http): Promise<T> {
  const text = await download(url, http);
  try {
    return parse(JSON.parse(text));
  } catch {
    throw new BoardError("bad-answer");
  }
}

export async function fetchPostings(ref: BoardRef, http: Http = fetch): Promise<Posting[]> {
  const board = BOARDS[ref.provider];
  return read(board.list(encodedName(ref)), board.parse, http);
}

/** Greenhouse's list has no description or pay, so those are read one posting at a time. */
export async function fetchDetail(ref: BoardRef, id: string, http: Http = fetch): Promise<PostingDetail> {
  if (ref.provider !== "greenhouse" || !/^\d+$/.test(id)) throw new BoardError("not-found");
  return read(`${GREENHOUSE}/${encodedName(ref)}/jobs/${id}?pay_transparency=true`, parseGreenhouseDetail, http);
}
