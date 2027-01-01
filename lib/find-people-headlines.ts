// Reads people straight from LinkedIn search results, whose titles are "Name - Job title - Company |
// LinkedIn". No AI: it often skips these. Everyone read here still goes through the same checks. Pure.
import { normalizeCompany } from "@/lib/company-history";
import { isLinkedInProfile, normalizePersonName } from "@/lib/contacts";
import type { NamedPerson, Source } from "@/lib/find-people-text";

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const plainCompany = (company: string) => company.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim() || company;

/** They work there now: the headline says so, or the company is the one their profile leads with. */
function worksThere(source: Source, parts: string[], company: string): boolean {
  const name = escaped(plainCompany(company));
  return parts.some((part) => normalizeCompany(part) === normalizeCompany(plainCompany(company)) || new RegExp(`(?:\\bat|@) ${name}$|^${name},`, "i").test(part))
    || new RegExp(`\\bExperience: ${name}(?=\\s*(?:·|$)|\\s+\\p{Lu})`, "iu").test(source.text);
}

/** The title is "" when the result doesn't show one, which is common. */
export function headlinePeople(sources: Source[], company: string): NamedPerson[] {
  return sources.flatMap((source, index) => {
    if (!isLinkedInProfile(source.url)) return [];
    const [name, ...parts] = source.title.replace(/\s*\|\s*LinkedIn\s*$/i, "").split(/\s+[-–|]\s+/).map((part) => part.trim());
    if (!normalizePersonName(name).includes(" ") || !worksThere(source, parts, company)) return [];
    const isCompany = (part: string) => normalizeCompany(part) === normalizeCompany(plainCompany(company));
    const title = (parts.find((part) => !isCompany(part)) ?? "").replace(new RegExp(`^${escaped(plainCompany(company))},\\s*`, "i"), "");
    return [{ name, title, source: String(index + 1) }];
  });
}
