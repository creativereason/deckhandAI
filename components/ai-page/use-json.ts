"use client";
import { useEffect, useState } from "react";

export type Loaded<T> = { state: "loading" } | { state: "failed"; status: number } | { state: "ready"; data: T };

async function load<T>(url: string): Promise<Loaded<T>> {
  try {
    const res = await fetch(url);
    return res.ok ? { state: "ready", data: (await res.json()) as T } : { state: "failed", status: res.status };
  } catch {
    return { state: "failed", status: 0 };
  }
}

/** One GET, with the status kept so a page can tell "not on this install" from "broken". */
export function useJson<T>(url: string): Loaded<T> {
  const [loaded, setLoaded] = useState<Loaded<T>>({ state: "loading" });
  useEffect(() => {
    void load<T>(url).then(setLoaded);
  }, [url]);
  return loaded;
}
