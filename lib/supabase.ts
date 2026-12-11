// Server-only: uses the service-role key, which bypasses RLS. Never import
// this from a client component or expose the key to the browser.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseCredentials } from "@/lib/supabase-env";

let cached: SupabaseClient | undefined;

export function getSupabase(): SupabaseClient {
  if (cached) return cached;
  const credentials = supabaseCredentials();
  if (!credentials) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY) are required when DATA_BACKEND=supabase",
    );
  }
  cached = createClient(credentials.url, credentials.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}
