import { isIP } from "node:net";
import { safeFetchText, type SafeFetchDeps } from "@/lib/safe-fetch";

const THIRD_PARTY_BOARDS = [
  "greenhouse.io", "lever.co", "workday.com", "myworkdayjobs.com",
  "icims.com", "taleo.net", "successfactors.com", "jobvite.com",
  "smartrecruiters.com", "brassring.com", "bamboohr.com", "recruitee.com",
  "ashbyhq.com", "rippling.com", "applytojob.com", "linkedin.com",
  "indeed.com", "glassdoor.com", "ziprecruiter.com",
];

// The link can come from a bot or a search, so it is only ever fetched through safeFetchText.
// A refused address throws, and is read like any other failure: an empty page.
async function fetchPageText(url: string, timeoutMs: number, network?: SafeFetchDeps): Promise<string> {
  try {
    const res = await safeFetchText(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; deckhandAI/1.0)" }, timeoutMs, maxBytes: 3_000_000 }, network);
    if (!res.ok) return "";
    return res.text
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  } catch {
    return "";
  }
}

function homepageFromJdUrl(jdUrl: string): string | null {
  try {
    const { hostname, protocol } = new URL(jdUrl);
    // An address has no site to strip down to: "10.0.0.5" would become "0.5".
    if (isIP(hostname.replace(/^\[|\]$/g, ""))) return null;
    if (THIRD_PARTY_BOARDS.some((b) => hostname.endsWith(b))) return null;
    const parts = hostname.split(".");
    // Strip subdomains like jobs., careers., apply., etc.
    const root = parts.length > 2 ? parts.slice(-2).join(".") : hostname;
    return `${protocol}//${root}`;
  } catch {
    return null;
  }
}

function homepageFromCompanyName(company: string): string {
  const slug = company.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return `https://www.${slug}.com`;
}

/**
 * Fetches job description text from a URL.
 * Falls back to the company homepage if the JD page is empty, gated, or fails.
 * Returns an empty string if both attempts yield nothing.
 * `network` is for tests; production uses the address-checked default.
 */
export async function fetchJdText(url: string, company?: string, network?: SafeFetchDeps): Promise<string> {
  const jd = await fetchPageText(url, 10000, network);
  if (jd.length > 300) return jd.slice(0, 8000);

  // JD page came back thin or empty — try to get company context instead
  const homepage = homepageFromJdUrl(url) ?? (company ? homepageFromCompanyName(company) : null);
  if (!homepage) return "";
  const companyText = await fetchPageText(homepage, 8000, network);
  if (companyText.length > 300) {
    return `[Job description unavailable — company website context below]\n\n${companyText.slice(0, 4000)}`;
  }

  return "";
}
