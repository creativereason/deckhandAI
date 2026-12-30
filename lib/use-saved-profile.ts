"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Profile } from "@/lib/profile";
import { hasProfileContent, normalizeProfile } from "@/lib/profile-edit";

const textOf = (profile: Profile) => JSON.stringify(profile);

async function loadProfile(): Promise<Profile> {
  const res = await fetch("/api/profile", { cache: "no-store" });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return normalizeProfile((await res.json()) as Profile);
}

/**
 * The profile being edited, kept in step with the saved one. It is read again when the person
 * comes back to the tab, so an old tab can't show, or save over, what changed elsewhere.
 * Unsaved edits are never replaced.
 */
export function useSavedProfile(onLoadError: () => void) {
  const [profile, setProfile] = useState<Profile>({});
  const [loading, setLoading] = useState(true);
  /** What is stored, as far as this page knows. Anything else on screen is an unsaved edit. */
  const stored = useRef(textOf({}));
  const reportError = useRef(onLoadError);

  /** Call after saving `saved`, so the page knows it has no unsaved edits. */
  const markSaved = useCallback((saved: Profile) => { stored.current = textOf(saved); }, []);

  const refresh = useCallback(async () => {
    const before = stored.current;
    const next = await loadProfile();
    // Something was saved while this was loading, so what came back may be older.
    if (stored.current !== before) return;
    // The route answers {} when it can't read the profile. That is no reason to clear the page.
    if (!hasProfileContent(next) && before !== textOf({})) return;
    stored.current = textOf(next);
    setProfile((current) => (textOf(current) === before ? next : current));
  }, []);

  useEffect(() => {
    refresh().catch(() => reportError.current()).finally(() => setLoading(false));
    // A failed background read leaves the page as it is; the next return tries again.
    const onReturn = () => { if (document.visibilityState === "visible") refresh().catch(() => {}); };
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [refresh]);

  const isEdited = useCallback((current: Profile) => textOf(current) !== stored.current, []);
  return { profile, setProfile, loading, refresh, markSaved, isEdited };
}
