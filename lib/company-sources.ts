// What Deckhand does with well-known company sites. Checked January 2027. Pure.

// Sites that compile company data. Their sizes are often estimates.
const DATA_SITES = [
  "zoominfo.com", "rocketreach.co", "crunchbase.com", "growjo.com", "owler.com", "dnb.com", "pitchbook.com", "cbinsights.com",
  "tracxn.com", "getlatka.com", "comparably.com", "glassdoor.com", "zippia.com", "builtin.com", "leadiq.com", "apollo.io",
  "datanyze.com", "indeed.com", "linkedin.com", "signalhire.com", "lusha.com", "6sense.com", "contactout.com",
];

// These block apps, or their terms don't allow automated reading. What a search says about them may still be used.
const NOT_READ = [
  "zoominfo.com", "crunchbase.com", "growjo.com", "owler.com", "dnb.com", "pitchbook.com", "tracxn.com", "getlatka.com",
  "comparably.com", "glassdoor.com", "zippia.com", "builtin.com", "linkedin.com", "bloomberg.com", "reuters.com", "forbes.com",
  "fortune.com", "stockanalysis.com", "ycombinator.com", "prnewswire.com", "techcrunch.com",
];

// Its counts are plainly wrong: 5 employees for a company with thousands.
const NOT_TRUSTED = ["craft.co"];

const isOn = (url: string, sites: string[]): boolean => {
  const host = URL.canParse(url) ? new URL(url).hostname : "";
  return sites.some((site) => host === site || host.endsWith(`.${site}`));
};

export const isDataSite = (url: string) => isOn(url, DATA_SITES);
export const mayRead = (url: string) => !isOn(url, [...NOT_READ, ...NOT_TRUSTED]);
export const isTrusted = (url: string) => !isOn(url, NOT_TRUSTED);
