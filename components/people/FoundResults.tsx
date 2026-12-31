"use client";
import PeopleGroup from "@/components/people/PeopleGroup";
import PostingRow from "@/components/people/PostingRow";
import { savedCheck } from "@/components/people/saved-check";
import type { useContacts } from "@/components/people/use-contacts";
import { Button } from "@/components/ui/button";
import { ListGroup } from "@/components/ui/list-row";
import type { FoundPerson } from "@/lib/found-people";
import type { PostingPerson } from "@/lib/posting-people";

export interface FoundProps {
  company: string;
  jobId?: string;
  contacts: ReturnType<typeof useContacts>;
  onDraft?: (person: PostingPerson) => void;
}

type Props = FoundProps & {
  people: FoundPerson[];
  /** The website the search was limited to. */
  site?: string;
  /** A newer search is running, so these are about to be replaced. */
  outdated: boolean;
  onClear: () => void;
};

export default function FoundResults({ people, site, outdated, company, jobId, contacts, onDraft, onClear }: Props) {
  const { canAdd, have } = savedCheck(company, contacts.loaded);
  const add = ({ hiringManager: _, ...person }: FoundPerson, differentPerson: boolean) =>
    contacts.add({ ...person, company, origin: "search", jobId: jobId ?? null, differentPerson });
  return (
    <PeopleGroup title={outdated ? "Earlier results" : "Found just now"} note={`${site ? `Searched with ${site}. ` : ""}Possible contacts. Check the source before you write.`}
      action={!outdated && <Button variant="ghost" size="sm" onClick={onClear}>Clear these</Button>}>
      <ListGroup>
        {people.map((p) => (
          <PostingRow key={`${p.name}|${p.title}|${p.sourceUrl}`} person={p} company={company} have={have(p)} onDraft={onDraft} namedDraft
            onAdd={canAdd ? (_, differentPerson) => add(p, differentPerson) : undefined} />
        ))}
      </ListGroup>
    </PeopleGroup>
  );
}
