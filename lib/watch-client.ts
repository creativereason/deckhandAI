// The browser's side of Watch companies. One check at a time across tabs where the browser can
// say so; the server also refuses to check a board twice.
import type { WatchList, WatchResult } from "@/lib/watch-companies";

export const WATCH_CHECKED_EVENT = "watch-checked";
const URL = "/api/watch-companies";

async function answer<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(body?.companies)) throw new Error(body?.error ?? "Couldn't check your companies. Try again.");
  return body as T;
}

export const fetchWatchList = async (): Promise<WatchList> => answer<WatchList>(await fetch(URL));

async function post(force: boolean): Promise<WatchResult> {
  const res = await fetch(URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ force }) });
  const result = await answer<WatchResult>(res);
  window.dispatchEvent(new CustomEvent<WatchResult>(WATCH_CHECKED_EVENT, { detail: result }));
  return result;
}

/** `force` checks every board now; without it only those not checked in the last day. */
export async function runWatchCheck(force: boolean): Promise<WatchResult> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  return locks ? await locks.request("watch-companies", () => post(force)) : post(force);
}
