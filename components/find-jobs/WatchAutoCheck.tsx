"use client";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { runWatchCheck } from "@/lib/watch-client";

/**
 * Checks the watched job boards when the Inbox opens. The server skips any checked in the last
 * day. Quiet unless it added something; the Watch companies list shows what went wrong.
 */
export default function WatchAutoCheck({ onAdded }: { onAdded: () => void }) {
  const added = useRef(onAdded);
  useEffect(() => { added.current = onAdded; });
  useEffect(() => {
    runWatchCheck(false)
      .then((result) => {
        if (!result.added) return;
        toast.success(`${result.added} new ${result.added === 1 ? "job" : "jobs"} from companies you watch`);
        added.current();
      })
      .catch(() => {});
  }, []);
  return null;
}
