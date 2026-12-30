"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { WatchCompanyList, useSearchSettings } from "@/components/settings/SearchCompanies";
import { Notice } from "@/components/settings/SettingsSection";
import { CONFIG_LOAD_ERROR } from "@/lib/config-client";
import { fetchWatchList, runWatchCheck, WATCH_CHECKED_EVENT } from "@/lib/watch-client";
import type { WatchList } from "@/lib/watch-companies";

/** What the last checks found, kept current by checks started here or when the Inbox opened. */
function useWatchList() {
  const [list, setList] = useState<WatchList | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    let active = true;
    const load = () => fetchWatchList().then((next) => { if (active) setList(next); }).catch((err: Error) => toast.error(err.message));
    const checked = (event: Event) => setList((event as CustomEvent<WatchList>).detail);
    window.addEventListener(WATCH_CHECKED_EVENT, checked);
    void load();
    return () => { active = false; window.removeEventListener(WATCH_CHECKED_EVENT, checked); };
  }, []);
  async function check(force: boolean) {
    setChecking(true);
    try {
      const { added } = await runWatchCheck(force);
      if (force) toast.success(added ? `Added ${added} ${added === 1 ? "job" : "jobs"} to your Inbox` : "No new jobs");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
    setChecking(false);
  }
  return { list, checking, check };
}

/** Companies to watch. `onSaved` lets the page refresh the searches it shows. */
export default function WatchCompanies({ onSaved }: { onSaved?: () => void }) {
  const { loading, failed, companies, saving, save } = useSearchSettings();
  const { list, checking, check } = useWatchList();
  if (loading) return null;
  if (failed) return <Notice tone="warning">{CONFIG_LOAD_ERROR} Reload the page to see the companies you watch.</Notice>;
  const saveAndTell: typeof save = async (next, done) => {
    const ok = await save(next, done);
    if (ok) {
      onSaved?.();
      // A new board link is due at once; the rest were checked already.
      void check(false);
    }
    return ok;
  };
  return <WatchCompanyList companies={companies} saving={saving} save={saveAndTell} list={list} checking={checking} onCheck={() => void check(true)} />;
}
