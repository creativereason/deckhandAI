"use client";
import { useState } from "react";
import type { SaveResult } from "@/components/people/contacts-client";
import type { Contact } from "@/lib/contacts";

export interface SaveState {
  saving: boolean;
  /** Set when the server says this is already saved, or saving failed. */
  message: string;
  /** Set when only the name matches, so the person has to say. */
  namesake: Contact | null;
  submit(differentPerson?: boolean): Promise<void>;
  clear(): void;
}

/** One save, with the answers it can come back with. */
export function useSave(save: (differentPerson: boolean) => Promise<SaveResult>, onSaved: () => void): SaveState {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [namesake, setNamesake] = useState<Contact | null>(null);
  const clear = () => { setMessage(""); setNamesake(null); };

  async function submit(differentPerson = false) {
    setSaving(true);
    clear();
    const result = await save(differentPerson);
    setSaving(false);
    if (result.kind === "saved") return onSaved();
    if (result.kind === "error") return setMessage(result.message);
    if (result.match === "possible") return setNamesake(result.existing);
    setMessage(`${result.existing.name} is already in your contacts.`);
  }
  return { saving, message, namesake, submit, clear };
}
