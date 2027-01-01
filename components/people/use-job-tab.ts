"use client";
import { useState } from "react";

export const JOB_TABS = ["overview", "company", "people", "documents"] as const;
export type JobTab = (typeof JOB_TABS)[number];

const asTab = (value: unknown): JobTab => JOB_TABS.find((tab) => tab === value) ?? "overview";

/** The same link, opening on `tab`. */
export function withTab(href: string, tab: JobTab): string {
  return tab === "overview" ? href : `${href}&tab=${tab}`;
}

/** replaceState, so a reload keeps the tab without a history entry for each click. */
function writeTab(tab: JobTab) {
  const url = new URL(window.location.href);
  if (tab === "overview") url.searchParams.delete("tab");
  else url.searchParams.set("tab", tab);
  window.history.replaceState(null, "", url);
}

export function useJobTab(param: string | null): [JobTab, (tab: unknown) => void] {
  const [held, setHeld] = useState({ param, tab: asTab(param) });
  // A link to the same page with another ?tab= changes the param without remounting.
  if (held.param !== param) setHeld({ param, tab: asTab(param) });
  const select = (value: unknown) => {
    const tab = asTab(value);
    setHeld((current) => ({ ...current, tab }));
    writeTab(tab);
  };
  return [held.tab, select];
}
