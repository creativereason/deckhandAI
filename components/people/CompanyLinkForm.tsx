"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import CompanyMatches from "@/components/people/CompanyMatches";
import type { Finder } from "@/components/people/use-company-finder";
import type { CompanyLinkState } from "@/components/people/use-company-link";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

interface Props {
  company: string;
  link: CompanyLinkState;
  finder: Finder;
  onSearch: () => void;
  onClose: () => void;
}

/** Runs one change at a time and closes the form only when it worked. */
function useChange(onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(change: () => Promise<string | null>) {
    setBusy(true);
    const failed = await change();
    setBusy(false);
    if (failed) setError(failed);
    else onClose();
  }
  return { busy, error, run, clear: () => setError("") };
}

/** Shows one match and nothing else until the person asks for more. */
function useChoices(finder: Finder) {
  const [showAll, setShowAll] = useState(false);
  const [pasting, setPasting] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // The button that opened each part goes away, so focus moves to what it opened.
  useEffect(() => headingRef.current?.focus(), [showAll]);
  useEffect(() => { if (pasting) inputRef.current?.focus(); }, [pasting]);
  const matches = finder.state === "found" ? finder.candidates.length : 0;
  const waiting = finder.state === "searching" || matches > 0;
  return { headingRef, inputRef, matches, showAll, others: showAll ? 0 : Math.max(matches - 1, 0), canPaste: pasting || !waiting, more: () => setShowAll(true), paste: () => setPasting(true) };
}

function heading(company: string, matches: number, showAll: boolean): string {
  if (!matches) return `${company} on LinkedIn`;
  return showAll ? `Which one is ${company}?` : `Is this ${company}?`;
}

export default function CompanyLinkForm({ company, link, finder, onSearch, onClose }: Props) {
  const [value, setValue] = useState("");
  const { busy, error, run, clear } = useChange(onClose);
  const { headingRef, inputRef, matches, showAll, others, canPaste, more, paste } = useChoices(finder);
  const canSearch = finder.state === "idle" || finder.state === "failed";
  const submit = (e: FormEvent) => { e.preventDefault(); if (value.trim() && !busy) run(() => link.save(value)); };

  return (
    <form onSubmit={submit} aria-label={`LinkedIn company for ${company}`} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-col gap-1">
        <h3 ref={headingRef} tabIndex={-1} className="text-base font-semibold break-words outline-none">{heading(company, matches, showAll)}</h3>
        {matches > 0 && <p role="status" className="text-sm text-muted-foreground">Confirm it once, and recruiter and leader searches show only people who work there.</p>}
      </div>
      <CompanyMatches company={company} finder={finder} busy={busy} showAll={showAll} onPick={(page) => run(() => link.save(page))} />
      {!canPaste && error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      {canPaste && (
        <Field label="Paste the link" error={error} hint={`${company}'s LinkedIn page, or a people search you filtered to them.`}>
          {(p) => <Input {...p} ref={inputRef} placeholder="https://www.linkedin.com/company/" maxLength={2000} value={value} onChange={(e) => { setValue(e.target.value); clear(); }} />}
        </Field>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {others > 0 && <Button type="button" variant="outline" size="sm" onClick={more}>{`Show ${others} other ${others === 1 ? "match" : "matches"}`}</Button>}
          {!canPaste && <Button type="button" variant="outline" size="sm" onClick={paste}>Paste a link instead</Button>}
          {canSearch && <Button type="button" variant="outline" size="sm" onClick={onSearch}>Search the web</Button>}
          {link.linkedIn && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => run(link.remove)}>Stop limiting</Button>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{link.linkedIn ? "Cancel" : "Not now"}</Button>
          {canPaste && <Button type="submit" size="sm" disabled={!value.trim()} loading={busy}>Save link</Button>}
        </div>
      </div>
    </form>
  );
}
