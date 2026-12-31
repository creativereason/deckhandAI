// Everyone the person has added, at every company, for the People view on the Board.
// For the signed-in person only (proxy.ts), like the rest of /api/contacts.
import { NextResponse } from "next/server";
import { contactFailure } from "@/lib/contact-http";
import { contactStore } from "@/lib/contacts-store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ contacts: await contactStore().listAll() });
  } catch (err) {
    return contactFailure(err);
  }
}
