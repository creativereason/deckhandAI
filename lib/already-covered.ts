// Is something already saved, perhaps in other words? A tick is not enough to save a repeat, so both
// the import's review screen and its save step ask here. Pure, and costs nothing: it compares words.
import { listingKeys } from "@/lib/listing-match";

/** "wording" is a sentence or skill, where most of the words matching is enough. A title needs them all. */
export type Kind = "wording" | "title" | "company";

const SHARE: Record<Exclude<Kind, "company">, number> = { wording: 0.5, title: 1 };
const FILLER = new Set("a an and as at by for from in into is it its of on or over so such that the this to use using with".split(" "));
const NEGATIVE = new Set("no not never avoid without dont".split(" "));

interface Words { all: Set<string>; negative: boolean }

function wordsOf(text: string): Words {
  const words = text.toLowerCase().replace(/['\u2019]/g, "").split(/[^\p{L}\p{N}#+]+/u).filter(Boolean);
  const kept = words.filter((w) => !FILLER.has(w) && !NEGATIVE.has(w)).map((w) => (/[^s]s$/.test(w) && w.length > 3 ? w.slice(0, -1) : w));
  // "Sound natural, not formal" is no ban, so only an opening "no" or "never" counts.
  return { all: new Set(kept), negative: NEGATIVE.has(words[0]) };
}

/** Measured from the new item: one that adds a lot to a short saved one is not a repeat. */
function repeats(item: Words, saved: Words, share: number): boolean {
  if (!item.all.size || item.negative !== saved.negative) return false;
  const shared = [...item.all].filter((w) => saved.all.has(w)).length;
  if (shared === item.all.size && shared === saved.all.size) return true;
  // One shared word proves little: "React" is not "React Native".
  return shared >= 2 && shared / item.all.size >= share;
}

const plain = (text: string) => text.trim().toLowerCase();
const companyKey = (name: string) => listingKeys({ company: name, role: "" }).company || plain(name);

/** The saved item that already says this, if there is one. */
export function coveredBy(kind: Kind, item: string, saved: string[]): string | undefined {
  if (kind === "company") return saved.find((s) => companyKey(s) === companyKey(item));
  const words = wordsOf(item);
  return saved.find((s) => plain(s) === plain(item)) ?? saved.find((s) => repeats(words, wordsOf(s), SHARE[kind]));
}

export interface Covered { item: string; by: string }

/** Sorts items into new ones and repeats, of what is saved or of each other. */
export function splitNew(kind: Kind, items: string[], saved: string[]) {
  const added: string[] = [];
  const covered: Covered[] = [];
  for (const item of items) {
    const by = coveredBy(kind, item, [...saved, ...added]);
    if (by === undefined) added.push(item);
    else covered.push({ item, by });
  }
  return { added, covered };
}
