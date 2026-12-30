// Client-safe helpers for the warnings about a model that is shutting down.
// Dates are YYYY-MM-DD strings, compared as calendar days so the clock's time zone doesn't matter.
import catalog from "@/lib/ai-models.json";
import { modelsFor, type Retirement } from "@/lib/ai-models";

/** The notice comes back this many days before the shutdown, even if it was dismissed. */
export const REMIND_WINDOW_DAYS = 7;

const DAY_MS = 86_400_000;
const dismissalKey = (model: string) => `model-shutdown-dismissed:${model}`;

export const todayIso = (): string => new Date().toISOString().slice(0, 10);

/** Whole calendar days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

/** "January 14", with the year when it is not the year of `today`. */
export function dateInWords(iso: string, today: string): string {
  const options: Intl.DateTimeFormatOptions = { month: "long", day: "numeric", timeZone: "UTC" };
  if (iso.slice(0, 4) !== today.slice(0, 4)) options.year = "numeric";
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", options);
}

/** The catalog label for a model, or its id when the catalog doesn't list it. */
export function modelName(id: string): string {
  for (const provider of Object.keys(catalog.providers)) {
    const found = modelsFor(provider).find((m) => m.id === id);
    if (found) return found.label;
  }
  return id;
}

/** The notice can be put off until the last REMIND_WINDOW_DAYS before the date, and never after that. */
export function canDismiss(retirement: Retirement, today: string): boolean {
  return daysBetween(today, retirement.on) > REMIND_WINDOW_DAYS;
}

// Storage can be blocked (private mode); a blocked store just means the notice can't be dismissed.
export function readDismissed(model: string): boolean {
  try {
    return localStorage.getItem(dismissalKey(model)) !== null;
  } catch {
    return false;
  }
}

export function rememberDismissed(model: string): void {
  try {
    localStorage.setItem(dismissalKey(model), todayIso());
  } catch {
    // Private mode: the notice will show again on the next visit.
  }
}
