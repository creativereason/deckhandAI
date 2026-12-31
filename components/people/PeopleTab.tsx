"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import DraftModal from "@/components/people/DraftModal";
import FindPeople from "@/components/people/FindPeople";
import LinkedInSearches from "@/components/people/LinkedInSearches";
import PeopleGroup from "@/components/people/PeopleGroup";
import PostingRow from "@/components/people/PostingRow";
import YourContacts from "@/components/people/YourContacts";
import { savedCheck } from "@/components/people/saved-check";
import { useContacts } from "@/components/people/use-contacts";
import type { DraftStatus } from "@/components/people/contacts-client";
import { useDraft, useDraftStatus, type DraftState } from "@/components/people/use-draft";
import { ListGroup } from "@/components/ui/list-row";
import { localDay, type Contact } from "@/lib/contacts";
import { companyPostingPeople, type PostingJob, type PostingPerson } from "@/lib/posting-people";

/** Something to begin as soon as the panel opens, for the button that opened it. A new object asks again. */
export type PeopleStart = { with: "add" | "find" };

interface Props {
  company: string;
  /** The job being viewed. */
  job: PostingJob;
  /** Every job at this company on the board, this one included. */
  jobs: PostingJob[];
  onCount?: (count: number | null) => void;
  /** The saved contacts, each time they change. */
  onContacts?: (contacts: Contact[]) => void;
  start?: PeopleStart;
}

interface NamedProps {
  people: PostingPerson[];
  company: string;
  jobId?: string;
  contacts: ReturnType<typeof useContacts>;
  onDraft?: (person: PostingPerson) => void;
}

function NamedInPosting({ people, company, jobId, contacts, onDraft }: NamedProps) {
  const { canAdd, have } = savedCheck(company, contacts.loaded);
  const add = (p: PostingPerson, differentPerson: boolean) => contacts.add({
    company, name: p.name, title: p.title, reason: p.reason, sourceUrl: p.sourceUrl, sourceLabel: p.sourceLabel,
    origin: "posting", jobId: p.jobId ?? jobId ?? null, differentPerson,
  });
  if (!people.length) return null;
  return (
    <PeopleGroup title="Named in the posting" note="Possible contacts. Check the source before you write.">
      <ListGroup>
        {people.map((p) => <PostingRow key={p.name} person={p} company={company} have={have(p)} onDraft={onDraft} onAdd={canAdd ? add : undefined} />)}
      </ListGroup>
    </PeopleGroup>
  );
}

/** Draft buttons only exist when a draft could be written for a job we can name. */
function draftActions(draft: DraftState, jobId: string | undefined, available: boolean) {
  if (!available || !jobId) return {};
  return {
    contact: (c: Contact) => draft.open({ name: c.name, contactId: c.id, request: { jobId, contactId: c.id } }),
    person: ({ name, title, reason }: PostingPerson) => draft.open({ name, request: { jobId, person: { name, title, reason } } }),
  };
}

const Footer = () => (
  <p className="text-xs text-muted-foreground">Deckhand never guesses emails or signs in to LinkedIn. You send every message yourself.</p>
);

/** Why there are no Draft buttons, when drafting is off or AI isn't set up. */
function DraftingOff({ status }: { status: DraftStatus | null }) {
  if (status?.available !== false) return null;
  return <p role="note" className="rounded-md bg-muted p-3 text-sm text-muted-foreground">{status.reason}</p>;
}

async function markMessaged(contacts: ReturnType<typeof useContacts>, id: string) {
  const result = await contacts.edit(id, { messagedOn: localDay() });
  if (result.kind === "error") toast.error(result.message);
}

export default function PeopleTab({ company, job, jobs, onCount, onContacts, start }: Props) {
  const contacts = useContacts(company);
  const [near, setNear] = useState("");
  const draft = useDraft();
  const status = useDraftStatus();
  const { people, reportsTo } = companyPostingPeople(jobs);
  const drafting = draftActions(draft, job.id, status?.available === true);
  const saved = contacts.loaded.state === "ready" ? contacts.loaded.contacts : null;
  const count = saved?.length ?? null;
  useEffect(() => onCount?.(count), [count, onCount]);
  useEffect(() => { if (saved) onContacts?.(saved); }, [saved, onContacts]);
  return (
    <div className="flex flex-col gap-6">
      <DraftingOff status={status} />
      <YourContacts company={company} jobId={job.id} jobCount={jobs.length} contacts={contacts} onDraft={drafting.contact} start={start} />
      <NamedInPosting people={people} company={company} jobId={job.id} contacts={contacts} onDraft={drafting.person} />
      <FindPeople key={job.id} company={company} jobId={job.id} contacts={contacts} onDraft={drafting.person} searchNow={start?.with === "find"} notes={job.notes ?? ""} onNear={setNear} />
      <LinkedInSearches role={job.role} reportsTo={reportsTo} company={company} near={near} />
      <Footer />
      <DraftModal draft={draft} onMessaged={(id) => markMessaged(contacts, id)} />
    </div>
  );
}
