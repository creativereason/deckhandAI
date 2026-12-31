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

export default function CompanyLinkForm({ company, link, finder, onSearch, onClose }: Props) {
  const [value, setValue] = useState("");
  const { busy, error, run, clear } = useChange(onClose);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);
  const canSearch = finder.state === "idle" || finder.state === "failed";
  const submit = (e: FormEvent) => { e.preventDefault(); if (value.trim() && !busy) run(() => link.save(value)); };

  return (
    <form onSubmit={submit} aria-label={`LinkedIn company for ${company}`} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
      <h3 ref={headingRef} tabIndex={-1} className="text-base font-semibold outline-none">{`${company} on LinkedIn`}</h3>
      <CompanyMatches company={company} finder={finder} busy={busy} onPick={(page) => run(() => link.save(page))} />
      <Field label="Or paste the link" error={error} hint={`${company}'s LinkedIn page, or a people search you filtered to them.`}>
        {(p) => <Input {...p} placeholder="https://www.linkedin.com/company/" maxLength={2000} value={value} onChange={(e) => { setValue(e.target.value); clear(); }} />}
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        {link.linkedIn && <Button type="button" variant="ghost" disabled={busy} onClick={() => run(link.remove)}>Remove</Button>}
        {canSearch && <Button type="button" variant="ghost" onClick={onSearch}>Search the web</Button>}
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={!value.trim()} loading={busy}>Save</Button>
      </div>
    </form>
  );
}
