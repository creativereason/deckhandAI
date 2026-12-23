// Pure helpers for editing a profile, shared by Settings → Experience and the setup wizard.
import type { EducationEntry, ExperienceEntry, Profile } from "@/lib/profile";
import { linesToBullets } from "@/lib/resume-format";

export function replaceAt<T>(list: T[] | undefined, index: number, patch: Partial<T>): T[] {
  return (list ?? []).map((item, i) => (i === index ? { ...item, ...patch } : item));
}

export function removeAt<T>(list: T[] | undefined, index: number): T[] {
  return (list ?? []).filter((_, i) => i !== index);
}

export const emptyExperience = (): ExperienceEntry => ({ company: "", role: "", start: "", end: null, bullets: [""] });
export const emptyEducation = (): EducationEntry => ({ institution: "", degree: "", graduated: "" });

/** Moves older profiles onto the fields the editors use: grouped strengths and summary bullets. */
export function normalizeProfile(profile: Profile): Profile {
  let next = profile;
  if (!next.strengthGroups?.length && next.strengths?.length) {
    next = { ...next, strengthGroups: [{ label: "Strengths", items: next.strengths }] };
  }
  if (!next.summaryBullets?.length && next.summary) {
    next = { ...next, summaryBullets: linesToBullets(next.summary) };
  }
  return next;
}

export function hasProfileContent(profile: Profile): boolean {
  return Object.values(profile).some((value) => (Array.isArray(value) ? value.length > 0 : Boolean(value)));
}

/** Drops rows the person added and left empty, so they don't reach the AI as blanks. */
export function withoutEmptyRows(profile: Profile): Profile {
  return {
    ...profile,
    experience: profile.experience
      ?.filter((e) => e.company.trim() || e.role.trim())
      .map((e) => ({ ...e, bullets: e.bullets.filter((b) => b.trim()) })),
    education: profile.education?.filter((e) => e.institution.trim() || e.degree.trim()),
    strengthGroups: profile.strengthGroups?.filter((g) => g.items.length > 0),
    writing_rules: profile.writing_rules?.filter((r) => r.trim()),
  };
}
