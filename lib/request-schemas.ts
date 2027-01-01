// What the older routes accept. Unknown fields are ignored or passed through as before; only a wrong
// type is refused.
import { z } from "zod";

const text = z.string();
const optionalText = text.nullish().transform((value) => value ?? undefined);

export const GenerateBody = z.object({
  company: text.min(1),
  role: text.min(1),
  url: optionalText,
  angle: optionalText,
  type: z.enum(["cover-letter", "tailoring-notes"]).default("cover-letter"),
  jdText: optionalText,
});

const PendingRef = z.object({ id: text.optional(), company: text.min(1), role: text.min(1) });

export const DismissBody = PendingRef;
export const ReviewBody = PendingRef.extend({
  action: z.enum(["approve", "reject"]),
  fit: z.enum(["strong", "good", "caution", "weak"]).optional(),
  notes: text.optional(),
  scoreRationale: text.optional(),
});
export type ReviewBody = z.infer<typeof ReviewBody>;

export const ChatBody = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: text })).min(1),
  jobContext: text.default(""),
});

const group = z.looseObject({}).optional();

/** Settings keep fields this version doesn't know, so only the shape of each known group is checked. */
export const ConfigBody = z.looseObject({
  candidate: group,
  preferences: group,
  ai: group,
  export: group,
  scraping: group,
  ai_features: z.record(text, text).optional(),
  websearch_passes: z.record(text, z.unknown()).optional(),
  search_companies: z.array(z.unknown()).optional(),
  daily_search: z.boolean().optional(),
});
