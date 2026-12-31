import { NextResponse } from "next/server";
import { dataBackend } from "@/lib/data-backend";
import { listDeletedJobs } from "@/lib/deleted-jobs";
import { createDeletedJobStore } from "@/lib/deleted-jobs-store";
import { readJobs } from "@/lib/jobs-repository";
import { getSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  if (dataBackend() !== "supabase") return NextResponse.json({ available: false });
  const jobs = await listDeletedJobs(createDeletedJobStore(getSupabase()), await readJobs());
  return NextResponse.json({ available: true, jobs });
}
