"use client";
import { useCallback, useSyncExternalStore } from "react";
import { boardViewSearch, inboxTabSearch, parseBoardView, parseInboxTab, type BoardView, type InboxTab } from "@/lib/board-view";

const CHANGE_EVENT = "boardviewchange";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

const currentSearch = () => window.location.search;
// The server cannot see the URL's query string, so it renders the default board.
const serverSearch = () => "";

function useSearch(): string {
  return useSyncExternalStore(subscribe, currentSearch, serverSearch);
}

function pushSearch(next: string) {
  window.history.pushState(null, "", `${window.location.pathname}${next}${window.location.hash}`);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** The URL is the source of truth, so a reload, a shared link and the back button all agree. */
export function useBoardView(): [BoardView, (view: BoardView) => void] {
  const search = useSearch();
  const setView = useCallback((view: BoardView) => pushSearch(boardViewSearch(view, window.location.search)), []);
  return [parseBoardView(search), setView];
}

/** The inbox's tab, kept in the URL the same way as the view. */
export function useInboxTab(): [InboxTab, (tab: InboxTab) => void] {
  const search = useSearch();
  const setTab = useCallback((tab: InboxTab) => pushSearch(inboxTabSearch(tab, window.location.search)), []);
  return [parseInboxTab(search), setTab];
}
