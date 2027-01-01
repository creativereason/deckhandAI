// Server-only: one researched brief per company, shared by all its jobs. Supabase has the
// company_briefs table; a GitHub data repo keeps data/company-briefs.json.
import type { SupabaseClient } from "@supabase/supabase-js";
import { savedBrief } from "@/lib/company-brief-schema";
import type { BriefRecord } from "@/lib/company-brief-types";
import { MISSING_TABLE } from "@/lib/contacts-store";
import { dataBackend } from "@/lib/data-backend";
import { readDataFile, writeDataFile } from "@/lib/data-store";
import { queuedFile, type FileIo } from "@/lib/queued-file";
import { getSupabase } from "@/lib/supabase";

export type { BriefRecord } from "@/lib/company-brief-types";

export interface CompanyBriefStore {
  get(companyKey: string): Promise<BriefRecord | null>;
  set(companyKey: string, record: BriefRecord): Promise<void>;
}

export class BriefsNotSetUpError extends Error {
  constructor() { super("Company briefs aren't set up yet. Apply the company brief database update, then reload."); }
}

type Briefs = Record<string, unknown>;

export function fileCompanyBriefStore(io: FileIo): CompanyBriefStore {
  const inTurn = queuedFile<Briefs>(io, {});
  return {
    get: (key) => inTurn((briefs) => (Object.hasOwn(briefs, key) ? savedBrief(briefs[key]) : null)),
    set: (key, record) => inTurn((briefs) => io.write(JSON.stringify({ ...briefs, [key]: record }, null, 2))),
  };
}

export function memoryCompanyBriefStore(): CompanyBriefStore {
  let content = "{}";
  return fileCompanyBriefStore({ read: async () => content, write: async (next) => void (content = next) });
}

const TABLE = "company_briefs";

function check(error: { code?: string; message: string } | null): void {
  if (!error) return;
  if (MISSING_TABLE.has(error.code ?? "")) throw new BriefsNotSetUpError();
  throw new Error(`Couldn't use company briefs: ${error.message}`);
}

export function supabaseCompanyBriefStore(client: SupabaseClient): CompanyBriefStore {
  return {
    async get(key) {
      const { data, error } = await client.from(TABLE).select("site, brief, researched_at").eq("company_key", key).maybeSingle();
      check(error);
      return data ? savedBrief({ site: data.site, brief: data.brief, researchedAt: data.researched_at }) : null;
    },
    async set(key, { site, brief, researchedAt }) {
      const { error } = await client.from(TABLE).upsert({ company_key: key, site, brief, researched_at: researchedAt }, { onConflict: "company_key" });
      check(error);
    },
  };
}

const PATH = "data/company-briefs.json";

const githubStore = fileCompanyBriefStore({
  read: () => readDataFile(PATH),
  write: (content) => writeDataFile(PATH, content, "Update company briefs"),
});

export function companyBriefStore(): CompanyBriefStore {
  return dataBackend() === "supabase" ? supabaseCompanyBriefStore(getSupabase()) : githubStore;
}
