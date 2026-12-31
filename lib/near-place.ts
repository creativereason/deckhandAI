// Where people are, and whether that is near a place. Pure and client-safe. Locations are only ever
// read from what a source says: nothing here guesses, and an unclear one counts as not given.
import type { LocationsConfig } from "@/lib/config";

const STATES: Record<string, string> = Object.fromEntries(
  ("AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming")
    .split("|").map((state) => [state.slice(0, 2), state.slice(3)]),
);
const CODES = new Map(Object.entries(STATES).map(([code, name]) => [name.toLowerCase(), code]));

const plain = (text: string) =>
  text.normalize("NFD").replace(/[\p{M}.'’]/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\bsaint\b/g, "st").trim();

const AROUND = /\b(?:the|greater|metropolitan|metroplex|metro|bay|area|region)\b/g;
/** "Greater Austin Area" is Austin. */
const core = (text: string) => plain(text).replace(AROUND, " ").replace(/\s+/g, " ").trim() || plain(text);

const stateCode = (text: string): string => (STATES[text.toUpperCase()] ? text.toUpperCase() : CODES.get(core(text)) ?? "");

interface Place { city: string; state: string }

/** "Austin, TX", "Austin TX" and "Austin, Texas, United States". */
function parsePlace(text: string): Place {
  const [first, second = ""] = text.split(",").map((part) => part.trim());
  const ending = second ? null : /^(.+)\s([A-Za-z]{2})$/.exec(first);
  if (ending && STATES[ending[2].toUpperCase()]) return { city: ending[1], state: ending[2].toUpperCase() };
  return { city: first, state: stateCode(second) };
}

/** A metro area can name several cities: "Dallas-Fort Worth". */
function citiesIn(city: string): string[] {
  const names = [city, ...city.split(/[-–/]/)].map(core);
  return names.flatMap((name) => [name, name.replace(/^new york city$/, "new york"), name.replace(/^washington dc$/, "washington")]);
}

/** Whether a stated location is in that city or its metro area. A different state never is. */
export function isNear(location: string, place: string): boolean {
  const [there, here] = [parsePlace(location), parsePlace(place)];
  if (!plain(there.city) || !plain(here.city)) return false;
  if (there.state && here.state && there.state !== here.state) return false;
  return citiesIn(there.city).includes(core(here.city));
}

const LABELLED = /\bLocation:\s*([^·|\n]{2,80})/;
const LEADING = /(?:^|\n|· )(\p{Lu}[^·|\n,]{1,40}, [^·|\n,]{2,30}), United States\b/u;
const NOT_A_PLACE = /\d|\b(?:remote|hybrid|hospital|health|clinic|university|college|with|travel|inc|llc)\b/i;

/** The place a LinkedIn search result gives for the profile's owner, or "". */
export function statedLocation(text: string): string {
  const found = LABELLED.exec(text)?.[1] ?? LEADING.exec(text)?.[1] ?? "";
  const place = found.replace(/\s*\d[\d,]*\+?\s+connections?\b.*$/i, "").replace(/,?\s*United States\s*$/i, "").replace(/\s*(?:…|\.\.\.).*$/, "").trim();
  return NOT_A_PLACE.test(place) || place.split(/\s+/).length > 6 ? "" : place;
}

const CITY = "\\p{Lu}[\\p{L}.'’-]*(?: \\p{Lu}[\\p{L}.'’-]*){0,3}";
const IN_POSTING = new RegExp(`\\b(?:[Ll]ocations?:|LOCATION:|[Hh]ybrid\\b|[Oo]n-?site\\b|[Bb]ased in\\b)([^.;\\n]{0,40}?)(${CITY}), (${Object.keys(STATES).join("|")})\\b`, "gu");
const WORK_MODEL = /^(?:(?:Hybrid|Onsite|On-site|Office|In|The)\s+)+/;

/** Where the job is, when its notes say so plainly. */
export function placeInPosting(notes: string): string {
  for (const [, between, city, state] of notes.matchAll(IN_POSTING)) {
    const name = city.replace(WORK_MODEL, "");
    if (name && !/remote/i.test(`${between} ${name}`)) return `${name}, ${state}`;
  }
  return "";
}

/** The person's metro area, else their hub city. */
export function homePlace(locations: LocationsConfig | undefined): string {
  const [city, state, metro] = [locations?.hub_city, locations?.hub_state, locations?.hub_metro].map((value) => value?.trim() ?? "");
  return metro || (city && [city, state].filter(Boolean).join(", "));
}

export const cityOf = (place: string): string => parsePlace(place).city;

/** Profiles spell states out, so a search does too. */
export function searchWords(place: string): string {
  const { city, state } = parsePlace(place);
  return state ? `${city} ${STATES[state]}` : place.replace(/\s*,\s*/g, " ").trim();
}
