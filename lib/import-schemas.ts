// The body of POST /api/jobs/import. Strict: a caller cannot send a section, id or other field.
import { z } from "zod";

export const MAX_IMPORT_JOBS = 200;

const name = z.string().trim().min(1).max(200);

const ImportJobSchema = z.strictObject({
  company: name,
  role: name,
  url: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2000)]),
  salary: z.string().max(200),
  notes: z.string().max(2000),
  status: z.enum(["applied", "screening", "interview", "offer", "declined"]).optional(),
  date: z.iso.date().optional(),
  /** The person was told this may already be tracked and ticked it anyway. */
  confirmed: z.boolean().optional(),
  /** The person was told this is already tracked and asked to add it anyway. */
  addAnyway: z.boolean().optional(),
});

export type ImportJob = z.infer<typeof ImportJobSchema>;

export const ImportJobsBody = z.strictObject({
  jobs: z.array(ImportJobSchema).min(1).max(MAX_IMPORT_JOBS),
  /** Compare with the tracked jobs and write nothing. */
  preview: z.boolean().optional(),
});
