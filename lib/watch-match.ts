// Does this opening fit the person's targets? Plain word and place rules, no AI. Pure.
import type { PreferencesConfig } from "@/lib/config";
import { listingKeys } from "@/lib/listing-match";

export const UNKNOWN_LOCATION_NOTE = "The posting's location couldn't be read. Check it before you apply.";

export interface WatchMatch {
  group: "remote" | "local";
  note: string;
}

interface Opening {
  title: string;
  places: string[];
  remote: boolean;
}

const TOO_JUNIOR = ["intern", "internship", "junior", "apprentice"];
const VAGUE_PLACE = /^(\d+ locations?|multiple locations?|various( locations?)?|hybrid|on-?site|in[- ]office|flexible|unknown|tbd)$/i;

/** The same tidying as duplicate matching, so "Sr." reads as "senior". */
function titleWords(title: string): Set<string> {
  const tidy = listingKeys({ company: "", role: title }).role;
  return new Set(tidy.replace(/\bvice president\b/g, "vp").split(" ").filter(Boolean));
}

function titleFits(title: string, targets: string[]): boolean {
  const have = titleWords(title);
  return targets.some((target) => {
    const want = titleWords(target);
    if (!want.size || TOO_JUNIOR.some((word) => have.has(word) && !want.has(word))) return false;
    return [...want].every((word) => have.has(word));
  });
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function placeMatch(opening: Opening, locations: PreferencesConfig["locations"]): WatchMatch | undefined {
  const { places } = opening;
  const remote = opening.remote || places.some((p) => /\bremote\b/i.test(p));
  if (!locations) return { group: remote ? "remote" : "local", note: "" };
  const wantsRemote = locations.remote !== false;
  if (remote && wantsRemote) return { group: "remote", note: "" };
  const hub = locations.hub_city?.trim();
  const nearHub = hub ? places.some((p) => new RegExp(`\\b${escaped(hub)}\\b`, "i").test(p)) : false;
  if (nearHub) return { group: "local", note: "" };
  if (!remote && places.every((p) => VAGUE_PLACE.test(p))) return { group: "remote", note: UNKNOWN_LOCATION_NOTE };
  // No hub and no remote leaves nothing to compare an office job with.
  return !remote && !hub && !wantsRemote ? { group: "local", note: "" } : undefined;
}

export function matchPosting(opening: Opening, prefs: PreferencesConfig = {}): WatchMatch | undefined {
  return titleFits(opening.title, prefs.titles ?? []) ? placeMatch(opening, prefs.locations) : undefined;
}

export function isAvoided(company: string, prefs: PreferencesConfig | undefined): boolean {
  const name = (value: string) => listingKeys({ company: value, role: "" }).company;
  return (prefs?.avoid_companies ?? []).some((avoided) => name(avoided) === name(company));
}
