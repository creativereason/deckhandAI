import { createHmac } from "node:crypto";
import { supabaseServerKey } from "@/lib/supabase-env";

type Env = Record<string, string | undefined>;

/**
 * The secret that signs the session cookie. COOKIE_SECRET wins when it is set.
 * A one-click deploy doesn't ask for one: it derives a stable secret from the
 * Supabase server key that the Vercel integration already sets, so the deploy
 * form needs only the app password. The HMAC keeps the cookie secret from ever
 * being the database key itself. Rotating that key signs everyone out.
 * Returns "" when neither is set, so iron-session reports the missing secret.
 */
export function sessionSecret(env: Env = process.env): string {
  if (env.COOKIE_SECRET) return env.COOKIE_SECRET;
  const serverKey = supabaseServerKey(env);
  if (!serverKey) return "";
  return createHmac("sha256", serverKey).update("deckhand-session-cookie").digest("hex");
}
