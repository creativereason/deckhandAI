// Jobs from another AI tool. Session-only (proxy.ts), writes to pending only, calls no AI.
import { NextRequest, NextResponse } from "next/server";
import { previewImport, saveImport } from "@/lib/import-jobs";
import { ImportJobsBody } from "@/lib/import-schemas";
import { parseBody } from "@/lib/parse-body";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await parseBody(req, ImportJobsBody);
  if ("response" in body) return body.response;
  try {
    const { jobs, preview } = body.value;
    return NextResponse.json({ results: await (preview ? previewImport(jobs) : saveImport(jobs)) });
  } catch (err) {
    console.error("Import: could not read the board", err);
    return NextResponse.json({ error: "Couldn't read your jobs, so nothing was saved. Try again." }, { status: 500 });
  }
}
