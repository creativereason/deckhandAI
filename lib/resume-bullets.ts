// How many bullets each role gets on a resume. The profile can hold many more: a resume shows the
// ones that fit the job. Pure, and shared by the tailoring prompt and both exports.
import type { ExperienceEntry } from "@/lib/profile";

export interface BulletRange { min: number; max: number }

const CURRENT: BulletRange = { min: 4, max: 5 };
const PAST: BulletRange = { min: 2, max: 3 };
const LONG_AGO: BulletRange = { min: 1, max: 2 };
const LONG_AGO_YEARS = 10;

type Dated = Pick<ExperienceEntry, "start" | "end" | "bullets">;
export interface PickedRole { company: string; role: string; bullets: string[] }

/** Still there. With no start date either, the end is unknown rather than "present". */
const isCurrent = (role: Dated) => !role.end && !!role.start;

/** Between jobs, the role that ended last stands in for the current one. */
function mainRoles(experience: Dated[]): Dated[] {
  const current = experience.filter(isCurrent);
  if (current.length) return current;
  const ended = experience.filter((role) => role.end);
  return ended.sort((a, b) => (b.end ?? "").localeCompare(a.end ?? "")).slice(0, 1);
}

export function bulletRanges(experience: Dated[], now = new Date()): BulletRange[] {
  const main = mainRoles(experience);
  const cutoff = `${now.getUTCFullYear() - LONG_AGO_YEARS}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  return experience.map((role) => {
    const { min, max } = main.includes(role) ? CURRENT : role.end && role.end < cutoff ? LONG_AGO : PAST;
    const have = role.bullets.length;
    return { min: Math.min(min, have), max: Math.min(max, have) };
  });
}

/** Without tailoring there is nothing to judge relevance by, so the first saved bullets are used. */
export function defaultBullets(experience: Dated[], now?: Date): string[][] {
  const ranges = bulletRanges(experience, now);
  return experience.map((role, i) => role.bullets.slice(0, ranges[i].max));
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Holds the AI to the limits: every saved role once, in the profile's order, and none it made up. */
export function fitToRanges(picked: PickedRole[], experience: ExperienceEntry[], now?: Date): PickedRole[] {
  const ranges = bulletRanges(experience, now);
  const defaults = defaultBullets(experience, now);
  return experience.map(({ company, role }, i) => {
    const found = picked.find((p) => sameName(p.company, company) && sameName(p.role, role));
    const bullets = found?.bullets?.length ? found.bullets.slice(0, ranges[i].max) : defaults[i];
    return { company, role, bullets };
  });
}
