// How contact results and failures answer over HTTP.
import { NextResponse } from "next/server";
import type { Outcome } from "@/lib/contact-ops";
import { ContactsNotSetUpError, DuplicateContactError } from "@/lib/contacts-store";

export const CONTACT_NOT_FOUND = "That contact isn't there any more.";

export function outcomeResponse(outcome: Outcome, savedStatus = 200): NextResponse {
  if (outcome.kind === "missing") return NextResponse.json({ error: CONTACT_NOT_FOUND }, { status: 404 });
  if (outcome.kind === "saved") return NextResponse.json({ contact: outcome.contact }, { status: savedStatus });
  const { match, existing } = outcome;
  return NextResponse.json({ error: `${existing.name} is already in your contacts.`, match, existing }, { status: 409 });
}

export function contactFailure(err: unknown): NextResponse {
  if (err instanceof ContactsNotSetUpError) return NextResponse.json({ error: err.message, notSetUp: true }, { status: 503 });
  if (err instanceof DuplicateContactError) return NextResponse.json({ error: err.message }, { status: 409 });
  console.warn(`Contacts request failed: ${err instanceof Error ? err.message : String(err)}`);
  return NextResponse.json({ error: "Couldn't reach your contacts. Try again." }, { status: 500 });
}
