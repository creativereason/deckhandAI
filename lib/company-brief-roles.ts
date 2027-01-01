// How many roles a company has open, counted from its public job board. No AI and no estimating. Pure
// apart from the board fetcher it is given.
import { BOARD_NAMES, boardFromUrl, type BoardProvider, type BoardRef } from "@/lib/company-boards";
import type { fetchPostings } from "@/lib/company-boards-fetch";
import type { OpenRoles } from "@/lib/company-brief-types";
import { normalizeCompany } from "@/lib/company-history";
import type { AppConfig } from "@/lib/config";
import { areaOf } from "@/lib/people-searches";

const BOARD_PAGES: Record<BoardProvider, string> = {
  greenhouse: "https://boards.greenhouse.io/", lever: "https://jobs.lever.co/", "lever-eu": "https://jobs.eu.lever.co/", ashby: "https://jobs.ashbyhq.com/",
};

interface RolesQuestion { company: string; role: string; jobUrl: string }

/** The careers link saved for this company under Watch companies. */
function watchedLink(config: AppConfig, company: string): string {
  const wanted = normalizeCompany(company);
  const list = Array.isArray(config.search_companies) ? config.search_companies : [];
  const link = list.find((entry) => wanted && normalizeCompany(String(entry?.company ?? "")) === wanted)?.careers_url;
  return typeof link === "string" ? link.trim() : "";
}

async function countRoles(ref: BoardRef, role: string, postings: typeof fetchPostings): Promise<OpenRoles> {
  const open = await postings(ref);
  const area = areaOf(role);
  return {
    count: open.length,
    ...(area && { area: area.name, inArea: open.filter(({ title }) => areaOf(title) === area).length }),
    sourceUrl: BOARD_PAGES[ref.provider] + encodeURIComponent(ref.token),
    sourceLabel: BOARD_NAMES[ref.provider],
  };
}

export async function openRolesFor({ company, role, jobUrl }: RolesQuestion, config: AppConfig, postings: typeof fetchPostings) {
  const watched = watchedLink(config, company);
  const ref = boardFromUrl(jobUrl) ?? boardFromUrl(watched);
  const saved = /^https?:\/\//i.test(watched) && URL.canParse(watched) ? watched : null;
  if (!ref) return { openRoles: null, careersUrl: saved };
  const openRoles = await countRoles(ref, role, postings).catch(() => null);
  return { openRoles, careersUrl: BOARD_PAGES[ref.provider] + encodeURIComponent(ref.token) };
}
