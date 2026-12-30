// Which public job board a careers link points at. Pure and client-safe. Only the boards' own
// hosts count, and only the board's name is taken from the link: the address Deckhand fetches is
// always built from fixed hosts (lib/company-boards-fetch.ts). A board is never guessed from a
// company's name, because names collide.
//
// Greenhouse https://docs.greenhouse.io/job-board.html
// Lever      https://github.com/lever/postings-api
// Ashby      https://developers.ashbyhq.com/docs/public-job-posting-api

export type BoardProvider = "greenhouse" | "lever" | "lever-eu" | "ashby";

export interface BoardRef {
  provider: BoardProvider;
  token: string;
}

export const BOARD_NAMES: Record<BoardProvider, string> = { greenhouse: "Greenhouse", lever: "Lever", "lever-eu": "Lever", ashby: "Ashby" };

/** Starts with a letter or number, so "." and ".." can't pass, and has no "/", "?", "#" or "%". */
export const BOARD_TOKEN = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,99}$/;

type Reader = (url: URL) => string | null | undefined;

const segment = (index: number): Reader => (url) => url.pathname.split("/").filter(Boolean)[index];

/** A path under a fixed prefix, such as /v1/boards/{name}. */
const under = (...prefix: string[]): Reader => (url) => {
  const parts = url.pathname.split("/").filter(Boolean);
  return prefix.every((part, i) => parts[i] === part) ? parts[prefix.length] : undefined;
};

/** A hosted board page, or Greenhouse's embed addresses, which name the board in `for`. */
const greenhousePage: Reader = (url) => (segment(0)(url) === "embed" ? url.searchParams.get("for") : segment(0)(url));

// Greenhouse's EU pages are served by the same API host; there is no documented EU API.
const HOSTS: Record<string, [BoardProvider, Reader]> = {
  "boards.greenhouse.io": ["greenhouse", greenhousePage],
  "job-boards.greenhouse.io": ["greenhouse", greenhousePage],
  "boards.eu.greenhouse.io": ["greenhouse", greenhousePage],
  "job-boards.eu.greenhouse.io": ["greenhouse", greenhousePage],
  "boards-api.greenhouse.io": ["greenhouse", under("v1", "boards")],
  "jobs.lever.co": ["lever", segment(0)],
  "api.lever.co": ["lever", under("v0", "postings")],
  "jobs.eu.lever.co": ["lever-eu", segment(0)],
  "api.eu.lever.co": ["lever-eu", under("v0", "postings")],
  "jobs.ashbyhq.com": ["ashby", segment(0)],
  "api.ashbyhq.com": ["ashby", under("posting-api", "job-board")],
};

function webUrl(link: string): URL | undefined {
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(link) ? link : `https://${link}`);
    return url.protocol === "https:" || url.protocol === "http:" ? url : undefined;
  } catch {
    return undefined;
  }
}

function decoded(value: string): string | undefined {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

export function boardFromUrl(link: unknown): BoardRef | undefined {
  const url = typeof link === "string" && link.trim() ? webUrl(link.trim()) : undefined;
  if (!url || !Object.hasOwn(HOSTS, url.hostname)) return undefined;
  const [provider, read] = HOSTS[url.hostname];
  const token = decoded(read(url) ?? "");
  return token && BOARD_TOKEN.test(token) ? { provider, token } : undefined;
}

export const boardKey = ({ provider, token }: BoardRef): string => `${provider}:${token.toLowerCase()}`;
