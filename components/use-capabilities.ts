"use client";
import { useEffect, useState } from "react";
import type { AppCapabilities } from "@/lib/capabilities";
import { AI_MODEL_CHANGED_EVENT } from "@/lib/config-client";

function isCapabilities(data: unknown): data is AppCapabilities {
  const scraping = (data as { scraping?: { canScrape?: unknown } } | null)?.scraping;
  return typeof scraping?.canScrape === "boolean";
}

/** What this install can do, or null until /api/capabilities answers (and if it fails). */
export function useCapabilities(): AppCapabilities | null {
  const [capabilities, setCapabilities] = useState<AppCapabilities | null>(null);
  const [loads, setLoads] = useState(0);
  useEffect(() => {
    const reload = () => setLoads((n) => n + 1);
    window.addEventListener(AI_MODEL_CHANGED_EVENT, reload);
    return () => window.removeEventListener(AI_MODEL_CHANGED_EVENT, reload);
  }, []);
  useEffect(() => {
    let active = true;
    fetch("/api/capabilities")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: unknown) => { if (active) setCapabilities(isCapabilities(data) ? data : null); })
      .catch(() => { if (active) setCapabilities(null); });
    return () => { active = false; };
  }, [loads]);
  return capabilities;
}
