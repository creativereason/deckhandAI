"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

interface Props {
  company: string;
  searching: boolean;
  /** Why the last search didn't work. */
  problem?: string;
  onSearch: (site: string) => void;
  onClose: () => void;
  /** What the website is used for, what shows while it runs, and what the button says. */
  hint?: string;
  busyText?: string;
  submitLabel?: string;
}

/** Stays open while it searches, so what is happening, or went wrong, shows where the person clicked. */
export default function WebsiteForm({
  company, searching, problem, onSearch, onClose,
  hint = "Reads this site for names, and uses it to find the right LinkedIn profiles. It runs a new search.",
  busyText, submitLabel = "Search again",
}: Props) {
  const [site, setSite] = useState("");
  // A problem from before this form was used belongs to another search.
  const [asked, setAsked] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => inputRef.current?.focus(), []);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!site.trim() || searching) return;
    setAsked(true);
    onSearch(site.trim());
  };
  return (
    <form onSubmit={submit} aria-label={`Website for ${company}`} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
      <Field label="Company website" hint={hint}
        error={asked && !searching ? problem : undefined}>
        {(p) => <Input {...p} ref={inputRef} inputMode="url" maxLength={500} readOnly={searching} value={site} onChange={(e) => setSite(e.target.value)} />}
      </Field>
      {searching && <p role="status" className="text-sm font-medium">{busyText ?? `Searching ${site.trim()} for people at ${company}. This can take a minute.`}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {!searching && <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>}
        <Button type="submit" loading={searching} focusableWhenDisabled disabled={!site.trim()}>{searching ? "Searching" : submitLabel}</Button>
      </div>
    </form>
  );
}
