// Import from another AI tool: the prompt to copy, and the parser for what gets pasted back.
// Pure and client-safe. Pasted text is untrusted data: only the fields below are read, each is
// length-limited, links must be http(s), and nothing in it is ever followed as an instruction.
import { z } from "zod";
import type { JobStatus } from "@/lib/jobs";
import { cleanJobUrl } from "@/lib/listing-match";
import type { ExperienceEntry } from "@/lib/profile";

export const IMPORT_PROMPT = `I'm moving my job search to a new tool. Using only what you remember about me and our past conversations, write out: target job titles, minimum salary or rate, location and remote preferences, companies I'm interested in or want to avoid, deal-breakers, my work history with dates and measurable results, my key strengths, how I like my writing to sound, and any jobs I've applied to with company, role, date, status and link. Write "unknown" for anything you don't know. Don't guess. Leave out health, family and other personal details that aren't about my job search.

Answer with only this JSON, in one code block:
{
  "titles": [],
  "minSalary": "yearly number, or unknown",
  "minHourlyRate": "number, or unknown",
  "location": "City, ST",
  "workPreference": "remote, hybrid, or remote or hybrid",
  "targetCompanies": [],
  "avoidCompanies": [],
  "dealBreakers": [],
  "strengths": [],
  "writingStyle": [],
  "workHistory": [{ "company": "", "role": "", "start": "YYYY-MM", "end": "YYYY-MM or present", "results": [] }],
  "jobs": [{ "company": "", "role": "", "status": "applied, screening, interview, offer or declined", "date": "YYYY-MM-DD", "link": "", "salary": "" }]
}`;

export interface ImportedJob {
  company: string;
  role: string;
  url?: string;
  salary?: string;
  status?: JobStatus;
  date?: string;
  /** A status or date that couldn't be read, kept in the writer's words. */
  asWritten?: string;
}

export interface Answer {
  source: string;
  titles: string[];
  minSalary?: number;
  minHourly?: number;
  location?: { city: string; state: string };
  work?: { remote: boolean; hybrid: boolean };
  targetCompanies: string[];
  avoidCompanies: string[];
  dealBreakers: string[];
  strengths: string[];
  writingStyle: string[];
  roles: ExperienceEntry[];
  jobs: ImportedJob[];
  /** What was left out, and why, in words for the person. */
  skipped: string[];
}

export type ParsedAnswer = { ok: true; answer: Answer } | { ok: false; error: string };

export const MAX_ANSWER_CHARS = 200_000;
const MAX_ITEM = 200;
const MAX_BULLET = 600;
const MAX_ITEMS = 100;
const MAX_URL = 2000;

const KNOWN = ["titles", "minSalary", "minHourlyRate", "location", "workPreference", "targetCompanies", "avoidCompanies", "dealBreakers", "strengths", "writingStyle", "workHistory", "jobs"];

type Fields = Record<string, unknown>;
type Report = (problem: string) => void;

const isObject = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);
// Control characters have no place in a name or a sentence.
const tidy = (text: string, max: number) => text.replace(/[\u0000-\u001f\u007f\s]+/g, " ").trim().slice(0, max).trim();
const isUnknown = (text: string) => /^(unknown|n\/a|none|not (known|sure|specified))?\.?$/i.test(text.trim());

function textOf(value: unknown, max = MAX_ITEM): string | undefined {
  const parsed = z.string().safeParse(value);
  if (!parsed.success) return undefined;
  const text = tidy(parsed.data, max);
  return isUnknown(text) ? undefined : text;
}

/** The index just past the brace that closes the one at `start`, or -1. Braces inside strings don't count. */
function closingBrace(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i + 1;
  }
  return -1;
}

/** The first object in the text with at least one field we asked for. */
function findData(text: string): Fields | undefined {
  for (let start = text.indexOf("{"); start !== -1; ) {
    const end = closingBrace(text, start);
    if (end === -1) return undefined;
    try {
      const value: unknown = JSON.parse(text.slice(start, end));
      if (isObject(value) && KNOWN.some((key) => key in value)) return value;
    } catch {
      // Braces in the chat around the answer; keep looking.
    }
    start = text.indexOf("{", end);
  }
  return undefined;
}

function listOf(value: unknown, label: string, report: Report, max = MAX_ITEM): string[] {
  if (value === undefined || value === null) return [];
  const items = Array.isArray(value) ? value : [value];
  const kept: string[] = [];
  for (const item of items) {
    if (typeof item !== "string") report(`${label}: an item that isn't text was left out.`);
    else {
      const text = textOf(item, max);
      if (text) kept.push(text);
    }
  }
  return kept.slice(0, MAX_ITEMS);
}

function amount(value: unknown, range: { label: string; min: number; max: number }, report: Report): number | undefined {
  if (value === undefined || value === null || (typeof value === "string" && isUnknown(value))) return undefined;
  const match = typeof value === "string" ? /^\$?\s*([\d,]+(?:\.\d+)?)\s*(k)?\s*(?:\/\s*(?:yr|year|hr|hour))?\+?$/i.exec(value.trim()) : null;
  const number = typeof value === "number" ? value : match ? Number(match[1].replace(/,/g, "")) * (match[2] ? 1000 : 1) : NaN;
  if (number >= range.min && number <= range.max) return Math.round(number);
  report(`${range.label}: "${tidy(String(value), 60)}" isn't one amount, so it was left out.`);
  return undefined;
}

function locationOf(value: unknown): Answer["location"] {
  const text = textOf(value);
  if (!text) return undefined;
  const match = /^(.*),\s*([A-Za-z]{2})$/.exec(text);
  return match ? { city: match[1].trim(), state: match[2].toUpperCase() } : { city: text, state: "" };
}

function workOf(value: unknown, report: Report): Answer["work"] {
  const text = textOf(value);
  if (!text) return undefined;
  const work = { remote: /remote/i.test(text), hybrid: /hybrid/i.test(text) };
  if (work.remote || work.hybrid) return work;
  report(`Remote preference: "${tidy(text, 60)}" doesn't say remote or hybrid, so it was left out.`);
  return undefined;
}

const Named = z.object({ company: z.string(), role: z.string() });

/** The entries of a list that name both a company and a role. */
function entries(value: unknown, label: string, report: Report): (Fields & { company: string; role: string })[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    report(`${label}: not a list, so it was left out.`);
    return [];
  }
  return value.slice(0, MAX_ITEMS).flatMap((item, i) => {
    const named = Named.safeParse(item);
    const company = named.success ? textOf(named.data.company) : undefined;
    const role = named.success ? textOf(named.data.role) : undefined;
    if (company && role) return [{ ...(item as Fields), company, role }];
    report(`${label} ${i + 1}: skipped because it has no company or no role.`);
    return [];
  });
}

const month = (value: unknown) => {
  const text = textOf(value, 20);
  return text && /^\d{4}(-\d{2})?$/.test(text) ? text : "";
};

function roleOf(item: Fields & { company: string; role: string }, report: Report): ExperienceEntry {
  const end = month(item.end);
  return {
    company: item.company, role: item.role, start: month(item.start), end: end || null,
    bullets: listOf(item.results, `${item.company} results`, report, MAX_BULLET),
  };
}

function linkOf(value: unknown, label: string, report: Report): string | undefined {
  const text = textOf(value, MAX_URL);
  if (!text) return undefined;
  const parsed = z.url({ protocol: /^https?$/ }).safeParse(text);
  if (parsed.success && !/\s/.test(text)) return cleanJobUrl(text);
  report(`${label}: the link isn't a web address, so it was left out.`);
  return undefined;
}

const STATUSES: [RegExp, JobStatus][] = [
  [/^(applied|submitted)$/i, "applied"], [/^(screen|screening|phone screen)$/i, "screening"],
  [/^(interview|interviewing)$/i, "interview"], [/^offer(ed)?$/i, "offer"], [/^(declined|rejected)$/i, "declined"],
];
const isoDate = (text: string) => z.iso.date().safeParse(text).success;

function jobOf(item: Fields & { company: string; role: string }, report: Report): ImportedJob {
  const written = textOf(item.status, 80);
  const status = STATUSES.find(([pattern]) => written && pattern.test(written))?.[1];
  const day = textOf(item.date, 80);
  const date = day && isoDate(day) ? day : undefined;
  const asWritten = [written && !status ? `Status: ${written}.` : "", day && !date ? `Date: ${day}.` : ""].filter(Boolean).join(" ");
  const url = linkOf(item.link ?? item.url, `${item.company}, ${item.role}`, report);
  const salary = textOf(item.salary);
  return {
    company: item.company, role: item.role,
    ...(url && { url }), ...(salary && { salary }), ...(status && { status }), ...(date && { date }), ...(asWritten && { asWritten }),
  };
}

function toAnswer(data: Fields, source: string): Answer {
  const skipped: string[] = [];
  const report: Report = (problem) => void skipped.push(problem);
  const list = (key: string, label: string) => listOf(data[key], label, report);
  const minSalary = amount(data.minSalary, { label: "Minimum salary", min: 1000, max: 10_000_000 }, report);
  const minHourly = amount(data.minHourlyRate, { label: "Minimum hourly rate", min: 1, max: 2000 }, report);
  const location = locationOf(data.location);
  const work = workOf(data.workPreference, report);
  return {
    source,
    titles: list("titles", "Target titles"),
    ...(minSalary && { minSalary }), ...(minHourly && { minHourly }), ...(location && { location }), ...(work && { work }),
    targetCompanies: list("targetCompanies", "Target companies"),
    avoidCompanies: list("avoidCompanies", "Companies to avoid"),
    dealBreakers: list("dealBreakers", "Deal-breakers"),
    strengths: list("strengths", "Strengths"),
    writingStyle: list("writingStyle", "Writing style"),
    roles: entries(data.workHistory, "Work history", report).map((item) => roleOf(item, report)),
    jobs: entries(data.jobs, "Job", report).map((item) => jobOf(item, report)),
    skipped,
  };
}

export function parseAnswer(raw: string, source: string): ParsedAnswer {
  if (raw.length > MAX_ANSWER_CHARS) return { ok: false, error: "This paste is too long to be one answer." };
  const data = findData(raw);
  if (!data) return { ok: false, error: "Couldn't find any answers in this paste. Ask the tool to reply with the JSON from the prompt, then paste its whole reply." };
  return { ok: true, answer: toAnswer(data, tidy(source, 40) || "Another tool") };
}
