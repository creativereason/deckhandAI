import { Check, MoreHorizontal, UserRound } from "lucide-react";
import PersonActions from "@/components/people/PersonActions";
import SourceLine from "@/components/people/SourceLine";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ListRow } from "@/components/ui/list-row";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { formatDay, isLinkedInProfile, localDay, type Contact } from "@/lib/contacts";

export interface ContactRowActions {
  onDraft?: (contact: Contact) => void;
  onEdit: (contact: Contact) => void;
  onMessaged: (contact: Contact, day: string | null) => void;
  onRemove: (contact: Contact) => void;
}

function More({ contact, onEdit, onMessaged, onRemove }: ContactRowActions & { contact: Contact }) {
  return (
    <Menu>
      <MenuTrigger render={<Button variant="ghost" size="icon-sm" data-contact-menu={contact.id} aria-label={`More actions for ${contact.name}`} />}>
        <MoreHorizontal aria-hidden />
      </MenuTrigger>
      <MenuContent>
        <MenuItem onClick={() => onEdit(contact)}>Edit</MenuItem>
        <MenuItem onClick={() => onMessaged(contact, contact.messagedOn ? null : localDay())}>{contact.messagedOn ? "Mark as not messaged" : "Mark as messaged"}</MenuItem>
        <MenuItem destructive onClick={() => onRemove(contact)}>Remove</MenuItem>
      </MenuContent>
    </Menu>
  );
}

/** Why they're here and where that was read, or when the person added them. */
function About({ contact }: { contact: Contact }) {
  if (contact.origin !== "you") {
    return <SourceLine parts={[contact.reason, contact.note]} url={contact.sourceUrl} label={contact.sourceLabel} />;
  }
  const added = `Added by you, ${formatDay(localDay(new Date(contact.createdAt)), localDay())}`;
  const page = isLinkedInProfile(contact.link) ? "" : contact.link;
  return <SourceLine parts={[added, contact.note]} url={page} label="Link" />;
}

export default function ContactRow({ contact, ...actions }: ContactRowActions & { contact: Contact }) {
  const draft = actions.onDraft;
  return (
    <ListRow
      stackActions
      leading={<UserRound className="size-5" aria-hidden />}
      title={contact.name}
      meta={contact.title}
      trailing={contact.messagedOn && <Badge variant="neutral"><Check aria-hidden />{`Messaged ${formatDay(contact.messagedOn, localDay())}`}</Badge>}
      actions={
        <>
          <PersonActions person={contact} company={contact.company} onDraft={draft && (() => draft(contact))} />
          <More contact={contact} {...actions} />
        </>
      }
    >
      <About contact={contact} />
    </ListRow>
  );
}
