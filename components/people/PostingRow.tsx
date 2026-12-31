"use client";
import { Check, Plus, UserRound } from "lucide-react";
import PersonActions from "@/components/people/PersonActions";
import SaveFeedback from "@/components/people/SaveFeedback";
import SourceLine from "@/components/people/SourceLine";
import { useSave } from "@/components/people/use-save";
import type { SaveResult } from "@/components/people/contacts-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ListRow } from "@/components/ui/list-row";
import type { PostingPerson } from "@/lib/posting-people";

/** Someone from a web search can also come with their own profile and location. */
type ListedPerson = PostingPerson & { link?: string; /** Where they are, or that it isn't given. */ location?: string };

interface Props {
  person: ListedPerson;
  company: string;
  have: boolean;
  onDraft?: (person: PostingPerson) => void;
  /** Says who the Draft button is for. */
  namedDraft?: boolean;
  /** Left out when contacts can't be saved. */
  onAdd?: (person: ListedPerson, differentPerson: boolean) => Promise<SaveResult>;
}

const Have = () => (
  <span className="flex items-center gap-1 text-sm text-muted-foreground"><Check className="size-4" aria-hidden />Already in your contacts</span>
);

type State = ReturnType<typeof useSave>;
type ActionProps = Omit<Props, "onAdd"> & { state: State; canAdd: boolean };

function Actions({ person, company, have, onDraft, namedDraft, state, canAdd }: ActionProps) {
  if (have) return <Have />;
  return (
    <>
      <PersonActions person={{ name: person.name, link: person.link ?? "" }} company={company} onDraft={onDraft && (() => onDraft(person))}
        draftLabel={namedDraft ? `Draft a message to ${person.name}` : undefined} />
      {canAdd && (
        <Button size="sm" variant="outline" aria-label={`Add ${person.name} to your contacts`} loading={state.saving} disabled={!!state.namesake} onClick={() => state.submit()}>
          <Plus aria-hidden />Add
        </Button>
      )}
    </>
  );
}

export default function PostingRow({ onAdd, ...props }: Props) {
  const { person, have } = props;
  const state = useSave((differentPerson) => onAdd!(person, differentPerson), () => {});
  return (
    <ListRow
      stackActions
      leading={<UserRound className="size-5" aria-hidden />}
      title={person.name}
      meta={person.title}
      trailing={person.hiringManager && <Badge variant="info">Possible hiring manager</Badge>}
      actions={<Actions {...props} state={state} canAdd={!!onAdd} />}
    >
      <SourceLine parts={[person.location ?? "", person.reason]} url={person.sourceUrl} label={person.sourceLabel} />
      {!have && <SaveFeedback state={state} onSamePerson={state.clear} />}
    </ListRow>
  );
}
