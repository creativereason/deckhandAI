"use client";
import { SearchCompanies, useSearchSettings } from "@/components/settings/SearchCompanies";

/** The companies Find jobs searches by name. `onSaved` lets the page refresh the searches it shows. */
export default function TargetCompanies({ onSaved }: { onSaved?: () => void }) {
  const { loading, companies, saving, save } = useSearchSettings();
  if (loading) return null;
  const saveAndTell: typeof save = async (next, done) => {
    const ok = await save(next, done);
    if (ok) onSaved?.();
    return ok;
  };
  return <SearchCompanies companies={companies} saving={saving} save={saveAndTell} />;
}
