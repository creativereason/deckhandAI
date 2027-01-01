// Decides which of the people an AI listed are shown. Each one must be named, with that title, on the
// source given for them, so a made-up or mixed-up person is dropped. Pure.
import { normalizeCompany } from "@/lib/company-history";
import { isLinkedInProfile, normalizeLink, normalizePersonName } from "@/lib/contacts";
import type { FoundPerson } from "@/lib/found-people";
import type { NamedPerson, PeopleQuestion, Source } from "@/lib/find-people-text";
import { isNear, statedLocation } from "@/lib/near-place";
import { areaOf } from "@/lib/people-searches";

const MAX_PEOPLE = 8;
/** Room for people elsewhere too, once nearby ones have their places. */
const MAX_NEAR = 10;
const REPORTS_TO = 1;
/** Without a job title they come below recruiters who have one, and above everyone else. */
const MENTIONS_RECRUITING = 0.5;
const CAME_UP = 0.6;
/** Leaves room for leaders at a company with many recruiters, and few leaders from other areas. */
const MOST_OF_RANK: Record<number, number> = { 0: 4, [MENTIONS_RECRUITING]: 2, [CAME_UP]: 2, 4: 3 };
/** How far apart a name and its title can be on a page that lists many people. */
const NEARBY = 200;

const RECRUITER = /recruit|talent acquisition|talent partner|talent advisor|talent sourc|\bsourcer\b|(?:head|vp|director|vice president|chief)\b.*\btalent\b(?!.*development)/i;
// Talent development is training, not hiring.
const PEOPLE_TEAM = /talent (?:and leadership )?development|leadership development|human resources|\bhr\b|people (?:operations|team|partner|officer)|(?:head|vp|director|vice president|chief)\b.*\bpeople\b/i;
const LEADER = /\b(?:[es]?vp|vice president|head|director|chief|president|chair|founder|c[a-z]o)\b/i;
const NOT_NOW = /\b(?:former|formerly|ex|retired|previously)\b/i;
// "Bryson Bryan, MA, PHR" is the name and then qualifications.
const plainPerson = (name: string) => name.split(/,|\(|\s[-–|]\s/)[0].replace(/\s+/g, " ").trim();

function placesOf(needle: string, text: string): number[] {
  const places: number[] = [];
  for (let at = text.indexOf(` ${needle} `); at >= 0; at = text.indexOf(` ${needle} `, at + 1)) places.push(at);
  return needle ? places : [];
}

const spaced = (text: string) => ` ${normalizePersonName(text)} `;

function namesThem(source: Source, name: string, title: string): boolean {
  const text = spaced(`${source.title}\n${source.text}`);
  const titles = placesOf(normalizePersonName(title), text);
  return placesOf(normalizePersonName(name), text).some((at) => titles.some((other) => Math.abs(at - other) <= NEARBY));
}

/** A profile in the search results can belong to someone anywhere, so it has to mention the company. */
function mentionsCompany(source: Source, company: string): boolean {
  const wanted = normalizeCompany(company.replace(/\([^)]*\)/g, " ")) || normalizeCompany(company);
  return ` ${normalizeCompany(`${source.title} ${source.text} ${source.url.replace(/[/.-]/g, " ")}`)} `.includes(` ${wanted} `);
}

/** Whose profile a LinkedIn result is: its title starts with their name. */
const ownerOf = (source: Source) => plainPerson(source.title.replace(/\|\s*LinkedIn\s*$/i, ""));

const hasAllWords = (text: string, name: string) => {
  const words = new Set(normalizePersonName(text).split(" "));
  return normalizePersonName(name).split(" ").every((word) => words.has(word));
};

/** A profile often names other people too, so being named on it doesn't make it theirs. */
function isOwnProfile(source: Source, name: string): boolean {
  if (!isLinkedInProfile(source.url)) return false;
  return hasAllWords(ownerOf(source), name) || hasAllWords(new URL(source.url).pathname.replace(/[/_-]+/g, " "), name);
}

/** On someone else's profile the company may only be the owner's, so it has to be next to this name. */
function namedWithCompany(source: Source, name: string, company: string): boolean {
  const text = spaced(source.text);
  const wanted = normalizePersonName(company.replace(/\([^)]*\)/g, " "));
  const companies = placesOf(wanted, text);
  return placesOf(normalizePersonName(name), text).some((at) => companies.some((other) => Math.abs(at - other) <= NEARBY));
}

interface Place { rank: number; reason: string; hiringManager: boolean }

/** Who they are to someone applying, or null when they aren't worth listing. */
function placeOf(title: string, { company, role, reportsTo }: PeopleQuestion): Place | null {
  const area = areaOf(role);
  const same = (other: string) => normalizePersonName(other) === normalizePersonName(title);
  if (reportsTo.some(same)) return { rank: 1, reason: `The posting for ${role} says it reports to the ${title}`, hiringManager: true };
  if (RECRUITER.test(title)) return { rank: 0, reason: `Works in recruiting or talent at ${company}`, hiringManager: false };
  if (PEOPLE_TEAM.test(title)) return { rank: 3, reason: `On the people team at ${company}`, hiringManager: false };
  if (!LEADER.test(title)) return null;
  if (area?.role.test(title)) return { rank: 2, reason: `Leads ${area.name} work at ${company}`, hiringManager: false };
  if (area?.above.test(title)) return { rank: 2, reason: `May be over ${area.name} at ${company}`, hiringManager: false };
  return { rank: 4, reason: `A leader at ${company}`, hiringManager: false };
}

/** "Recruiter at Harborline" and "Talent Acquisition and…" lose the part that isn't the title. */
function plainTitle(title: string, company: string): string {
  const name = company.replace(/\([^)]*\)/g, " ").trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return title.replace(new RegExp(`\\s*(?:\\bat|@|[-–|,])\\s*(?:the\\s+)?${name}\\s*$`, "i"), "").replace(/(?:\s+(?:and|of|for|at|&))?\s*(?:…|\.\.\.)$/i, "").trim() || title;
}

function sourceLabel(source: Source, name: string): string {
  const { url } = source;
  if (isOwnProfile(source, name)) return "LinkedIn, in search results";
  if (isLinkedInProfile(url)) return `Named on ${ownerOf(source) || "someone else"}'s LinkedIn, in search results`;
  const { hostname, pathname } = new URL(url);
  const label = `${hostname.replace(/^www\./, "")}${pathname.replace(/\/+$/, "")}`;
  return label.length > 60 ? `${label.slice(0, 57)}...` : label;
}

function sourceFor(person: NamedPerson, sources: Source[]): Source | undefined {
  if (/^\d+$/.test(person.source)) return sources[Number(person.source) - 1];
  return sources.find((source) => normalizeLink(source.url) === normalizeLink(person.source));
}

interface Ranked { rank: number; person: FoundPerson }

/** Someone whose own search result names them and the company but no job, listed only with a reason to. */
function checkUntitled(person: NamedPerson, sources: Source[], question: PeopleQuestion): Ranked | null {
  const source = sourceFor(person, sources);
  const name = plainPerson(person.name);
  if (!source || !isOwnProfile(source, name) || NOT_NOW.test(source.text)) return null;
  const location = statedLocation(source.text);
  const near = isNear(location, question.near ?? "");
  const recruits = RECRUITER.test(source.text);
  if (!recruits && !(near && source.recruiterSearch)) return null;
  const reason = `${recruits ? "Their profile mentions recruiting" : "Came up in a search for recruiters"}, but this result doesn't show their job title`;
  return { rank: recruits ? MENTIONS_RECRUITING : CAME_UP, person: { name, title: "", link: source.url, reason, hiringManager: false, location, near, sourceUrl: source.url, sourceLabel: sourceLabel(source, name) } };
}

function check(person: NamedPerson, sources: Source[], question: PeopleQuestion): Ranked | null {
  if (!person.title) return checkUntitled(person, sources, question);
  const name = plainPerson(person.name);
  const own = sources.find((other) => isOwnProfile(other, name) && mentionsCompany(other, question.company));
  const given = sourceFor(person, sources);
  // Their own profile is better evidence than someone else's.
  const source = given && own && isLinkedInProfile(given.url) && namesThem(own, name, person.title) ? own : given;
  if (!source || !normalizePersonName(name).includes(" ") || NOT_NOW.test(person.title)) return null;
  if (!namesThem(source, name, person.title) || !mentionsCompany(source, question.company)) return null;
  if (isLinkedInProfile(source.url) && !isOwnProfile(source, name) && !namedWithCompany(source, name, question.company)) return null;
  const title = plainTitle(person.title, question.company);
  const place = placeOf(title, question);
  if (!place) return null;
  const { rank, reason, hiringManager } = place;
  const location = own ? statedLocation(own.text) : "";
  const near = isNear(location, question.near ?? "");
  return { rank, person: { name, title, link: own?.url ?? "", reason, hiringManager, location, near, sourceUrl: source.url, sourceLabel: sourceLabel(source, name) } };
}

/** Who gets a place first when there are more than fit: people nearby, and who the job reports to. */
const passedOver = ({ rank, person }: Ranked) => (person.near || rank === REPORTS_TO ? 0 : 1);

/** Recruiters first and nearby people first among them, one entry per person. */
export function checkedPeople(named: NamedPerson[], sources: Source[], question: PeopleQuestion): FoundPerson[] {
  const byName = new Map<string, Ranked>();
  for (const found of named.map((person) => check(person, sources, question))) {
    if (!found) continue;
    const key = normalizePersonName(found.person.name);
    const held = byName.get(key);
    if (!held || (!held.person.title && found.person.title)) byName.set(key, found);
  }
  const sorted = [...byName.values()].sort((a, b) => passedOver(a) - passedOver(b) || a.rank - b.rank);
  const roomFor = ({ rank }: Ranked, index: number) =>
    sorted.slice(0, index).filter((other) => other.rank === rank).length < (MOST_OF_RANK[rank] ?? MAX_PEOPLE);
  return sorted.filter(roomFor).slice(0, question.near ? MAX_NEAR : MAX_PEOPLE)
    .sort((a, b) => a.rank - b.rank || Number(b.person.near) - Number(a.person.near)).map(({ person }) => person);
}
