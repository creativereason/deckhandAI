// Checks a saved brief before it is shown: the row is data from outside the app, and its links are clicked.
import { z } from "zod";
import type { BriefRecord } from "@/lib/company-brief-types";

const link = z.string().max(2000).regex(/^https?:\/\/\S+$/i);
const text = z.string().max(1000);
const count = z.number().int().nonnegative();
const Fact = z.object({ value: text, sourceUrl: link, sourceLabel: text, date: text.optional(), estimate: z.boolean().optional() });

const Brief = z.object({
  about: z.object({ text, sources: z.array(z.object({ url: link, label: text })) }).nullable(),
  stage: Fact.nullable(),
  size: Fact.nullable(),
  otherSize: Fact.optional(),
  layoffs: Fact.nullable(),
  news: z.array(Fact),
  openRoles: z.object({ count, inArea: count.optional(), area: text.optional(), sourceUrl: link, sourceLabel: text }).nullable(),
  careersUrl: link.nullable(),
});

const Record = z.object({ site: z.string().max(253), brief: Brief, researchedAt: z.string().max(40) });

/** Null for anything that isn't a whole brief, which is then treated as none saved. */
export const savedBrief = (row: unknown): BriefRecord | null => Record.safeParse(row).data ?? null;
