// Which website a brief is about, so a company with a similar name isn't mistaken for this one. Pure.
import { companySite } from "@/lib/web-research";

// Job boards, applicant systems and listing sites. A job link on one says nothing about the company's site.
const NOT_THEIRS = [
  "greenhouse.io", "lever.co", "ashbyhq.com", "myworkdayjobs.com", "myworkdaysite.com", "workday.com", "icims.com",
  "smartrecruiters.com", "jobvite.com", "workable.com", "breezy.hr", "bamboohr.com", "recruitee.com", "teamtailor.com",
  "applytojob.com", "jazz.co", "taleo.net", "successfactors.com", "successfactors.eu", "oraclecloud.com", "paylocity.com",
  "paycomonline.net", "ultipro.com", "ukg.com", "adp.com", "rippling.com", "dayforcehcm.com", "eightfold.ai", "phenom.com",
  "avature.net", "personio.com", "personio.de", "pinpointhq.com", "gem.com", "linkedin.com", "indeed.com",
  "glassdoor.com", "ziprecruiter.com", "monster.com", "dice.com", "builtin.com", "wellfound.com", "angel.co",
  "ycombinator.com", "workatastartup.com", "remoteok.com", "remotive.com", "weworkremotely.com", "himalayas.app",
  "simplyhired.com", "talent.com", "jooble.org", "adzuna.com", "careerbuilder.com", "lensa.com", "otta.com",
  "welcometothejungle.com", "themuse.com", "idealist.org", "usajobs.gov", "google.com", "notion.site", "notion.so",
];

const isListingHost = (host: string) => NOT_THEIRS.some((other) => host === other || host.endsWith(`.${other}`));

const ownSiteOf = (jobUrl: string): string | null => {
  const host = /^https?:\/\//i.test(jobUrl.trim()) ? companySite(jobUrl) : null;
  return host && !isListingHost(host) ? host.replace(/^(?:careers?|jobs|apply|join|work)\.(?=.+\.)/, "") : null;
};

/** The website the person gave, else the job link's own domain, else none. */
export const anchorSite = ({ site, jobUrl }: { site: string | null; jobUrl: string }): string | null => site ?? ownSiteOf(jobUrl);
