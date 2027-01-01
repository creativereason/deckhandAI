// A company brief, as saved and as shown. Client-safe.

/** Something a source said, with where. `date` is only set when the source's text has it. */
export interface BriefFact {
  value: string;
  sourceUrl: string;
  sourceLabel: string;
  /** YYYY-MM-DD or YYYY-MM. */
  date?: string;
  /** From a site that compiles company data, so it may be a guess. */
  estimate?: boolean;
}

export interface BriefAbout {
  text: string;
  sources: { url: string; label: string }[];
}

/** Counted from the company's public job board, never estimated. */
export interface OpenRoles {
  count: number;
  /** How many are in the same area as the job, when its area is known. */
  inArea?: number;
  area?: string;
  sourceUrl: string;
  sourceLabel: string;
}

/** The parts read from web sources. A missing one was not found, which says nothing either way. */
export interface ResearchedText {
  about: BriefAbout | null;
  stage: BriefFact | null;
  size: BriefFact | null;
  /** A second size, when sources are far apart. */
  otherSize?: BriefFact;
  layoffs: BriefFact | null;
  news: BriefFact[];
}

export interface CompanyBrief extends ResearchedText {
  openRoles: OpenRoles | null;
  /** A careers page a source or the person's settings showed, for when roles can't be counted. */
  careersUrl: string | null;
}

export interface BriefRecord {
  /** The company website the research was limited to. "": none. */
  site: string;
  brief: CompanyBrief;
  researchedAt: string;
}

export type BriefStatus = { available: true; estimateUsd: number | null } | { available: false; reason: string };

export interface BriefReply { brief: BriefRecord | null; status: BriefStatus }

/** `foundNothing`: a refresh came back empty, so `brief` is the earlier one. */
export interface ResearchReply { brief: BriefRecord; costUsd: number | null; saved: boolean; foundNothing?: boolean }

/** No source backed anything up. Open roles don't count: they come from the job board, not the research. */
export const isEmptyBrief = ({ about, stage, size, layoffs, news }: ResearchedText): boolean =>
  !about && !stage && !size && !layoffs && news.length === 0;
