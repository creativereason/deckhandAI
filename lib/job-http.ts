import { NextResponse } from "next/server";
import { AmbiguousJobError } from "@/lib/job-match";

/** 409 with the candidates when a request named a job that several answer to; otherwise undefined. */
export function ambiguousJobResponse(err: unknown): NextResponse | undefined {
  if (!(err instanceof AmbiguousJobError)) return undefined;
  return NextResponse.json({ error: err.message, matches: err.matches }, { status: 409 });
}
