"use client";
import { useCallback, useEffect, useState } from "react";
import { loadAllContacts, type LoadResult } from "@/components/people/contacts-client";
import type { Contact } from "@/lib/contacts";

/** Everyone the person has added. `replace` keeps one company up to date as its open panel changes it. */
export function useAllContacts() {
  const [loaded, setLoaded] = useState<LoadResult | { state: "loading" }>({ state: "loading" });
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let active = true;
    loadAllContacts().then((result) => { if (active) setLoaded(result); });
    return () => { active = false; };
  }, [tries]);
  const replace = useCallback((companyKey: string, contacts: Contact[]) => setLoaded((held) => (
    held.state === "ready" ? { state: "ready", contacts: [...held.contacts.filter((c) => c.companyKey !== companyKey), ...contacts] } : held
  )), []);
  const reload = () => { setLoaded({ state: "loading" }); setTries((n) => n + 1); };
  return { loaded, replace, reload };
}
