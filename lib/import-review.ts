// Turns the merged answers plus the person's choices into exactly what will be saved. Pure.
import type { ImportedJob } from "@/lib/import-answer";
import type { ImportChanges } from "@/lib/import-apply";
import type { ImportJob } from "@/lib/import-schemas";
import { lower, unique, uniqueBy, type FieldKey, type Group, type ListRow, type Merged, type Part } from "@/lib/import-merge";
import type { JobSection } from "@/lib/jobs";
import type { MatchReason } from "@/lib/listing-match";
import type { ExperienceEntry } from "@/lib/profile";

/** A job already tracked that an imported one looks like. */
export interface BoardMatch {
  match: "same" | "possible";
  reason?: MatchReason;
  section: JobSection;
  archived: boolean;
  company: string;
  role: string;
}

export interface Picks {
  /** Ticked or unticked rows, by field key, list key or group id. */
  ticks: Record<string, boolean>;
  /** The chosen option of a conflicting field: its index, or "keep". */
  fields: Partial<Record<FieldKey, string>>;
  /** The chosen value of a job or role field answers disagree on, keyed "j0.status". */
  jobFields: Record<string, string>;
  /** Groups the person says are really several jobs. */
  split: string[];
  /** Possible matches the person says are one job. */
  combined: string[];
  /** Roles that look saved, which the person says are different ones. */
  separate: string[];
}

export const EMPTY_PICKS: Picks = { ticks: {}, fields: {}, jobFields: {}, split: [], combined: [], separate: [] };

export interface Disagreement {
  key: string;
  label: string;
  values: { value: string; from: string[] }[];
}

export interface Entry<T> {
  id: string;
  parts: Part<T>[];
  possibleOf?: string;
  known?: Group<T>["known"];
  /** Came from splitting one group. */
  wasSplit?: boolean;
  disagreements: Disagreement[];
  chosen: Partial<Record<keyof T, string>>;
  ticked: boolean;
  match?: BoardMatch;
}

/** Applies the person's splits and combines. */
function regroup<T>(groups: Group<T>[], { split, combined }: Picks): (Group<T> & { wasSplit?: boolean })[] {
  const byId = new Map<string, Group<T> & { wasSplit?: boolean }>();
  for (const group of groups) {
    const host = combined.includes(group.id) ? byId.get(group.possibleOf ?? "") : undefined;
    if (host) byId.set(host.id, { ...host, parts: [...host.parts, ...group.parts] });
    else if (split.includes(group.id)) {
      group.parts.forEach((part, i) => byId.set(`${group.id}.${i}`, { id: `${group.id}.${i}`, parts: [part], wasSplit: true }));
    } else byId.set(group.id, group);
  }
  return [...byId.values()];
}

const LABELS: Record<string, string> = { company: "Company", role: "Role", url: "Link", salary: "Salary", status: "Status", date: "Date", start: "Start", end: "End" };
const JOB_KEYS = ["company", "role", "url", "salary", "status", "date"] as const;
const ROLE_KEYS = ["company", "role", "start", "end"] as const;
// A job needs a name, so the first answer's spelling is pre-selected and shown. Nothing else is.
const NAMES = ["company", "role"];

function resolve<T>(group: Group<T>, keys: readonly (keyof T & string)[], picks: Picks) {
  const disagreements: Disagreement[] = [];
  const chosen: Partial<Record<keyof T, string>> = {};
  for (const key of keys) {
    const given = group.parts.filter((p) => p[key]);
    const values = uniqueBy(given.map((p) => String(p[key])), lower)
      .map((value) => ({ value, from: unique(given.filter((p) => lower(String(p[key])) === lower(value)).map((p) => p.source)) }));
    if (values.length > 1) disagreements.push({ key, label: LABELS[key], values });
    const picked = picks.jobFields[`${group.id}.${key}`];
    const value = values.length === 1 || NAMES.includes(key) ? picked ?? values[0]?.value : picked;
    if (value) chosen[key] = value;
  }
  return { disagreements, chosen };
}

/** On the board now, so a tick can't add it again. One that was removed can come back. */
export const isTracked = (match?: BoardMatch) => match?.match === "same" && !match.archived;

function toEntry<T>(group: Group<T> & { wasSplit?: boolean }, keys: readonly (keyof T & string)[], picks: Picks, match?: BoardMatch): Entry<T> {
  const known = picks.separate.includes(group.id) ? undefined : group.known;
  const possibleOf = group.known ? known && group.possibleOf : group.possibleOf;
  const ticked = !known && !isTracked(match) && (picks.ticks[group.id] ?? !(possibleOf || match));
  return { ...group, possibleOf, known, ...resolve(group, keys, picks), match, ticked };
}

/** The strongest match among the answers that were merged into one job. */
function matchFor(parts: Part<ImportedJob>[], all: Part<ImportedJob>[], board: (BoardMatch | undefined)[]) {
  const found = parts.map((part) => board[all.indexOf(part)]).filter((m): m is BoardMatch => !!m);
  return found.find((m) => m.match === "same") ?? found[0];
}

function toJob(entry: Entry<ImportedJob>): ImportJob {
  const { company = "", role = "", url = "", salary = "", status, date } = entry.chosen;
  const sources = unique(entry.parts.map((p) => p.source)).join(" and ");
  const written = unique(entry.parts.map((p) => p.asWritten).filter(Boolean)).join(" ");
  const notes = [`Imported from ${sources}.`, status && `Status: ${status}.`, date && `Date: ${date}.`, written].filter(Boolean).join(" ");
  return {
    company, role, url, salary, notes,
    ...(status && { status: status as ImportJob["status"] }),
    ...(date && { date }),
    ...(entry.match?.match === "same" && { addAnyway: true }),
    ...((entry.match || entry.possibleOf) && { confirmed: true }),
  };
}

function toRole(entry: Entry<ExperienceEntry>): ExperienceEntry {
  const { company = "", role = "", start = "", end } = entry.chosen;
  return { company, role, start, end: end || null, bullets: uniqueBy(entry.parts.flatMap((p) => p.bullets), lower) };
}

/** One tick covers a whole new list. Once something is saved, each item has its own, off to start. */
export const itemKey = (row: ListRow, index: number) => `${row.key}.${index}`;
const tickedItems = (row: ListRow, { ticks }: Picks) =>
  row.pickEach ? row.items.filter((_, i) => ticks[itemKey(row, i)]) : ticks[row.key] ?? true ? row.items : [];

function chosenChanges(merged: Merged, picks: Picks) {
  const changes: ImportChanges = { titles: [], targetCompanies: [], avoidCompanies: [], dealBreakers: [], strengths: [], writingStyle: [], roles: [] };
  let answers = 0;
  for (const row of merged.lists) {
    changes[row.key] = tickedItems(row, picks);
    if (changes[row.key].length) answers++;
  }
  for (const row of merged.fields) {
    const pick = row.conflict ? picks.fields[row.key] : (picks.ticks[row.key] ?? true) ? "0" : undefined;
    const option = pick === undefined || pick === "keep" ? undefined : row.options[Number(pick)];
    if (!option) continue;
    Object.assign(changes, { [row.key]: option.value });
    answers++;
  }
  return { changes, answers };
}

/** `board[i]` is what the server found for the i-th job of `merged.jobs.flatMap(g => g.parts)`. */
export function selection(merged: Merged, picks: Picks, board: (BoardMatch | undefined)[]) {
  const allJobs = merged.jobs.flatMap((g) => g.parts);
  const entries = regroup(merged.jobs, picks).map((g) => toEntry(g, JOB_KEYS, picks, matchFor(g.parts, allJobs, board)));
  const roles = regroup(merged.roles, picks).map((g) => toEntry(g, ROLE_KEYS, picks));
  const { changes, answers } = chosenChanges(merged, picks);
  changes.roles = roles.filter((r) => r.ticked).map(toRole);
  return { changes, answers, entries, roles, jobs: entries.filter((e) => e.ticked).map(toJob) };
}
