"use client";
import { useEffect, useState } from "react";
import { loadCompanyLink, removeCompanyLink, saveCompanyLink, type LinkResult } from "@/components/people/contacts-client";

export interface CompanyLinkState {
  /** null: not saved yet. undefined: still loading, or can't be saved here. */
  linkedIn: string | null | undefined;
  /** Each answers with what went wrong, or null when it worked. */
  save(link: string): Promise<string | null>;
  remove(): Promise<string | null>;
}

export function useCompanyLink(company: string): CompanyLinkState {
  const [linkedIn, setLinkedIn] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    loadCompanyLink(company).then((found) => { if (active) setLinkedIn(found); });
    return () => { active = false; };
  }, [company]);
  const settle = (result: LinkResult) => {
    if ("error" in result) return result.error;
    setLinkedIn(result.linkedIn);
    return null;
  };
  return {
    linkedIn,
    save: async (link) => settle(await saveCompanyLink(company, link)),
    remove: async () => settle(await removeCompanyLink(company)),
  };
}
