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
  /** Where the search looked first. */
  near?: string;
  /** A newer search is running, so these are about to be replaced. */
  outdated: boolean;
  onClear: () => void;
};

interface Group { title: string; note: string; people: FoundPerson[] }

const CHECK = "Possible contacts. Check the source before you write.";

/** People nearby, then everyone else. One group when no place was asked for, or nobody gives it. */
function groupsOf({ people, site, near, outdated }: Pick<Props, "people" | "site" | "near" | "outdated">): Group[] {
  const [local, others] = [people.filter((p) => p.near), people.filter((p) => !p.near)];
  const searched = site ? `Searched with ${site}. ` : "";
  if (!near || !local.length) {
    const nobody = near ? `No one here gives ${near} as their location. ` : "";
    return [{ title: outdated ? "Earlier results" : "Found just now", note: `${searched}${nobody}${CHECK}`, people }];
  }
  const nearby = { title: outdated ? `Earlier results near ${near}` : `Found near ${near}`, note: `${searched}${CHECK}`, people: local };
  const rest = { title: "Elsewhere, or location not given", note: "Recruiters at large companies often cover several areas.", people: others };
  return others.length ? [nearby, rest] : [nearby];
}

export default function FoundResults({ company, jobId, contacts, onDraft, onClear, ...found }: Props) {
  const { canAdd, have } = savedCheck(company, contacts.loaded);
  const add = ({ hiringManager: _, location: _location, near: _near, ...person }: FoundPerson, differentPerson: boolean) =>
    contacts.add({ ...person, company, origin: "search", jobId: jobId ?? null, differentPerson });
  const placeOf = (p: FoundPerson) => p.location || (found.near ? "Location not given" : "");
  return (
    <div className="flex flex-col gap-6">
      {groupsOf(found).map(({ title, note, people }, index) => (
        <PeopleGroup key={index} title={title} note={note}
          action={index === 0 && !found.outdated && <Button variant="ghost" size="sm" onClick={onClear}>Clear these</Button>}>
          <ListGroup>
            {people.map((p) => (
              <PostingRow key={`${p.name}|${p.title}|${p.sourceUrl}`} person={{ ...p, location: placeOf(p) }} company={company} have={have(p)} onDraft={onDraft} namedDraft
                onAdd={canAdd ? (_, differentPerson) => add(p, differentPerson) : undefined} />
            ))}
          </ListGroup>
        </PeopleGroup>
      ))}
    </div>
  );
}
