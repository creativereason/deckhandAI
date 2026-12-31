// Which LinkedIn company to limit people searches to. For the signed-in person only (proxy.ts).
import { NextRequest, NextResponse } from "next/server";
import { companyLinkStore } from "@/lib/company-links-store";
import { contactFailure } from "@/lib/contact-http";
import { CompanyLinkBody, CompanyName, DeleteCompanyLinkBody } from "@/lib/contact-schemas";
import { contactCompanyKey } from "@/lib/contacts";
import { parseLinkedInCompany } from "@/lib/linkedin-company";
import { parseBody, parseValue } from "@/lib/parse-body";

export const dynamic = "force-dynamic";

const UNREADABLE = "That isn't a LinkedIn company page, or a people search filtered to one company.";

export async function GET(req: NextRequest) {
  const company = parseValue(req.nextUrl.searchParams.get("company") ?? "", CompanyName);
  if ("response" in company) return company.response;
  try {
    return NextResponse.json({ linkedIn: await companyLinkStore().get(contactCompanyKey(company.value)) });
  } catch (err) {
    return contactFailure(err);
  }
}

export async function PUT(req: NextRequest) {
  const body = await parseBody(req, CompanyLinkBody);
  if ("response" in body) return body.response;
  const linkedIn = parseLinkedInCompany(body.value.link);
  if (!linkedIn) return NextResponse.json({ error: UNREADABLE }, { status: 400 });
  try {
    await companyLinkStore().set(contactCompanyKey(body.value.company), linkedIn);
    return NextResponse.json({ linkedIn });
  } catch (err) {
    return contactFailure(err);
  }
}

export async function DELETE(req: NextRequest) {
  const body = await parseBody(req, DeleteCompanyLinkBody);
  if ("response" in body) return body.response;
  try {
    await companyLinkStore().remove(contactCompanyKey(body.value.company));
    return NextResponse.json({ linkedIn: null });
  } catch (err) {
    return contactFailure(err);
  }
}
