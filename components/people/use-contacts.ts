"use client";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { addContact, deleteContact, editContact, loadContacts, type ContactDraftFields, type ContactEdit, type LoadResult, type SaveResult } from "@/components/people/contacts-client";
import type { Contact } from "@/lib/contacts";

type Loaded = LoadResult | { state: "loading" };
type Change = (change: (contacts: Contact[]) => Contact[]) => void;

const oldestFirst = (a: Contact, b: Contact) => a.createdAt.localeCompare(b.createdAt);

/** Everything a removed contact held, so Undo puts the same details back. */
function restoreFields({ id: _id, companyKey: _key, createdAt, ...fields }: Contact): ContactDraftFields {
  return { ...fields, addedAt: createdAt, differentPerson: true };
}

function useList(company: string) {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let active = true;
    loadContacts(company).then((result) => { if (active) setLoaded(result); });
    return () => { active = false; };
  }, [company, tries]);
  const change: Change = useCallback((next) => setLoaded((held) => (held.state === "ready" ? { state: "ready", contacts: next(held.contacts) } : held)), []);
  return { loaded, change, reload: () => setTries((n) => n + 1) };
}

async function removeContact(contact: Contact, change: Change) {
  const failed = await deleteContact(contact.id);
  if (failed) return void toast.error(failed);
  change((all) => all.filter((c) => c.id !== contact.id));
  toast(`Removed ${contact.name}`, { action: { label: "Undo", onClick: () => restoreContact(contact, change) } });
}

async function restoreContact(contact: Contact, change: Change) {
  const result = await addContact(restoreFields(contact));
  if (result.kind !== "saved") return void toast.error(`Couldn't put ${contact.name} back.`);
  change((all) => [...all, result.contact].sort(oldestFirst));
}

export function useContacts(company: string) {
  const { loaded, change, reload } = useList(company);
  const add = async (fields: ContactDraftFields): Promise<SaveResult> => {
    const result = await addContact(fields);
    if (result.kind === "saved") change((all) => [...all, result.contact].sort(oldestFirst));
    return result;
  };
  const edit = async (id: string, changes: ContactEdit): Promise<SaveResult> => {
    const result = await editContact(id, changes);
    if (result.kind === "saved") change((all) => all.map((c) => (c.id === id ? result.contact : c)));
    return result;
  };
  return { loaded, reload, add, edit, remove: (contact: Contact) => removeContact(contact, change) };
}
