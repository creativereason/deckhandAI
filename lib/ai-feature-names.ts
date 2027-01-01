// What each switchable AI feature is called on screen and in refusals. Client-safe.
import type { SwitchableFeature } from "@/lib/ai-features";

export const FEATURE_LABELS: Record<SwitchableFeature, string> = {
  score: "Job scoring",
  summary: "Job summaries",
  "find-jobs": "Find jobs",
  chat: "Ask Deckhand",
  "tailor-resume": "Resume tailoring",
  "cover-letter": "Cover letters",
  "evaluate-link": "Job link evaluation",
  "resume-import": "Resume import",
  "contact-message": "Messages to contacts",
  "find-people": "Find people",
  "company-brief": "Company briefs",
};

const WHERE = "AI & bots > Usage and cost";

export const offMessage = (feature: SwitchableFeature) => `${FEATURE_LABELS[feature]} is turned off. Turn it on in ${WHERE}.`;
