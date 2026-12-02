// The guard on adding by hand or through the assistant: the same company, role and URL is
// the same listing. A different URL is a different opening, so two roles with one title
// can both be tracked (each has its own id). Agents have a stricter rule of their own.
import type { JobSection, JobsData } from "@/lib/jobs";
import { SECTIONS } from "@/lib/jobs-mapping";

export interface Listing {
  company: string;
  role: string;
  url?: string;
}

const listingKey = ({ company, role, url }: Listing) =>
  JSON.stringify([company.trim().toLowerCase(), role.trim().toLowerCase(), (url ?? "").trim()]);

export function findSameListing(board: JobsData, candidate: Listing): { id?: string; section: JobSection } | undefined {
  const wanted = listingKey(candidate);
  for (const section of SECTIONS) {
    const hit = board[section].find((job) => listingKey(job) === wanted);
    if (hit) return { id: hit.id, section };
  }
  return undefined;
}
