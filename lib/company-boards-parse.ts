// What each board's public API returns, read into one shape. Pure. Everything here is untrusted
// text from outside: fields that are missing or the wrong type are dropped, a posting with no
// title or web link is skipped, and descriptions become short plain text.
import { z } from "zod";

export interface Posting {
  id: string;
  title: string;
  url: string;
  /** Every place the board lists, as written. */
  places: string[];
  remote: boolean;
  salary: string;
  summary: string;
}

export type PostingDetail = Pick<Posting, "summary" | "salary">;

export const MAX_POSTINGS = 2000;
export const SUMMARY_LIMIT = 1500;
const RAW_LIMIT = 50_000;
const TITLE_LIMIT = 200;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };

function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] !== "#") return ENTITIES[name.toLowerCase()] ?? whole;
    const code = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
}

const stripControls = (text: string) => text.replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "");

/** HTML, escaped HTML or plain text, as plain text with its line breaks. */
export function plainText(source: string, rawLimit = RAW_LIMIT): string {
  const text = decodeEntities(source.slice(0, rawLimit))
    .replace(/<(script|style)\b[\s\S]*?(<\/\1\s*>|$)/gi, " ")
    .replace(/<(br|\/p|\/li|\/h[1-6]|\/div)\b[^<>]*>/gi, "\n")
    .replace(/<[^<>]*>/g, " ");
  return stripControls(decodeEntities(text)).replace(/[^\S\n]+/g, " ").replace(/ ?\n[\n ]*/g, "\n").trim();
}

/** The same, as at most SUMMARY_LIMIT characters. */
export function plainSummary(source: string): string {
  const tidy = plainText(source);
  return tidy.length > SUMMARY_LIMIT ? `${tidy.slice(0, SUMMARY_LIMIT).trimEnd()}...` : tidy;
}

const line = (value: string) => stripControls(value).replace(/\s+/g, " ").trim().slice(0, TITLE_LIMIT);

const text = z.string().catch("");
const id = z.union([z.string(), z.number()]).transform(String).catch("");
const amount = z.number().positive().finite().optional().catch(undefined);
const webLink = z.string().max(2000).refine((value) => /^https?:\/\/\S+$/i.test(value));

function payRange(currency: string, min?: number, max?: number): string {
  const amounts = [min, max].filter((n): n is number => n !== undefined).map((n) => Math.round(n).toLocaleString("en-US"));
  return amounts.length ? `${line(currency)} ${[...new Set(amounts)].join(" to ")}`.trim() : "";
}

interface Fields {
  id: string;
  title: string;
  url: string;
  places: unknown[];
  remote?: boolean;
  salary?: string;
  summary?: string;
}

function posting({ id, title, url, places, remote = false, salary = "", summary = "" }: Fields): Posting {
  const named = places.filter((p): p is string => typeof p === "string").map(line).filter(Boolean);
  return { id, title: line(title), url, places: [...new Set(named)], remote: remote || named.some((p) => /\bremote\b/i.test(p)), salary: line(salary), summary: plainSummary(summary) };
}

/** Skips whatever doesn't fit, rather than failing the whole board. */
function each<T>(entries: unknown[], schema: z.ZodType<T>, read: (entry: T) => Posting | undefined): Posting[] {
  const out: Posting[] = [];
  for (const entry of entries) {
    if (out.length >= MAX_POSTINGS) break;
    const parsed = schema.safeParse(entry);
    const found = parsed.success ? read(parsed.data) : undefined;
    if (found?.title) out.push(found);
  }
  return out;
}

const JobList = z.object({ jobs: z.array(z.unknown()) });

const GreenhouseJob = z.object({ id, title: z.string(), absolute_url: webLink, location: z.object({ name: text }).catch({ name: "" }) });

export function parseGreenhouse(body: unknown): Posting[] {
  return each(JobList.parse(body).jobs, GreenhouseJob, (job) =>
    posting({ id: job.id, title: job.title, url: job.absolute_url, places: [job.location.name] }));
}

const GreenhouseDetail = z.object({
  content: text,
  pay_input_ranges: z.array(z.object({ min_cents: amount, max_cents: amount, currency_type: text }).catch({ min_cents: undefined, max_cents: undefined, currency_type: "" })).catch([]),
});

const dollars = (cents?: number) => (cents === undefined ? undefined : cents / 100);

export function parseGreenhouseDetail(body: unknown): PostingDetail {
  const { content, pay_input_ranges } = GreenhouseDetail.parse(body);
  const ranges = pay_input_ranges.map((r) => payRange(r.currency_type, dollars(r.min_cents), dollars(r.max_cents))).filter(Boolean);
  return { summary: plainSummary(content), salary: ranges.slice(0, 3).join("; ") };
}

const LeverJob = z.object({
  id,
  text: z.string(),
  hostedUrl: webLink,
  categories: z.object({ location: text, allLocations: z.array(z.unknown()).catch([]) }).catch({ location: "", allLocations: [] }),
  workplaceType: text,
  salaryRange: z.object({ currency: text, interval: text, min: amount, max: amount }).optional().catch(undefined),
  descriptionPlain: text,
});

function leverSalary(range: z.infer<typeof LeverJob>["salaryRange"]): string {
  const pay = range ? payRange(range.currency, range.min, range.max) : "";
  const per = /^per-(\w+)/.exec(range?.interval ?? "")?.[1];
  return pay && per ? `${pay} per ${per}` : pay;
}

export function parseLever(body: unknown): Posting[] {
  return each(z.array(z.unknown()).parse(body), LeverJob, (job) =>
    posting({
      id: job.id, title: job.text, url: job.hostedUrl,
      places: [job.categories.location, ...job.categories.allLocations],
      remote: job.workplaceType.toLowerCase() === "remote",
      salary: leverSalary(job.salaryRange), summary: job.descriptionPlain,
    }));
}

const AshbyJob = z.object({
  id,
  title: z.string(),
  jobUrl: webLink,
  isListed: z.boolean().catch(true),
  location: text,
  secondaryLocations: z.array(z.object({ location: text }).catch({ location: "" })).catch([]),
  isRemote: z.boolean().catch(false),
  workplaceType: text,
  descriptionPlain: text,
  descriptionHtml: text,
  compensation: z.object({ compensationTierSummary: text }).catch({ compensationTierSummary: "" }),
});

export function parseAshby(body: unknown): Posting[] {
  return each(JobList.parse(body).jobs, AshbyJob, (job) =>
    job.isListed
      ? posting({
          id: job.id, title: job.title, url: job.jobUrl,
          places: [job.location, ...job.secondaryLocations.map((s) => s.location)],
          remote: job.workplaceType.toLowerCase() === "remote" || (job.isRemote && job.workplaceType.toLowerCase() !== "hybrid"),
          salary: job.compensation.compensationTierSummary, summary: job.descriptionPlain || job.descriptionHtml,
        })
      : undefined);
}
