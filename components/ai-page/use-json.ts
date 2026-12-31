"use client";
import { useCallback, useEffect, useState } from "react";

export type Loaded<T> = { state: "loading" } | { state: "failed"; status: number } | { state: "ready"; data: T };

async function load<T>(url: string): Promise<Loaded<T>> {
  try {
    const res = await fetch(url);
    return res.ok ? { state: "ready", data: (await res.json()) as T } : { state: "failed", status: res.status };
  } catch {
    return { state: "failed", status: 0 };
  }
}

/** A reload that fails leaves the data already on screen; only a first load shows the failure. */
function afterReload<T>(shown: Loaded<T>, next: Loaded<T>): Loaded<T> {
  return next.state === "failed" && shown.state === "ready" ? shown : next;
}

/**
 * One GET, with the status kept so a page can tell "not on this install" from "broken".
 * `reload` fetches again without going back to loading, so the page doesn't flicker.
 */
export function useReloadableJson<T>(url: string): [Loaded<T>, () => void] {
  const [loaded, setLoaded] = useState<Loaded<T>>({ state: "loading" });
  useEffect(() => {
    void load<T>(url).then(setLoaded);
  }, [url]);
  const reload = useCallback(() => {
    void load<T>(url).then((next) => setLoaded((shown) => afterReload(shown, next)));
  }, [url]);
  return [loaded, reload];
}

export function useJson<T>(url: string): Loaded<T> {
  return useReloadableJson<T>(url)[0];
}
