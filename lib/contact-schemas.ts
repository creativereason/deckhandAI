// The bodies /api/contacts accepts. Strict: an unknown field is refused, and links must be http(s).
import { z } from "zod";
import { normalizePersonName } from "@/lib/contacts";

const text = (max: number) => z.string().trim().max(max);
const link = text(2000).refine((value) => value === "" || /^https?:\/\/\S+$/i.test(value), "must start with http:// or https://");
const name = text(200).refine((value) => normalizePersonName(value) !== "", "is required");
const id = z.string().min(1).max(100);
const day = z.iso.date().nullable();

/** A city or area as people write it. It goes into a web search, so nothing that reads as a search command. */
const placeName = text(100).regex(/^[\p{L}\p{M}\s.,'’()/-]*$/u, "must be a place name");

export const CompanyName = text(200).min(1);

export const PostContactBody = z.strictObject({
  company: CompanyName,
  name,
  title: text(200).default(""),
  link: link.default(""),
  note: text(2000).default(""),
  reason: text(300).default(""),
  sourceUrl: link.default(""),
  sourceLabel: text(200).default(""),
  origin: z.enum(["you", "posting", "search"]).default("you"),
  jobId: id.nullable().default(null),
  messagedOn: day.default(null),
  /** When a removed contact is put back, the day it was first added. */
  addedAt: z.iso.datetime({ offset: true }).optional(),
  differentPerson: z.boolean().default(false),
});

export const PatchContactBody = z.strictObject({
  id,
  name: name.optional(),
  title: text(200).optional(),
  link: link.optional(),
  note: text(2000).optional(),
  messagedOn: day.optional(),
});

export const CompanyLinkBody = z.strictObject({ company: CompanyName, link: text(2000).min(1) });
export const FindCompanyLinkBody = z.strictObject({ company: CompanyName });
export const FindPeopleBody = z.strictObject({ jobId: id, site: text(500).optional(), near: placeName.optional() });
export const DeleteCompanyLinkBody = z.strictObject({ company: CompanyName });
export const CompanyBriefBody = z.strictObject({ jobId: id, site: text(500).optional() });

export const DeleteContactBody = z.strictObject({ id });

const DraftPerson = z.strictObject({ name, title: text(200).default(""), reason: text(300).default("") });

export const DraftBody = z
  .strictObject({ jobId: id, contactId: id.optional(), person: DraftPerson.optional() })
  .refine((body) => !body.contactId !== !body.person, "needs either contactId or person");
