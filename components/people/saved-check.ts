import type { LoadResult } from "@/components/people/contacts-client";
import { contactCompanyKey, matchContact } from "@/lib/contacts";

/** Whether contacts can be added, and whether someone listed is one already. */
export function savedCheck(company: string, loaded: LoadResult | { state: "loading" }) {
  const saved = loaded.state === "ready" ? loaded.contacts : null;
  const companyKey = contactCompanyKey(company);
  const have = ({ name, title, link = "" }: { name: string; title: string; link?: string }) =>
    !!saved && matchContact({ companyKey, name, title, link }, saved) === "same";
  return { canAdd: !!saved, have };
}
