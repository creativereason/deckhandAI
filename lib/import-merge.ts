// Reads several answers together and compares them with what is already saved. Pure and
// client-safe. Jobs and roles are matched only by lib/listing-match.ts.
import type { Answer, ImportedJob } from "@/lib/import-answer";
import type { AppConfig } from "@/lib/config";
import { bestMatch, listingKeys, matchListings, type MatchableListing } from "@/lib/listing-match";
import type { ExperienceEntry, Profile } from "@/lib/profile";

export interface Existing {
  config?: AppConfig;
  profile?: Profile;
}

export type FieldKey = "minSalary" | "minHourly" | "location" | "work";
export type ListKey = "titles" | "targetCompanies" | "avoidCompanies" | "dealBreakers" | "strengths" | "writingStyle";

export interface FieldOption {
  value: unknown;
  text: string;
  from: string[];
}

export interface FieldRow {
  key: FieldKey;
  label: string;
  /** What is saved now, in words. */
  current?: string;
  options: FieldOption[];
  /** The person has to choose: answers disagree with each other or with what is saved. */
  conflict: boolean;
}

export interface ListRow {
  key: ListKey;
  label: string;
  /** Only the items that aren't saved yet. */
  items: string[];
  from: string[];
}

export type Part<T> = T & { source: string };

export interface Group<T> {
  id: string;
  parts: Part<T>[];
  /** An earlier group that may be the same one. The person decides. */
  possibleOf?: string;
}

export interface Merged {
  fields: FieldRow[];
  lists: ListRow[];
  roles: Group<ExperienceEntry>[];
  jobs: Group<ImportedJob>[];
  /** Labels of the things that are already saved exactly as the answers say. */
  matching: string[];
  /** Roles the profile already has. */
  knownRoles: number;
  skipped: string[];
}

export const lower = (text: string) => text.trim().toLowerCase();
export const companyKey = (name: string) => listingKeys({ company: name, role: "" }).company || lower(name);
export const unique = <T>(items: T[]) => [...new Set(items)];

export function uniqueBy(items: string[], key: (item: string) => string): string[] {
  const seen = new Set<string>();
  return items.filter((item) => !seen.has(key(item)) && !!seen.add(key(item)));
}

const dollars = (n: number) => `$${n.toLocaleString("en-US")}`;
export const workText = ({ remote, hybrid }: { remote?: boolean; hybrid?: boolean }) =>
  remote && hybrid ? "Remote or hybrid" : remote ? "Remote" : hybrid ? "Hybrid" : "On site";
const cityText = ({ city, state }: { city?: string; state?: string }) => [city, state].filter(Boolean).join(", ");

interface FieldSpec {
  key: FieldKey;
  label: string;
  read: (answer: Answer) => unknown;
  text: (value: never) => string;
  current: (config: AppConfig) => string | undefined;
}

const FIELDS: FieldSpec[] = [
  {
    key: "minSalary", label: "Minimum salary", read: (a) => a.minSalary, text: dollars,
    current: (c) => (c.preferences?.salary?.min_fte ? dollars(c.preferences.salary.min_fte) : undefined),
  },
  {
    key: "minHourly", label: "Minimum hourly rate", read: (a) => a.minHourly, text: (n: number) => `${dollars(n)}/hr`,
    current: (c) => (c.preferences?.salary?.min_contract_hourly ? `${dollars(c.preferences.salary.min_contract_hourly)}/hr` : undefined),
  },
  {
    key: "location", label: "Location", read: (a) => a.location, text: cityText,
    current: (c) => cityText({ city: c.preferences?.locations?.hub_city, state: c.preferences?.locations?.hub_state }) || undefined,
  },
  {
    key: "work", label: "Remote preference", read: (a) => a.work, text: workText,
    current: (c) => {
      const loc = c.preferences?.locations;
      return loc?.remote === undefined && loc?.hybrid === undefined ? undefined : workText(loc);
    },
  },
];

function fieldRow(spec: FieldSpec, answers: Answer[], config: AppConfig): FieldRow | "matching" | undefined {
  const options: FieldOption[] = [];
  for (const answer of answers) {
    const value = spec.read(answer);
    if (value === undefined) continue;
    const text = spec.text(value as never);
    const same = options.find((o) => lower(o.text) === lower(text));
    if (same) same.from = unique([...same.from, answer.source]);
    else options.push({ value, text, from: [answer.source] });
  }
  if (!options.length) return undefined;
  const current = spec.current(config);
  const differing = options.filter((o) => !current || lower(o.text) !== lower(current));
  if (!differing.length) return "matching";
  return { key: spec.key, label: spec.label, current, options: differing, conflict: !!current || differing.length > 1 };
}

interface ListSpec {
  key: ListKey;
  label: string;
  saved: (existing: Existing) => string[];
  same?: (item: string) => string;
}

const LISTS: ListSpec[] = [
  { key: "titles", label: "Target titles", saved: (e) => e.config?.preferences?.titles ?? [] },
  { key: "targetCompanies", label: "Target companies", saved: (e) => (e.config?.search_companies ?? []).map((c) => c.company ?? ""), same: companyKey },
  { key: "avoidCompanies", label: "Companies to avoid", saved: (e) => e.config?.preferences?.avoid_companies ?? [], same: companyKey },
  { key: "dealBreakers", label: "Deal-breakers", saved: (e) => e.config?.preferences?.deal_breakers ?? [] },
  { key: "strengths", label: "Strengths", saved: (e) => [...(e.profile?.strengths ?? []), ...(e.profile?.strengthGroups ?? []).flatMap((g) => g.items)] },
  { key: "writingStyle", label: "Writing style", saved: (e) => e.profile?.writing_rules ?? [] },
];

function listRow(spec: ListSpec, answers: Answer[], existing: Existing): ListRow | "matching" | undefined {
  const same = spec.same ?? lower;
  const giving = answers.filter((a) => a[spec.key].length);
  if (!giving.length) return undefined;
  const saved = new Set(spec.saved(existing).map(same));
  // Companies are compared by tidied name, so "Acme" and "Acme Inc." are saved once, as first written.
  const items = uniqueBy(giving.flatMap((a) => a[spec.key]), same).filter((item) => !saved.has(same(item)));
  return items.length ? { key: spec.key, label: spec.label, items, from: unique(giving.map((a) => a.source)) } : "matching";
}

/** "Same" entries join a group; a "possible" one starts its own and points at the group it may belong to. */
function cluster<T extends MatchableListing>(parts: Part<T>[], prefix: string): Group<T>[] {
  const groups: Group<T>[] = [];
  for (const part of parts) {
    const same = groups.find((g) => g.parts.some((p) => matchListings(p, part) === "same"));
    if (same) same.parts.push(part);
    else {
      const possible = groups.find((g) => g.parts.some((p) => matchListings(p, part) === "possible"));
      groups.push({ id: `${prefix}${groups.length}`, parts: [part], ...(possible && { possibleOf: possible.id }) });
    }
  }
  return groups;
}

function newRoles(answers: Answer[], profile: Profile) {
  const have = (profile.experience ?? []).map((e) => ({ keys: listingKeys(e) }));
  const all = answers.flatMap((a) => a.roles.map((role) => ({ ...role, source: a.source })));
  const groups = cluster(all, "r");
  const fresh = groups.filter((g) => !g.parts.some((p) => bestMatch(p, have)?.match === "same"));
  const roles = fresh.map((g) => {
    const flagged = g.possibleOf || g.parts.some((p) => bestMatch(p, have));
    return flagged ? { ...g, possibleOf: g.possibleOf ?? "profile" } : g;
  });
  return { roles, knownRoles: groups.length - fresh.length };
}

export function mergeAnswers(answers: Answer[], existing: Existing): Merged {
  const merged: Merged = {
    fields: [], lists: [], matching: [],
    ...newRoles(answers, existing.profile ?? {}),
    jobs: cluster(answers.flatMap((a) => a.jobs.map((job) => ({ ...job, source: a.source }))), "j"),
    skipped: answers.flatMap((a) => a.skipped.map((problem) => `${a.source}: ${problem}`)),
  };
  for (const spec of LISTS) {
    const row = listRow(spec, answers, existing);
    if (row === "matching") merged.matching.push(spec.label);
    else if (row) merged.lists.push(row);
  }
  for (const spec of FIELDS) {
    const row = fieldRow(spec, answers, existing.config ?? {});
    if (row === "matching") merged.matching.push(spec.label);
    else if (row) merged.fields.push(row);
  }
  return merged;
}
