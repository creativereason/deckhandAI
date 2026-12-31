// The rules for adding and editing contacts, checked on the server whatever the page showed.
import type { z } from "zod";
import { contactCompanyKey, findMatch, type Contact, type MatchKind, type NewContact } from "@/lib/contacts";
import { DuplicateContactError, type ContactStore } from "@/lib/contacts-store";
import type { PatchContactBody, PostContactBody } from "@/lib/contact-schemas";

export type AddRequest = z.output<typeof PostContactBody>;
export type EditRequest = z.output<typeof PatchContactBody>;

export type Outcome =
  | { kind: "saved"; contact: Contact }
  | { kind: "match"; match: MatchKind; existing: Contact }
  | { kind: "missing" };

function toNewContact({ differentPerson: _asked, addedAt, ...fields }: AddRequest): NewContact {
  return { ...fields, companyKey: contactCompanyKey(fields.company), ...(addedAt ? { createdAt: addedAt } : {}) };
}

/** The index stopped a repeat that was saved after the list was read, such as by a double click. */
async function caughtRepeat(store: ContactStore, candidate: NewContact, err: unknown): Promise<Outcome> {
  if (!(err instanceof DuplicateContactError)) throw err;
  const found = findMatch(candidate, await store.list(candidate.companyKey));
  if (!found) throw err;
  return { kind: "match", match: "same", existing: found.contact };
}

export async function addContact(store: ContactStore, request: AddRequest): Promise<Outcome> {
  const candidate = toNewContact(request);
  const found = findMatch(candidate, await store.list(candidate.companyKey));
  if (found && (found.kind === "same" || !request.differentPerson)) {
    return { kind: "match", match: found.kind, existing: found.contact };
  }
  try {
    return { kind: "saved", contact: await store.add(candidate) };
  } catch (err) {
    return caughtRepeat(store, candidate, err);
  }
}

const IDENTITY = ["name", "title", "link"] as const;

export async function editContact(store: ContactStore, { id, ...changes }: EditRequest): Promise<Outcome> {
  const current = await store.get(id);
  if (!current) return { kind: "missing" };
  const next = { ...current, ...changes };
  const others = (await store.list(current.companyKey)).filter((contact) => contact.id !== id);
  const found = IDENTITY.some((field) => next[field] !== current[field]) ? findMatch(next, others) : null;
  if (found?.kind === "same") return { kind: "match", match: "same", existing: found.contact };
  try {
    const contact = await store.update(current, changes);
    return contact ? { kind: "saved", contact } : { kind: "missing" };
  } catch (err) {
    return caughtRepeat(store, next, err);
  }
}
