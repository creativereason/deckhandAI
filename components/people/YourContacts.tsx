"use client";
import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import ContactForm, { EMPTY_FORM, type FormValues } from "@/components/people/ContactForm";
import ContactRow, { type ContactRowActions } from "@/components/people/ContactRow";
import PeopleGroup from "@/components/people/PeopleGroup";
import type { PeopleStart } from "@/components/people/PeopleTab";
import type { useContacts } from "@/components/people/use-contacts";
import { Button } from "@/components/ui/button";
import { ListGroup } from "@/components/ui/list-row";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import type { Contact } from "@/lib/contacts";

type Contacts = ReturnType<typeof useContacts>;
type Open = { contact: Contact | null } | null;

interface Props {
  company: string;
  jobId?: string;
  jobCount: number;
  contacts: Contacts;
  onDraft?: (contact: Contact) => void;
  start?: PeopleStart;
}

function sharedNote(jobs: number): string | undefined {
  if (jobs < 2) return undefined;
  return jobs === 2 ? "They show on both jobs you have here." : `They show on all ${jobs} jobs you have here.`;
}

/** The add or edit form, and where focus goes when it closes. */
function useContactForm(start?: PeopleStart) {
  const [open, setOpen] = useState<Open>(start?.with === "add" ? { contact: null } : null);
  const [started, setStarted] = useState(start);
  if (started !== start) {
    setStarted(start);
    if (start?.with === "add" && !open) setOpen({ contact: null });
  }
  const addRef = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (open || returnTo.current === undefined) return;
    const menu = returnTo.current && document.querySelector<HTMLElement>(`[data-contact-menu="${CSS.escape(returnTo.current)}"]`);
    (menu || addRef.current)?.focus();
    returnTo.current = undefined;
  }, [open]);
  const close = () => { returnTo.current = open?.contact?.id ?? null; setOpen(null); };
  return { open, addRef, close, add: () => setOpen({ contact: null }), edit: (contact: Contact) => setOpen({ contact }) };
}

const valuesOf = ({ name, title, link, note }: Contact): FormValues => ({ name, title, link, note });

function Form({ form, company, jobId, contacts }: { form: Omit<ReturnType<typeof useContactForm>, "addRef"> } & Pick<Props, "company" | "jobId" | "contacts">) {
  const editing = form.open!.contact;
  const save = (values: FormValues, differentPerson: boolean) =>
    editing ? contacts.edit(editing.id, values) : contacts.add({ ...values, company, jobId: jobId ?? null, differentPerson });
  return (
    <ContactForm
      key={editing?.id ?? "new"}
      heading={editing ? `Edit ${editing.name}` : `Add someone at ${company}`}
      submitLabel={editing ? "Save changes" : "Add to contacts"}
      initial={editing ? valuesOf(editing) : EMPTY_FORM}
      onSave={save}
      onClose={form.close}
    />
  );
}

function Rows({ list, actions }: { list: Contact[]; actions: ContactRowActions }) {
  if (!list.length) {
    return <div className="rounded-lg border border-border bg-card"><EmptyState compact title="No contacts yet" description="Add someone you know there, or someone you plan to write to." /></div>;
  }
  return <ListGroup>{list.map((contact) => <ContactRow key={contact.id} contact={contact} {...actions} />)}</ListGroup>;
}

async function markMessaged(contacts: Contacts, id: string, day: string | null, onError: (message: string) => void) {
  const result = await contacts.edit(id, { messagedOn: day });
  if (result.kind === "error") onError(result.message);
}

function Body({ contacts, actions }: { contacts: Contacts; actions: ContactRowActions }) {
  const { loaded } = contacts;
  if (loaded.state === "loading") return <LoadingState compact label="Loading contacts" />;
  if (loaded.state === "failed") return <ErrorState compact description="Couldn't load your contacts." onRetry={contacts.reload} />;
  if (loaded.state === "ready") return <Rows list={loaded.contacts} actions={actions} />;
  return <p role="note" className="rounded-md bg-muted p-3 text-sm">Contacts aren&apos;t set up yet. Apply the contacts database update, then reload.</p>;
}

export default function YourContacts({ company, jobId, jobCount, contacts, onDraft, start }: Props) {
  const { addRef, ...form } = useContactForm(start);
  const [error, setError] = useState("");
  const { loaded } = contacts;
  const actions: ContactRowActions = {
    onDraft, onEdit: form.edit, onRemove: contacts.remove,
    onMessaged: (contact, day) => { setError(""); markMessaged(contacts, contact.id, day, setError); },
  };
  const addButton = loaded.state === "ready" && !form.open && (
    <Button ref={addRef} variant="outline" size="sm" onClick={form.add}><Plus aria-hidden />Add someone</Button>
  );
  return (
    <PeopleGroup title={`Your contacts at ${company}`} note={sharedNote(jobCount)} action={addButton}>
      {form.open && <Form form={form} company={company} jobId={jobId} contacts={contacts} />}
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Body contacts={contacts} actions={actions} />
    </PeopleGroup>
  );
}
