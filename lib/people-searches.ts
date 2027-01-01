// Who is worth looking for at a company, recruiters first: answering candidates is their job.
import type { PeopleSearch } from "@/lib/linkedin-company";
import { cityOf } from "@/lib/near-place";

export interface Area {
  role: RegExp;
  name: string;
  leaders: string[];
  recruiter: string;
  /** Senior titles that often sit over this area without naming it. */
  above: RegExp;
}

const AREAS: Area[] = [
  { role: /design|\bux\b|user experience|research/i, name: "design", leaders: ["VP of Design", "Head of Design"], recruiter: "Design recruiters", above: /chief (?:product|experience|digital) officer|\bcpo\b/i },
  { role: /engineer|developer|software/i, name: "engineering", leaders: ["VP of Engineering", "Head of Engineering"], recruiter: "Technical recruiters", above: /chief (?:technology|technical|information) officer|\bc[ti]o\b/i },
  { role: /product/i, name: "product", leaders: ["VP of Product", "Head of Product"], recruiter: "Product recruiters", above: /\bcpo\b/i },
  { role: /marketing|growth|brand/i, name: "marketing", leaders: ["VP of Marketing", "Head of Marketing"], recruiter: "Marketing recruiters", above: /\bcmo\b/i },
  { role: /\bai\b|artificial intelligence|machine learning/i, name: "AI", leaders: ["Head of AI", "VP of AI"], recruiter: "Technical recruiters", above: /chief (?:technology|technical|information|data|digital) officer|\bc[ti]o\b/i },
  { role: /data|analytics/i, name: "data", leaders: ["VP of Data", "Head of Data"], recruiter: "Data recruiters", above: /chief (?:technology|information) officer|\bc[ti]o\b/i },
];

const SENIOR = /\b(?:[es]?vp|vice president|head|director|chief)\b/i;

const RECRUITERS: PeopleSearch = {
  label: "All recruiters", words: "recruiter", exact: 'recruiter OR "talent acquisition" OR "talent partner"',
};
const PEOPLE_TEAM: PeopleSearch = {
  label: "Head of People", words: "head of people", exact: '"head of people" OR "people operations" OR "human resources"',
};
/** Only for a saved company: by name alone it would list strangers. */
export const EVERYONE: PeopleSearch = { label: "Everyone", words: "" };

export const areaOf = (role: string) => AREAS.find((area) => area.role.test(role));
const unique = (titles: string[]) => [...new Map(titles.map((title) => [title.toLowerCase(), title])).values()];

function areaRecruiters(area: Area | undefined): PeopleSearch[] {
  return area ? [{ label: area.recruiter, words: area.recruiter.toLowerCase().replace(/s$/, "") }] : [];
}

/** Who the posting says the role reports to comes before a guess from the role's name. */
function leaders(area: Area | undefined, reportsTo: string[]): PeopleSearch[] {
  return unique([...reportsTo, ...(area?.leaders ?? [])]).slice(0, 2).map((title) => ({ label: title, words: title }));
}

/** Searches at the company, by who they look for. */
export function companySearches(role: string, reportsTo: string[]): { recruiters: PeopleSearch[]; leaders: PeopleSearch[] } {
  const area = areaOf(role);
  return { recruiters: [...areaRecruiters(area), RECRUITERS], leaders: [...leaders(area, reportsTo), PEOPLE_TEAM] };
}

/** Executive recruiters mostly work at outside firms, so this one is never limited to the company. */
export function executiveRecruiterSearch(role: string): PeopleSearch | null {
  if (!SENIOR.test(role)) return null;
  const area = areaOf(role);
  return {
    label: area ? `Executive recruiters for ${area.name}` : "Executive recruiters",
    words: `executive recruiter ${area?.name ?? ""}`.trim(),
  };
}

/** LinkedIn's own location filter needs a number only LinkedIn knows, so the city goes in as a word. */
export function searchNear(search: PeopleSearch, place: string): PeopleSearch {
  const city = cityOf(place);
  if (!city) return search;
  const words = `${search.words} ${city}`.trim();
  return { ...search, words, exact: search.exact ? `(${search.exact}) "${city}"` : words };
}
