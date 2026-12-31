"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { placeInPosting } from "@/lib/near-place";

const TIP = "Use a city or metro area people put on LinkedIn: a suburb often finds nobody.";

function hintFor({ anywhere, text, from }: { anywhere: boolean; text: string; from: string }): string {
  if (anywhere) return "People are listed together, wherever they are.";
  return text.trim() ? `${from}${TIP}` : `${TIP} Leave it empty to search anywhere.`;
}

/** Starts at the job's own location, else the one in Settings, until the person changes it. */
export function useLookNear(notes: string, home: string) {
  const [typed, setTyped] = useState<string | null>(null);
  const [anywhere, setAnywhere] = useState(false);
  const posting = placeInPosting(notes);
  const text = typed ?? (posting || home);
  const from = typed !== null ? "" : posting ? "From this job's location. " : "From your settings. ";
  return { text, anywhere, setAnywhere, place: anywhere ? "" : text.trim(), hint: hintFor({ anywhere, text, from }), change: setTyped };
}

type Props = { near: ReturnType<typeof useLookNear>; searching: boolean; onSearch: () => void; /** The search button. */ children: ReactNode };

/** Where to look for people first, with the button that starts the search beside it. */
export default function LookNear({ near, searching, onSearch, children }: Props) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!searching) onSearch();
  };
  return (
    <form onSubmit={submit} aria-label="Find people" className="flex flex-col gap-4 border-t border-border pt-4">
      <Field label="Look near" hint={near.hint}>
        {(field) => (
          <div className="flex flex-wrap items-center gap-3">
            <Input {...field} className="max-w-xs" maxLength={100} placeholder={near.anywhere ? "Anywhere" : "City, state"} autoComplete="off" disabled={searching || near.anywhere} value={near.anywhere ? "" : near.text} onChange={(e) => near.change(e.target.value)} />
            {children}
          </div>
        )}
      </Field>
      <label className="flex items-center gap-2 self-start text-sm">
        <Switch label="Search anywhere" disabled={searching} checked={near.anywhere} onCheckedChange={near.setAnywhere} />
        {/* The switch already carries this name; read from both, it would be said twice. */}
        <span aria-hidden>Search anywhere</span>
      </label>
    </form>
  );
}
