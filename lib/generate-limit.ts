// Server-only: how many resumes and letters one signed-in session may ask for in an hour
// (GENERATE_RATE_LIMIT). Held in memory per server instance, like the agent limit: it stops a stuck
// page or script from running up a bill, and is not an exact quota.
import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { SESSION_OPTIONS } from "@/lib/auth";
import { createRateLimiter, type RateLimiter } from "@/lib/rate-limit";

const DEFAULT_PER_HOUR = 20;
const HOUR_MS = 3_600_000;
let limiter: RateLimiter | undefined;

function hourlyLimiter(): RateLimiter {
  const configured = Number(process.env.GENERATE_RATE_LIMIT);
  limiter ??= createRateLimiter({ limit: Number.isInteger(configured) && configured > 0 ? configured : DEFAULT_PER_HOUR, windowMs: HOUR_MS });
  return limiter;
}

/** The cookie itself is a credential, so only its hash is held. The demo has no cookie: everyone shares one. */
function sessionKey(req: NextRequest): string {
  return createHash("sha256").update(req.cookies.get(SESSION_OPTIONS.cookieName)?.value ?? "").digest("hex");
}

/** The answer to send instead, or null to go ahead. Call it last, so a refused request isn't counted. */
export function refuseIfTooMany(req: NextRequest): NextResponse | null {
  const { allowed, retryAfterSeconds } = hourlyLimiter().check(sessionKey(req));
  if (allowed) return null;
  const minutes = Math.ceil(retryAfterSeconds / 60);
  const error = `You've reached this hour's limit for generated documents. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
  return NextResponse.json({ error }, { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } });
}
