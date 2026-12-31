// One Brave search for a company's LinkedIn page, when the person asks. Nothing is saved here.
import { NextRequest, NextResponse } from "next/server";
import { refuseIfOff } from "@/lib/ai-feature-gate";
import { FindCompanyLinkBody } from "@/lib/contact-schemas";
import { companyCandidates, companyPageQuery } from "@/lib/find-linkedin-company";
import { parseBody } from "@/lib/parse-body";
import { braveSearchCall } from "@/lib/usage";
import { recordUsage } from "@/lib/usage-recorder";
import { searchWeb } from "@/lib/web-search";

export const dynamic = "force-dynamic";

const NO_KEY = "Deckhand needs a Brave Search key to look this up. Paste the link instead.";
const FAILED = "The web search didn't work. Try again, or paste the link.";

export async function POST(req: NextRequest) {
  const body = await parseBody(req, FindCompanyLinkBody);
  if ("response" in body) return body.response;
  const refusal = await refuseIfOff("find-people");
  if (refusal) return refusal;
  if (!process.env.BRAVE_SEARCH_API_KEY?.trim()) return NextResponse.json({ error: NO_KEY }, { status: 409 });
  const { company } = body.value;
  const found = await searchWeb({ query: companyPageQuery(company), onBilled: () => recordUsage("find-people", braveSearchCall()) });
  if ("error" in found) {
    console.warn(`Company page search failed: ${found.error}`);
    return NextResponse.json({ error: FAILED }, { status: 502 });
  }
  return NextResponse.json({ candidates: companyCandidates(company, found.results) });
}
