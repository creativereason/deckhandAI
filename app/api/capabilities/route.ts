import { NextResponse } from "next/server";
import { appCapabilities } from "@/lib/capabilities";

export const dynamic = "force-dynamic";

// Session-only (proxy.ts). Reports what works on this install and never any key.
export async function GET() {
  return NextResponse.json(await appCapabilities());
}
