"use client";
import { useState } from "react";
import { Field } from "@/components/ui/field";
import { FilterChip } from "@/components/ui/filter-chip";
import { Input } from "@/components/ui/input";
import { placeInPosting } from "@/lib/near-place";

const TIP = "Use a city or metro area people put on LinkedIn: a suburb often finds nobody.";

/** Starts at the job's own location, else the one in Settings, until the person changes it. */
export function useLookNear(notes: string, home: string) {
  const [typed, setTyped] = useState<string | null>(null);
  const posting = placeInPosting(notes);
  const start = posting || home;
  const from = posting ? "From this job's location. " : "From your settings. ";
  const text = typed ?? start;
  return { text, place: text.trim(), hint: typed === null && start ? `${from}${TIP}` : TIP, change: setTyped, reset: () => setTyped(null) };
}

/** Where to look for people first. Empty means anywhere. */
export default function LookNear({ near, disabled }: { near: ReturnType<typeof useLookNear>; disabled: boolean }) {
  const anywhere = near.place === "";
  return (
    <Field label="Look near" hint={near.hint} className="border-t border-border pt-4">
      {(field) => (
        <div className="flex flex-wrap items-center gap-4">
          <Input {...field} className="max-w-xs" maxLength={100} placeholder="Anywhere" autoComplete="off" disabled={disabled} value={near.text} onChange={(e) => near.change(e.target.value)} />
          <FilterChip pressed={anywhere} onPressedChange={(on) => (on ? near.change("") : near.reset())}>Anywhere</FilterChip>
        </div>
      )}
    </Field>
  );
}
