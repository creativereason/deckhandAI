// Server-only: which LinkedIn company the person said each company is. Kept beside contacts: the
// company_links table on Supabase, or data/company-links.json in a GitHub data repo.
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkContactsError } from "@/lib/contacts-store";
import { dataBackend } from "@/lib/data-backend";
import { readDataFile, writeDataFile } from "@/lib/data-store";
import type { LinkedInCompany } from "@/lib/linkedin-company";
import { queuedFile, type FileIo } from "@/lib/queued-file";
import { getSupabase } from "@/lib/supabase";

export interface CompanyLinkStore {
  get(companyKey: string): Promise<LinkedInCompany | null>;
  set(companyKey: string, linkedIn: LinkedInCompany): Promise<void>;
  remove(companyKey: string): Promise<void>;
}

type Links = Record<string, LinkedInCompany>;

export function fileCompanyLinkStore(io: FileIo): CompanyLinkStore {
  const inTurn = queuedFile<Links>(io, {});
  const write = (links: [string, LinkedInCompany][]) => io.write(JSON.stringify(Object.fromEntries(links), null, 2));
  const others = (links: Links, key: string) => Object.entries(links).filter(([other]) => other !== key);
  return {
    get: (key) => inTurn((links) => (Object.hasOwn(links, key) ? links[key] : null)),
    set: (key, linkedIn) => inTurn((links) => write([...others(links, key), [key, linkedIn]])),
    remove: (key) => inTurn((links) => (Object.hasOwn(links, key) ? write(others(links, key)) : undefined)),
  };
}

export function memoryCompanyLinkStore(): CompanyLinkStore {
  let content = "{}";
  return fileCompanyLinkStore({ read: async () => content, write: async (next) => void (content = next) });
}

const TABLE = "company_links";

export function supabaseCompanyLinkStore(client: SupabaseClient): CompanyLinkStore {
  return {
    async get(key) {
      const { data, error } = await client.from(TABLE).select("linkedin").eq("company_key", key).maybeSingle();
      checkContactsError(error);
      return (data?.linkedin as string | undefined) ?? null;
    },
    async set(key, linkedIn) {
      const { error } = await client.from(TABLE).upsert({ company_key: key, linkedin: linkedIn }, { onConflict: "company_key" });
      checkContactsError(error);
    },
    async remove(key) {
      const { error } = await client.from(TABLE).delete().eq("company_key", key);
      checkContactsError(error);
    },
  };
}

const PATH = "data/company-links.json";

const githubStore = fileCompanyLinkStore({
  read: () => readDataFile(PATH),
  write: (content) => writeDataFile(PATH, content, "Update company links"),
});

export function companyLinkStore(): CompanyLinkStore {
  return dataBackend() === "supabase" ? supabaseCompanyLinkStore(getSupabase()) : githubStore;
}
