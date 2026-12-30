// Is this past role one the profile already has? Pure and client-safe. Work history needs looser
// company names than job listings: tools add divisions, clients and notes to an employer's name.
import { compareKeys, listingKeys, type ListingMatch } from "@/lib/listing-match";
import type { ExperienceEntry } from "@/lib/profile";

/** "Acme (client: Beta)" and "Acme - Strategy" are both Acme. A name like "Coca-Cola" stays whole. */
export function employerName(company: string): string {
  const base = company.replace(/\([^)]*\)/g, " ").split(/\s+[\u2014\u2013|-]\s+|\s*\u2014\s*/)[0].trim();
  return base || company;
}

const roleKeys = ({ company, role }: ExperienceEntry) => listingKeys({ company: employerName(company), role });

const endOf = ({ end }: ExperienceEntry) => (!end ? "9999" : end.length === 4 ? `${end}-12` : end);
/** Unknown start dates prove nothing, so they never rule a match out. */
const separateTimes = (a: ExperienceEntry, b: ExperienceEntry) =>
  !!a.start && !!b.start && (a.start >= endOf(b) || b.start >= endOf(a));

function compareWithSaved(role: ExperienceEntry, saved: ExperienceEntry): ListingMatch {
  const a = roleKeys(role), b = roleKeys(saved);
  if (!a.company || a.company !== b.company || separateTimes(role, saved)) return "different";
  // "Design Director" and "Director of Design" at one employer at one time are one role.
  return compareKeys(a, b).match === "different" ? "possible" : "same";
}

/** For answers from different tools: only the same title at the same time joins up. */
export const matchRoles = (a: ExperienceEntry, b: ExperienceEntry): ListingMatch =>
  compareWithSaved(a, b) === "same" ? "same" : "different";

/** The saved role this one matches: the same title first, then another at that employer at the same time. */
export function savedRole(role: ExperienceEntry, saved: ExperienceEntry[]) {
  const found = saved.map((entry) => ({ entry, match: compareWithSaved(role, entry) }));
  return found.find((f) => f.match === "same") ?? found.find((f) => f.match === "possible");
}

/** Adds roles by start date, newest first and undated last. Saved roles keep the order they have. */
export function insertByDate(saved: ExperienceEntry[], added: ExperienceEntry[]): ExperienceEntry[] {
  const all = [...saved];
  for (const role of added) {
    const at = role.start ? all.findIndex((entry) => entry.start < role.start) : -1;
    all.splice(at === -1 ? all.length : at, 0, role);
  }
  return all;
}
