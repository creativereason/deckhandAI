// Adds the chosen answers to config and profile. Lists only grow, and anything already
// saved is refused here whatever was ticked, so no save can add a repeat. Pure.
import type { AppConfig } from "@/lib/config";
import { splitNew, type Kind } from "@/lib/already-covered";
import { lower } from "@/lib/import-merge";
import type { ExperienceEntry, Profile, StrengthGroup } from "@/lib/profile";
import { insertByDate, savedRole } from "@/lib/role-match";

export interface ImportChanges {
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
}

export const changesConfig = (c: ImportChanges) =>
  !!(c.minSalary || c.minHourly || c.location || c.work || [c.titles, c.targetCompanies, c.avoidCompanies, c.dealBreakers].some((l) => l.length));
export const changesProfile = (c: ImportChanges) => [c.strengths, c.writingStyle, c.roles].some((l) => l.length > 0);

const append = (saved: string[] | undefined, added: string[], kind: Kind) => [...(saved ?? []), ...splitNew(kind, added, saved ?? []).added];

export function applyToConfig(config: AppConfig, c: ImportChanges): AppConfig {
  if (!changesConfig(c)) return config;
  const prefs = config.preferences ?? {};
  const known = config.search_companies ?? [];
  const companies = append(known.map((x) => x.company ?? ""), c.targetCompanies, "company").slice(known.length);
  return {
    ...config,
    ...(companies.length && { search_companies: [...known, ...companies.map((company) => ({ company }))] }),
    preferences: {
      ...prefs,
      ...(c.titles.length && { titles: append(prefs.titles, c.titles, "title") }),
      ...(c.avoidCompanies.length && { avoid_companies: append(prefs.avoid_companies, c.avoidCompanies, "company") }),
      ...(c.dealBreakers.length && { deal_breakers: append(prefs.deal_breakers, c.dealBreakers, "wording") }),
      ...((c.minSalary || c.minHourly) && {
        salary: { ...prefs.salary, ...(c.minSalary && { min_fte: c.minSalary }), ...(c.minHourly && { min_contract_hourly: c.minHourly }) },
      }),
      ...((c.location || c.work) && {
        locations: { ...prefs.locations, ...(c.location && { hub_city: c.location.city, hub_state: c.location.state, hub_metro: undefined }), ...c.work },
      }),
    },
  };
}

function withStrengths(profile: Profile, added: string[]): StrengthGroup[] {
  const groups = profile.strengthGroups?.length
    ? profile.strengthGroups
    : profile.strengths?.length ? [{ label: "Strengths", items: profile.strengths }] : [];
  const fresh = splitNew("wording", added, groups.flatMap((g) => g.items)).added;
  if (!fresh.length) return groups;
  const at = groups.findIndex((g) => lower(g.label) === "strengths");
  if (at === -1) return [...groups, { label: "Strengths", items: fresh }];
  return groups.map((g, i) => (i === at ? { ...g, items: [...g.items, ...fresh] } : g));
}

/** One at a time, so two copies in one import can't both get in. */
const withRoles = (saved: ExperienceEntry[], added: ExperienceEntry[]) =>
  added.reduce((all, role) => (savedRole(role, all)?.match === "same" ? all : insertByDate(all, [role])), saved);

export function applyToProfile(profile: Profile, c: ImportChanges): Profile {
  if (!changesProfile(c)) return profile;
  return {
    ...profile,
    ...(c.strengths.length && { strengthGroups: withStrengths(profile, c.strengths) }),
    ...(c.writingStyle.length && { writing_rules: append(profile.writing_rules, c.writingStyle, "wording") }),
    ...(c.roles.length && { experience: withRoles(profile.experience ?? [], c.roles) }),
  };
}
