// The browser side of the import: what is saved now, the duplicate preview and the save.
// Nothing is written by anything here except saveChoices.
import type { AppConfig } from "@/lib/config";
import { applyToConfig, applyToProfile, changesConfig, changesProfile, type ImportChanges } from "@/lib/import-apply";
import type { ImportedJob } from "@/lib/import-answer";
import type { ImportResult } from "@/lib/import-jobs";
import type { Existing } from "@/lib/import-merge";
import type { BoardMatch } from "@/lib/import-review";
import { MAX_IMPORT_JOBS, type ImportJob } from "@/lib/import-schemas";
import type { Profile } from "@/lib/profile";
import { hasProfileContent } from "@/lib/profile-edit";

const UNREACHABLE = "Couldn't reach Deckhand. Check your connection and try again.";

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(UNREACHABLE);
  return (await res.json()) as T;
}

async function send(url: string, method: "PUT" | "POST", body: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const reply = (await res.json().catch(() => ({}))) as { error?: unknown; results?: ImportResult[] };
  if (!res.ok) throw new Error(typeof reply.error === "string" ? reply.error : `Request failed (${res.status})`);
  return reply;
}

async function postJobs(jobs: ImportJob[], preview: boolean): Promise<ImportResult[]> {
  const results: ImportResult[] = [];
  for (let at = 0; at < jobs.length; at += MAX_IMPORT_JOBS) {
    const reply = await send("/api/jobs/import", "POST", { jobs: jobs.slice(at, at + MAX_IMPORT_JOBS), ...(preview && { preview }) });
    results.push(...(reply.results ?? []));
  }
  return results;
}

/** Whether anything was stored when the comparison was made. */
export interface Had {
  hadConfig: boolean;
  hadProfile: boolean;
}

// The config route adds fields about the AI key, so only these show that something was stored.
const hasSettings = (config: AppConfig) => !!(config.candidate || config.preferences);

/** What is saved now, with anything the current screen holds (not yet saved) laid over it. */
export async function loadExisting(current: Existing = {}): Promise<{ existing: Existing; had: Had }> {
  const [config, profile] = await Promise.all([getJson<AppConfig>("/api/config"), getJson<Profile>("/api/profile")]);
  return {
    existing: { config: current.config ?? config, profile: current.profile ?? profile },
    had: { hadConfig: hasSettings(config), hadProfile: hasProfileContent(profile) },
  };
}

export async function previewJobs(jobs: ImportedJob[]): Promise<(BoardMatch | undefined)[]> {
  const listings = jobs.map(({ company, role, url }) => ({ company, role, url: url ?? "", salary: "", notes: "" }));
  return (await postJobs(listings, true)).map((result) => result.match);
}

// A failed read looks like nothing stored. Writing then would replace what is really there.
function readable<T>(stored: T, lost: boolean): T {
  if (lost) throw new Error("Couldn't read what you have saved, so it wasn't changed.");
  return stored;
}

async function saveAnswers(changes: ImportChanges, { hadConfig, hadProfile }: Had) {
  if (changesConfig(changes)) {
    const config = await getJson<AppConfig>("/api/config");
    await send("/api/config", "PUT", applyToConfig(readable(config, hadConfig && !hasSettings(config)), changes));
  }
  if (changesProfile(changes)) {
    const profile = await getJson<Profile>("/api/profile");
    await send("/api/profile", "PUT", applyToProfile(readable(profile, hadProfile && !hasProfileContent(profile)), changes));
  }
}

export interface SaveOutcome {
  answers: "saved" | "failed" | "none";
  jobs: ImportResult[];
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Saves the answers, then the jobs. A failure in one is reported and doesn't stop the other. */
export async function saveChoices(choices: { changes: ImportChanges; jobs: ImportJob[]; had: Had }): Promise<SaveOutcome> {
  const { changes, jobs, had } = choices;
  let answers: SaveOutcome["answers"] = changesConfig(changes) || changesProfile(changes) ? "saved" : "none";
  try {
    await saveAnswers(changes, had);
  } catch (err) {
    console.error("Import: could not save the answers", message(err));
    answers = "failed";
  }
  if (!jobs.length) return { answers, jobs: [] };
  try {
    return { answers, jobs: await postJobs(jobs, false) };
  } catch (err) {
    console.error("Import: could not save the jobs", message(err));
    return { answers, jobs: jobs.map(({ company, role }) => ({ company, role, outcome: "failed" as const })) };
  }
}
