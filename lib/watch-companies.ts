// What the Watch companies list shows. Client-safe and pure.
import { BOARD_NAMES, boardFromUrl, type BoardRef } from "@/lib/company-boards";
import type { BoardErrorCode } from "@/lib/company-boards-fetch";
import type { AppConfig } from "@/lib/config";
import { isAvoided } from "@/lib/watch-match";

export type WatchError = BoardErrorCode | "save-failed";

export const WATCH_ERRORS: Record<WatchError, string> = {
  "not-found": "No job board was found at this link. Paste the board link again.",
  "rate-limited": "The job board asked for a pause. Press Check now later.",
  unreachable: "Couldn't reach the job board. Press Check now to try again.",
  "too-large": "This board is too large to read. Remove it and add it again without a careers link to search the web instead.",
  "bad-answer": "The job board sent something Deckhand couldn't read. Press Check now later.",
  "save-failed": "Couldn't save the new jobs. Press Check now to try again.",
};

export interface WatchState {
  checkedAt?: string;
  openRoles?: number;
  matches?: number;
  error?: WatchError;
  /** Keys of matching roles already added or tracked, so one that leaves the board never returns. */
  seen: string[];
}

export interface Watched {
  company: string;
  careersUrl: string;
  ref?: BoardRef;
  avoided: boolean;
}

export interface WatchRow extends Omit<WatchState, "seen"> {
  company: string;
  careersUrl: string;
  /** "Greenhouse", "Lever" or "Ashby". Absent when the link names no board. */
  board?: string;
  avoided: boolean;
}

export interface WatchList {
  companies: WatchRow[];
  needsTitles: boolean;
}

export interface WatchResult extends WatchList {
  added: number;
}

const trimmed = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export function watchedFromConfig(config: AppConfig): Watched[] {
  const list = Array.isArray(config.search_companies) ? config.search_companies : [];
  return list.flatMap((entry) => {
    const company = trimmed(entry?.company);
    if (!company) return [];
    const careersUrl = trimmed(entry.careers_url);
    return [{ company, careersUrl, ref: boardFromUrl(careersUrl), avoided: isAvoided(company, config.preferences) }];
  });
}

export function watchRow({ company, careersUrl, ref, avoided }: Watched, state?: WatchState): WatchRow {
  const { checkedAt, openRoles, matches, error } = state ?? {};
  return { company, careersUrl, avoided, ...(ref ? { board: BOARD_NAMES[ref.provider], checkedAt, openRoles, matches, error } : {}) };
}
