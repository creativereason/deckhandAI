// Browser calls to /api/contacts. Nothing here throws: each call says what happened.
import type { CompanyCandidate } from "@/lib/find-linkedin-company";
import type { Contact, ContactOrigin, MatchKind } from "@/lib/contacts";
import type { FindPeopleResult, FindPeopleStatus } from "@/lib/found-people";

export interface ContactDraftFields {
  company: string;
  name: string;
  title?: string;
  link?: string;
  note?: string;
  reason?: string;
  sourceUrl?: string;
  sourceLabel?: string;
  origin?: ContactOrigin;
  jobId?: string | null;
  messagedOn?: string | null;
  addedAt?: string;
  differentPerson?: boolean;
}

export type ContactEdit = Partial<Pick<Contact, "name" | "title" | "link" | "note" | "messagedOn">>;

export type SaveResult =
  | { kind: "saved"; contact: Contact }
  | { kind: "match"; match: MatchKind; existing: Contact }
  | { kind: "error"; message: string };

export type LoadResult =
  | { state: "ready"; contacts: Contact[] }
  | { state: "not-set-up" }
  | { state: "failed" };

export type DraftStatus = { available: true } | { available: false; reason: string };

interface Reply { status: number; body: { [key: string]: unknown } }

async function call(url: string, method = "GET", body?: unknown): Promise<Reply> {
  try {
    const init = method === "GET" ? { cache: "no-store" as const } : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
    const res = await fetch(url, init);
    return { status: res.status, body: (await res.json().catch(() => ({}))) as Reply["body"] };
  } catch {
    return { status: 0, body: {} };
  }
}

const errorText = (reply: Reply, fallback: string) => (typeof reply.body.error === "string" ? reply.body.error : fallback);

function loadResult(reply: Reply): LoadResult {
  if (reply.body.notSetUp) return { state: "not-set-up" };
  return Array.isArray(reply.body.contacts) ? { state: "ready", contacts: reply.body.contacts as Contact[] } : { state: "failed" };
}

export const loadContacts = async (company: string): Promise<LoadResult> => loadResult(await call(`/api/contacts?company=${encodeURIComponent(company)}`));

export const loadAllContacts = async (): Promise<LoadResult> => loadResult(await call("/api/contacts/all"));

function saveResult(reply: Reply): SaveResult {
  const { contact, match, existing } = reply.body;
  if (contact) return { kind: "saved", contact: contact as Contact };
  if (match && existing) return { kind: "match", match: match as MatchKind, existing: existing as Contact };
  return { kind: "error", message: errorText(reply, "Couldn't save. Try again.") };
}

export const addContact = async (fields: ContactDraftFields): Promise<SaveResult> => saveResult(await call("/api/contacts", "POST", fields));

export const editContact = async (id: string, changes: ContactEdit): Promise<SaveResult> =>
  saveResult(await call("/api/contacts", "PATCH", { id, ...changes }));

export async function deleteContact(id: string): Promise<string | null> {
  const reply = await call("/api/contacts", "DELETE", { id });
  return reply.body.ok || reply.status === 404 ? null : errorText(reply, "Couldn't remove. Try again.");
}

export async function draftStatus(): Promise<DraftStatus | null> {
  const reply = await call("/api/contacts/draft");
  return typeof reply.body.available === "boolean" ? (reply.body as unknown as DraftStatus) : null;
}

export type DraftRequest = { jobId: string } & ({ contactId: string } | { person: { name: string; title: string; reason: string } });

export async function requestDraft(request: DraftRequest): Promise<{ message: string } | { error: string }> {
  const reply = await call("/api/contacts/draft", "POST", request);
  return typeof reply.body.message === "string" ? { message: reply.body.message } : { error: errorText(reply, "Couldn't draft the message. Try again.") };
}

/** undefined: couldn't be read, so nothing can be saved either. */
export async function loadCompanyLink(company: string): Promise<string | null | undefined> {
  const { linkedIn } = (await call(`/api/contacts/company?company=${encodeURIComponent(company)}`)).body;
  return typeof linkedIn === "string" || linkedIn === null ? linkedIn : undefined;
}

export type LinkResult = { linkedIn: string | null } | { error: string };

function linkResult(reply: Reply): LinkResult {
  const { linkedIn } = reply.body;
  return typeof linkedIn === "string" || linkedIn === null ? { linkedIn } : { error: errorText(reply, "Couldn't save. Try again.") };
}

export const saveCompanyLink = async (company: string, link: string): Promise<LinkResult> =>
  linkResult(await call("/api/contacts/company", "PUT", { company, link }));

export const removeCompanyLink = async (company: string): Promise<LinkResult> =>
  linkResult(await call("/api/contacts/company", "DELETE", { company }));

export async function findCompanyPages(company: string): Promise<{ candidates: CompanyCandidate[] } | { error: string }> {
  const reply = await call("/api/contacts/company/find", "POST", { company });
  if (Array.isArray(reply.body.candidates)) return { candidates: reply.body.candidates as CompanyCandidate[] };
  return { error: errorText(reply, "The web search didn't work. Try again, or paste the link.") };
}

export async function findPeopleStatus(): Promise<FindPeopleStatus | null> {
  const reply = await call("/api/contacts/find");
  return typeof reply.body.available === "boolean" ? (reply.body as unknown as FindPeopleStatus) : null;
}

export async function findPeople(jobId: string, limits: { site?: string; near?: string } = {}): Promise<FindPeopleResult | { error: string }> {
  const reply = await call("/api/contacts/find", "POST", { jobId, ...limits });
  if (Array.isArray(reply.body.people)) return reply.body as unknown as FindPeopleResult;
  return { error: errorText(reply, "The search didn't work. Try again.") };
}
