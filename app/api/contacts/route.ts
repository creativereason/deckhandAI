// People at a company the person may write to. For the signed-in person only (proxy.ts):
// there is no agent, MCP or chat route to contacts.
import { NextRequest, NextResponse } from "next/server";
import { contactCompanyKey } from "@/lib/contacts";
import { CONTACT_NOT_FOUND, contactFailure, outcomeResponse } from "@/lib/contact-http";
import { addContact, editContact } from "@/lib/contact-ops";
import { CompanyName, DeleteContactBody, PatchContactBody, PostContactBody } from "@/lib/contact-schemas";
import { contactStore } from "@/lib/contacts-store";
import { parseBody, parseValue } from "@/lib/parse-body";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const company = parseValue(req.nextUrl.searchParams.get("company") ?? "", CompanyName);
  if ("response" in company) return company.response;
  try {
    return NextResponse.json({ contacts: await contactStore().list(contactCompanyKey(company.value)) });
  } catch (err) {
    return contactFailure(err);
  }
}

export async function POST(req: NextRequest) {
  const body = await parseBody(req, PostContactBody);
  if ("response" in body) return body.response;
  try {
    return outcomeResponse(await addContact(contactStore(), body.value), 201);
  } catch (err) {
    return contactFailure(err);
  }
}

export async function PATCH(req: NextRequest) {
  const body = await parseBody(req, PatchContactBody);
  if ("response" in body) return body.response;
  try {
    return outcomeResponse(await editContact(contactStore(), body.value));
  } catch (err) {
    return contactFailure(err);
  }
}

export async function DELETE(req: NextRequest) {
  const body = await parseBody(req, DeleteContactBody);
  if ("response" in body) return body.response;
  try {
    if (await contactStore().remove(body.value.id)) return NextResponse.json({ ok: true });
    return NextResponse.json({ error: CONTACT_NOT_FOUND }, { status: 404 });
  } catch (err) {
    return contactFailure(err);
  }
}
