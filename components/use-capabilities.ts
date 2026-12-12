"use client";
import { useEffect, useState } from "react";
import type { AppCapabilities } from "@/lib/capabilities";

function isCapabilities(data: unknown): data is AppCapabilities {
  const scraping = (data as { scraping?: { canScrape?: unknown } } | null)?.scraping;
  return typeof scraping?.canScrape === "boolean";
}

/** What this install can do, or null until /api/capabilities answers (and if it fails). */
export function useCapabilities(): AppCapabilities | null {
  const [capabilities, setCapabilities] = useState<AppCapabilities | null>(null);
  useEffect(() => {
    let active = true;
    fetch("/api/capabilities")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: unknown) => { if (active) setCapabilities(isCapabilities(data) ? data : null); })
      .catch(() => { if (active) setCapabilities(null); });
    return () => { active = false; };
  }, []);
  return capabilities;
}
