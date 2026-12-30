// Reads several answers together and compares them with what is already saved. Pure and
// client-safe. Jobs are matched only by lib/listing-match.ts, past roles by lib/role-match.ts.
import type { Answer, ImportedJob } from "@/lib/import-answer";
import type { AppConfig } from "@/lib/config";
import { splitNew, type Covered, type Kind } from "@/lib/already-covered";
import { matchListings, type ListingMatch } from "@/lib/listing-match";
import type { ExperienceEntry, Profile } from "@/lib/profile";
import { matchRoles, savedRole } from "@/lib/role-match";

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
  /** Left out because something saved, or an earlier item, already says it. */
  covered: Covered[];
  /** Something is saved already, so each new item is the person's choice. */
  pickEach: boolean;
}

export type Part<T> = T & { source: string };

export interface Group<T> {
  id: string;
  parts: Part<T>[];
  /** An earlier group that may be the same one. The person decides. */
  possibleOf?: string;
  /** The saved role it may be, when `possibleOf` is "profile". */
  known?: { company: string; role: string };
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
  kind: Kind;
}

const LISTS: ListSpec[] = [
  { key: "titles", label: "Target titles", saved: (e) => e.config?.preferences?.titles ?? [], kind: "title" },
  { key: "targetCompanies", label: "Watch companies", saved: (e) => (e.config?.search_companies ?? []).map((c) => c.company ?? ""), kind: "company" },
  { key: "avoidCompanies", label: "Companies to avoid", saved: (e) => e.config?.preferences?.avoid_companies ?? [], kind: "company" },
  { key: "dealBreakers", label: "Deal-breakers", saved: (e) => e.config?.preferences?.deal_breakers ?? [], kind: "wording" },
  { key: "strengths", label: "Strengths", saved: (e) => [...(e.profile?.strengths ?? []), ...(e.profile?.strengthGroups ?? []).flatMap((g) => g.items)], kind: "wording" },
  { key: "writingStyle", label: "Writing style", saved: (e) => e.profile?.writing_rules ?? [], kind: "wording" },
];

function listRow(spec: ListSpec, answers: Answer[], existing: Existing): ListRow | "matching" | undefined {
  const giving = answers.filter((a) => a[spec.key].length);
  if (!giving.length) return undefined;
  const saved = spec.saved(existing);
  const { added: items, covered } = splitNew(spec.kind, uniqueBy(giving.flatMap((a) => a[spec.key]), lower), saved);
  const reworded = covered.filter(({ item, by }) => lower(item) !== lower(by));
  if (!items.length && !reworded.length) return "matching";
  return { key: spec.key, label: spec.label, items, from: unique(giving.map((a) => a.source)), covered: reworded, pickEach: saved.length > 0 };
}

/** "Same" entries join a group; a "possible" one starts its own and points at the group it may belong to. */
function cluster<T>(parts: Part<T>[], prefix: string, match: (a: T, b: T) => ListingMatch): Group<T>[] {
  const groups: Group<T>[] = [];
  for (const part of parts) {
    const same = groups.find((g) => g.parts.some((p) => match(p, part) === "same"));
    if (same) same.parts.push(part);
    else {
      const possible = groups.find((g) => g.parts.some((p) => match(p, part) === "possible"));
      groups.push({ id: `${prefix}${groups.length}`, parts: [part], ...(possible && { possibleOf: possible.id }) });
    }
  }
  return groups;
}

function newRoles(answers: Answer[], profile: Profile) {
  const have = profile.experience ?? [];
  const groups = cluster<ExperienceEntry>(answers.flatMap((a) => a.roles.map((role) => ({ ...role, source: a.source }))), "r", matchRoles);
  const compared = groups.map((group) => {
    const found = group.parts.map((part) => savedRole(part, have)).filter((f) => !!f);
    return { group, found: found.find((f) => f.match === "same") ?? found[0] };
  });
  const fresh = compared.filter(({ found }) => found?.match !== "same");
  const roles = fresh.map(({ group, found }): Group<ExperienceEntry> =>
    found ? { ...group, possibleOf: "profile", known: { company: found.entry.company, role: found.entry.role } } : group);
  return { roles, knownRoles: groups.length - fresh.length };
}

export function mergeAnswers(answers: Answer[], existing: Existing): Merged {
  const merged: Merged = {
    fields: [], lists: [], matching: [],
    ...newRoles(answers, existing.profile ?? {}),
    jobs: cluster(answers.flatMap((a) => a.jobs.map((job) => ({ ...job, source: a.source }))), "j", matchListings),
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
