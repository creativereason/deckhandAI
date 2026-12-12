// What the AI will work from, item by item, for the last step of the setup wizard.
import type { AppConfig } from "@/lib/config";
import type { Profile } from "@/lib/profile";

export type ChecklistStatus = "done" | "partial" | "missing" | "optional";
export interface ChecklistItem { label: string; status: ChecklistStatus; detail: string; usedFor: string }

type Prefs = AppConfig["preferences"];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function titlesItem(prefs: Prefs): ChecklistItem {
  const count = prefs?.titles?.length ?? 0;
  return { label: "Target titles", status: count ? "done" : "missing", detail: count ? plural(count, "title") : "None yet", usedFor: "fit scores" };
}

function payItem(prefs: Prefs): ChecklistItem {
  const fte = prefs?.salary?.min_fte ?? 0;
  const hourly = prefs?.salary?.min_contract_hourly ?? 0;
  const parts = [fte ? `$${fte.toLocaleString("en-US")}/yr` : "", hourly ? `$${hourly}/hr` : ""].filter(Boolean);
  return { label: "Pay floor", status: parts.length ? "done" : "missing", detail: parts.join(", ") || "Not set", usedFor: "fit scores" };
}

function locationItem(prefs: Prefs): ChecklistItem {
  const loc = prefs?.locations;
  const hybrid = loc?.hybrid && loc.hub_city ? `hybrid near ${loc.hub_city}` : "";
  const detail = [loc?.remote ? "remote" : "", hybrid].filter(Boolean).join(" or ");
  return { label: "Location", status: detail ? "done" : "missing", detail: detail ? capitalize(detail) : "Not set", usedFor: "fit scores" };
}

function summaryItem(profile: Profile): ChecklistItem {
  const hasTitle = Boolean(profile.title?.trim());
  const hasSummary = Boolean(profile.summaryBullets?.length);
  if (hasTitle && hasSummary) return { label: "Headline and summary", status: "done", detail: "Title and summary", usedFor: "cover letters" };
  if (!hasTitle && !hasSummary) return { label: "Headline and summary", status: "missing", detail: "None yet", usedFor: "cover letters" };
  return { label: "Headline and summary", status: "partial", detail: hasTitle ? "No summary yet" : "No title yet", usedFor: "cover letters" };
}

function strengthsItem(profile: Profile): ChecklistItem {
  const count = (profile.strengthGroups ?? []).reduce((sum, g) => sum + g.items.length, 0);
  return { label: "Strengths", status: count ? "done" : "missing", detail: count ? plural(count, "strength") : "None yet", usedFor: "cover letters and tailoring" };
}

function workItem(profile: Profile): ChecklistItem {
  const roles = profile.experience ?? [];
  const thin = roles.filter((r) => r.bullets.length === 0).length;
  const base = { label: "Work history", usedFor: "cover letters and tailoring" };
  if (!roles.length) return { ...base, status: "missing", detail: "No roles yet" };
  if (thin) return { ...base, status: "partial", detail: `${plural(roles.length, "role")}, ${thin} without bullets` };
  return { ...base, status: "done", detail: plural(roles.length, "role") };
}

function optionalItem(label: string, count: number, unit: string, usedFor: string): ChecklistItem {
  return { label, status: count ? "done" : "optional", detail: count ? plural(count, unit) : "Optional", usedFor };
}

/** The target-job and profile items the AI reads, with what is filled in and what is missing. */
export function profileChecklist(config: Pick<AppConfig, "preferences">, profile: Profile): ChecklistItem[] {
  const prefs = config.preferences;
  return [
    titlesItem(prefs), payItem(prefs), locationItem(prefs),
    summaryItem(profile), strengthsItem(profile), workItem(profile),
    optionalItem("Education", profile.education?.length ?? 0, "school", "resumes"),
    optionalItem("Writing rules", profile.writing_rules?.length ?? 0, "rule", "everything the AI writes"),
  ];
}
