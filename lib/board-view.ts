export type BoardView = "board" | "inbox" | "today";
export type InboxTab = "review" | "find";

const PARAM = "view";
const TAB_PARAM = "tab";

/** The link other pages use to open Find jobs, a tab of the inbox. */
export const FIND_JOBS_HREF = "/?view=inbox&tab=find";

function toSearch(params: URLSearchParams): string {
  const query = params.toString();
  return query ? `?${query}` : "";
}

/** Anything other than `?view=inbox` or `?view=today` is the board, so a bad or stale link never shows a blank page. */
export function parseBoardView(search: string): BoardView {
  const value = new URLSearchParams(search).get(PARAM);
  return value === "inbox" || value === "today" ? value : "board";
}

/** The board is the default view, so its URL carries no parameter. Other parameters are kept, except the inbox tab: a new view starts on its first tab. */
export function boardViewSearch(view: BoardView, currentSearch: string): string {
  const params = new URLSearchParams(currentSearch);
  params.delete(TAB_PARAM);
  if (view === "board") params.delete(PARAM);
  else params.set(PARAM, view);
  return toSearch(params);
}

/** Anything other than `tab=find` is the review tab. */
export function parseInboxTab(search: string): InboxTab {
  return new URLSearchParams(search).get(TAB_PARAM) === "find" ? "find" : "review";
}

/** Review is the default tab, so its URL carries no tab parameter. */
export function inboxTabSearch(tab: InboxTab, currentSearch: string): string {
  const params = new URLSearchParams(currentSearch);
  if (tab === "review") params.delete(TAB_PARAM);
  else params.set(TAB_PARAM, tab);
  return toSearch(params);
}
