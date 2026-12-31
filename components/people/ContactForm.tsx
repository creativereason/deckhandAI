"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import SaveFeedback from "@/components/people/SaveFeedback";
import { useSave } from "@/components/people/use-save";
import type { SaveResult } from "@/components/people/contacts-client";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export interface FormValues {
  name: string;
  title: string;
  link: string;
  note: string;
}

export const EMPTY_FORM: FormValues = { name: "", title: "", link: "", note: "" };

interface Props {
  heading: string;
  submitLabel: string;
  initial: FormValues;
  onSave: (values: FormValues, differentPerson: boolean) => Promise<SaveResult>;
  onClose: () => void;
}

function Fields({ values, onChange }: { values: FormValues; onChange: (patch: Partial<FormValues>) => void }) {
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => nameRef.current?.focus(), []);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required>{(p) => <Input {...p} ref={nameRef} maxLength={200} value={values.name} onChange={(e) => onChange({ name: e.target.value })} />}</Field>
        <Field label="Title" optional>{(p) => <Input {...p} maxLength={200} value={values.title} onChange={(e) => onChange({ title: e.target.value })} />}</Field>
      </div>
      <Field label="Link" optional hint="Their LinkedIn profile or a page that mentions them.">
        {(p) => <Input {...p} type="url" placeholder="https://" maxLength={2000} value={values.link} onChange={(e) => onChange({ link: e.target.value })} />}
      </Field>
      <Field label="Note" optional hint="How you know them, or who referred you.">
        {(p) => <Textarea {...p} rows={2} maxLength={2000} value={values.note} onChange={(e) => onChange({ note: e.target.value })} />}
      </Field>
    </>
  );
}

/** Opens in place above the list, for a new person or an existing one. */
export default function ContactForm({ heading, submitLabel, initial, onSave, onClose }: Props) {
  const [values, setValues] = useState(initial);
  const state = useSave((differentPerson) => onSave(values, differentPerson), onClose);
  const change = (patch: Partial<FormValues>) => { setValues((held) => ({ ...held, ...patch })); state.clear(); };
  const submit = (e: FormEvent) => { e.preventDefault(); if (values.name.trim() && !state.saving) state.submit(); };

  return (
    <form onSubmit={submit} aria-label={heading} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
      <h3 className="text-base font-semibold">{heading}</h3>
      <Fields values={values} onChange={change} />
      <SaveFeedback state={state} onSamePerson={onClose} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={!values.name.trim() || !!state.namesake} loading={state.saving}>{submitLabel}</Button>
      </div>
    </form>
  );
}
