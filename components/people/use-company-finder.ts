"use client";
import { useState } from "react";
import { findCompanyPages } from "@/components/people/contacts-client";
import type { CompanyCandidate } from "@/lib/find-linkedin-company";

export type Finder =
  | { state: "idle" }
  | { state: "searching" }
  | { state: "found"; candidates: CompanyCandidate[] }
  | { state: "failed"; message: string };

/** Each search is billed, so it runs only when asked and an answer is kept while the page is open. */
export function useCompanyFinder(company: string) {
  const [finder, setFinder] = useState<Finder>({ state: "idle" });
  async function search() {
    if (finder.state === "searching" || finder.state === "found") return;
    setFinder({ state: "searching" });
    const result = await findCompanyPages(company);
    setFinder("error" in result ? { state: "failed", message: result.error } : { state: "found", candidates: result.candidates });
  }
  return { finder, search };
}
