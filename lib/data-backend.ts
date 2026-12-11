import { usesLocalDemoFixtures } from "@/lib/demo-fixtures";
import { supabaseCredentials } from "@/lib/supabase-env";

export type DataBackend = "github" | "supabase";

// A GitHub data repo in the environment means the deploy predates Supabase or is
// partway through moving to it, so detection stays on GitHub until DATA_BACKEND says otherwise.
function detectedBackend(): DataBackend {
  if (process.env.GITHUB_DATA_REPO) return "github";
  return supabaseCredentials() ? "supabase" : "github";
}

function configuredBackend(): DataBackend {
  const configured = process.env.DATA_BACKEND;
  if (!configured) return detectedBackend();
  if (configured !== "github" && configured !== "supabase") {
    throw new Error(`DATA_BACKEND must be "github" or "supabase", got "${configured}"`);
  }
  return configured;
}

/**
 * Selects where jobs and documents live. An explicit DATA_BACKEND always wins.
 * Unset means Supabase when its URL and server key are present and no GitHub
 * data repo is configured (a one-click Vercel deploy with the Supabase
 * integration), otherwise the GitHub data repo.
 */
export function dataBackend(): DataBackend {
  const backend = configuredBackend();
  // Screenshot runs write through an in-memory fixture store and must never touch a database.
  if (usesLocalDemoFixtures()) return "github";
  return backend;
}
