// Server-only: where contacts are kept. Supabase has the contacts table; a GitHub data repo keeps
// data/contacts.json. Unlike jobs, removing a contact really deletes it: it is personal data about
// other people, and the person may remove it.
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeLink, normalizePersonName, type Contact, type NewContact } from "@/lib/contacts";
import { dataBackend } from "@/lib/data-backend";
import { readDataFile, writeDataFile } from "@/lib/data-store";
import { queuedFile, type FileIo } from "@/lib/queued-file";
import { getSupabase } from "@/lib/supabase";

export type ContactChanges = Partial<Pick<Contact, "name" | "title" | "link" | "note" | "messagedOn">>;

export interface ContactStore {
  /** One company's contacts, oldest first. */
  list(companyKey: string): Promise<Contact[]>;
  /** Everyone, at every company, oldest first. */
  listAll(): Promise<Contact[]>;
  get(id: string): Promise<Contact | undefined>;
  add(contact: NewContact): Promise<Contact>;
  update(contact: Contact, changes: ContactChanges): Promise<Contact | undefined>;
  remove(id: string): Promise<boolean>;
}

export class ContactsNotSetUpError extends Error {
  constructor() { super("Contacts aren't set up yet. Apply the contacts database update, then reload."); }
}

export class DuplicateContactError extends Error {
  constructor() { super("That person is already in your contacts."); }
}

/** What makes two rows an exact repeat. The database has a unique index on the same four. */
function keysOf(contact: NewContact) {
  return {
    company_key: contact.companyKey,
    name_key: normalizePersonName(contact.name),
    title_key: normalizePersonName(contact.title),
    link_key: normalizeLink(contact.link),
  };
}

const identity = (contact: NewContact) => JSON.stringify(Object.values(keysOf(contact)));
const oldestFirst = (a: Contact, b: Contact) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

function refuseRepeat(all: Contact[], next: Contact): void {
  if (all.some((other) => other.id !== next.id && identity(other) === identity(next))) throw new DuplicateContactError();
}

const write = (io: FileIo, all: Contact[]) => io.write(JSON.stringify(all, null, 2));

async function addToFile(io: FileIo, all: Contact[], contact: NewContact): Promise<Contact> {
  const added = { ...contact, id: randomUUID(), createdAt: contact.createdAt ?? new Date().toISOString() };
  refuseRepeat(all, added);
  await write(io, [...all, added]);
  return added;
}

async function updateInFile(io: FileIo, all: Contact[], id: string, changes: ContactChanges): Promise<Contact | undefined> {
  const current = all.find((c) => c.id === id);
  if (!current) return undefined;
  const next = { ...current, ...changes };
  refuseRepeat(all, next);
  await write(io, all.map((c) => (c.id === id ? next : c)));
  return next;
}

async function removeFromFile(io: FileIo, all: Contact[], id: string): Promise<boolean> {
  const rest = all.filter((c) => c.id !== id);
  if (rest.length === all.length) return false;
  await write(io, rest);
  return true;
}

export function fileContactStore(io: FileIo): ContactStore {
  const inTurn = queuedFile<Contact[]>(io, []);
  return {
    list: (companyKey) => inTurn((all) => all.filter((c) => c.companyKey === companyKey).sort(oldestFirst)),
    listAll: () => inTurn((all) => [...all].sort(oldestFirst)),
    get: (id) => inTurn((all) => all.find((c) => c.id === id)),
    add: (contact) => inTurn((all) => addToFile(io, all, contact)),
    update: ({ id }, changes) => inTurn((all) => updateInFile(io, all, id, changes)),
    remove: (id) => inTurn((all) => removeFromFile(io, all, id)),
  };
}

export function memoryContactStore(): ContactStore {
  let content = "[]";
  return fileContactStore({ read: async () => content, write: async (next) => void (content = next) });
}

const TABLE = "contacts";
// PostgREST returns at most this many rows in one answer.
const PAGE = 1000;
export const MISSING_TABLE = new Set(["PGRST205", "42P01"]);
const UNIQUE_VIOLATION = "23505";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNS = "id, created_at, company_key, company, name, title, link, note, reason, source_url, source_label, origin, job_id, messaged_on";

interface Row {
  id: string;
  created_at: string;
  company_key: string;
  company: string;
  name: string;
  title: string;
  link: string;
  note: string;
  reason: string;
  source_url: string;
  source_label: string;
  origin: Contact["origin"];
  job_id: string | null;
  messaged_on: string | null;
}

export function checkContactsError(error: { code?: string; message: string } | null): void {
  if (!error) return;
  if (MISSING_TABLE.has(error.code ?? "")) throw new ContactsNotSetUpError();
  if (error.code === UNIQUE_VIOLATION) throw new DuplicateContactError();
  throw new Error(`Couldn't use contacts: ${error.message}`);
}

function toContact(row: Row): Contact {
  return {
    id: row.id, createdAt: row.created_at, companyKey: row.company_key, company: row.company,
    name: row.name, title: row.title, link: row.link, note: row.note, reason: row.reason,
    sourceUrl: row.source_url, sourceLabel: row.source_label, origin: row.origin,
    jobId: row.job_id, messagedOn: row.messaged_on,
  };
}

function toRow(contact: NewContact) {
  return {
    ...keysOf(contact),
    company: contact.company, name: contact.name, title: contact.title, link: contact.link, note: contact.note,
    reason: contact.reason, source_url: contact.sourceUrl, source_label: contact.sourceLabel, origin: contact.origin,
    job_id: contact.jobId && UUID.test(contact.jobId) ? contact.jobId : null,
    messaged_on: contact.messagedOn,
    ...(contact.createdAt ? { created_at: contact.createdAt } : {}),
  };
}

/** One company's rows, or everyone's when no company is given. */
async function listRows(client: SupabaseClient, companyKey: string | null, from = 0): Promise<Row[]> {
  const query = client.from(TABLE).select(COLUMNS);
  const { data, error } = await (companyKey === null ? query : query.eq("company_key", companyKey))
    .order("created_at").order("id").range(from, from + PAGE - 1);
  checkContactsError(error);
  const rows = (data ?? []) as Row[];
  return rows.length < PAGE ? rows : [...rows, ...(await listRows(client, companyKey, from + PAGE))];
}

async function getRow(client: SupabaseClient, id: string): Promise<Contact | undefined> {
  if (!UUID.test(id)) return undefined;
  const { data, error } = await client.from(TABLE).select(COLUMNS).eq("id", id).maybeSingle();
  checkContactsError(error);
  return data ? toContact(data as unknown as Row) : undefined;
}

async function insertRow(client: SupabaseClient, contact: NewContact): Promise<Contact> {
  const { data, error } = await client.from(TABLE).insert(toRow(contact)).select(COLUMNS).single();
  checkContactsError(error);
  return toContact(data as unknown as Row);
}

async function updateRow(client: SupabaseClient, contact: Contact, changes: ContactChanges): Promise<Contact | undefined> {
  // When they were added and through which job never change.
  const { created_at: _added, job_id: _job, ...row } = toRow({ ...contact, ...changes });
  const { data, error } = await client.from(TABLE).update(row).eq("id", contact.id).select(COLUMNS).maybeSingle();
  checkContactsError(error);
  return data ? toContact(data as unknown as Row) : undefined;
}

async function deleteRow(client: SupabaseClient, id: string): Promise<boolean> {
  if (!UUID.test(id)) return false;
  const { data, error } = await client.from(TABLE).delete().eq("id", id).select("id");
  checkContactsError(error);
  return (data ?? []).length > 0;
}

export function supabaseContactStore(client: SupabaseClient): ContactStore {
  return {
    list: async (companyKey) => (await listRows(client, companyKey)).map(toContact),
    listAll: async () => (await listRows(client, null)).map(toContact),
    get: (id) => getRow(client, id),
    add: (contact) => insertRow(client, contact),
    update: (contact, changes) => updateRow(client, contact, changes),
    remove: (id) => deleteRow(client, id),
  };
}

const PATH = "data/contacts.json";

const githubStore = fileContactStore({
  read: () => readDataFile(PATH),
  write: (content) => writeDataFile(PATH, content, "Update contacts"),
});

export function contactStore(): ContactStore {
  return dataBackend() === "supabase" ? supabaseContactStore(getSupabase()) : githubStore;
}
