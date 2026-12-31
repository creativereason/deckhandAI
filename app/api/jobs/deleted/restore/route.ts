import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dataBackend } from "@/lib/data-backend";
import { restoreDeletedJobs } from "@/lib/deleted-jobs";
import { createDeletedJobStore } from "@/lib/deleted-jobs-store";
import { readJobs } from "@/lib/jobs-repository";
import { parseBody } from "@/lib/parse-body";
import { getSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const RestoreBody = z.strictObject({ ids: z.array(z.uuid()).min(1).max(500) });

export async function POST(req: NextRequest) {
  const body = await parseBody(req, RestoreBody);
  if ("response" in body) return body.response;
  if (dataBackend() !== "supabase") {
    return NextResponse.json({ error: "Restoring deleted jobs needs Supabase storage." }, { status: 409 });
  }
  try {
    const store = createDeletedJobStore(getSupabase());
    return NextResponse.json(await restoreDeletedJobs(store, await readJobs(), body.value.ids));
  } catch (error) {
    console.error("Restore failed", error);
    return NextResponse.json({ error: "Couldn't restore. Try again." }, { status: 500 });
  }
}
