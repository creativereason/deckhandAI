// Reads the Supabase connection settings without importing the client, so the
// data-backend choice can look at them cheaply on every request.

export interface SupabaseCredentials {
  url: string;
  key: string;
}

type Env = Record<string, string | undefined>;

// The Vercel Marketplace integration syncs the server key as SUPABASE_SECRET_KEY.
// A manual setup uses SUPABASE_SERVICE_ROLE_KEY. The manual name wins when both exist.
export function supabaseServerKey(env: Env = process.env): string | undefined {
  return env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || undefined;
}

export function supabaseCredentials(env: Env = process.env): SupabaseCredentials | null {
  const url = env.SUPABASE_URL;
  const key = supabaseServerKey(env);
  return url && key ? { url, key } : null;
}
