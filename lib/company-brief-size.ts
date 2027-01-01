// Which company size to show when sources differ. Pure.
import type { BriefFact } from "@/lib/company-brief-types";
import { isDataSite } from "@/lib/company-sources";

/** Sizes further apart than this are both shown. */
const FAR_APART = 1.5;

/** The count in "About 1,200 employees", "1.2K people" or "5001-10000 employees" (its low end). */
function headcount(value: string): number {
  const [, digits = "", thousand] = /(\d[\d,]*(?:\.\d+)?)\s?(k\b)?/i.exec(value) ?? [];
  return Number(digits.replace(/,/g, "")) * (thousand ? 1000 : 1);
}

const farApart = (a: BriefFact, b: BriefFact): boolean => {
  const [low, high] = [headcount(a.value), headcount(b.value)].sort((x, y) => x - y);
  return low > 0 && high / low > FAR_APART;
};

/** The company's own count is enough. Otherwise a reported one comes before an estimate, and a very different one is shown too. */
export function chosenSizes(sizes: BriefFact[], isOwn: (url: string) => boolean): { size: BriefFact | null; otherSize?: BriefFact } {
  const own = sizes.find(({ sourceUrl }) => isOwn(sourceUrl));
  if (own) return { size: own };
  const labelled = sizes.map((size) => (isDataSite(size.sourceUrl) ? { ...size, estimate: true } : size));
  const [size = null, ...others] = labelled.sort((a, b) => Number(a.estimate ?? false) - Number(b.estimate ?? false));
  const otherSize = size ? others.find((other) => farApart(size, other)) : undefined;
  return { size, ...(otherSize && { otherSize }) };
}
