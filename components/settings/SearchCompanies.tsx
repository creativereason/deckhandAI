"use client";
// Settings > Search: the optional companies Find jobs searches by name, each kept on its careers
// page when one is given. Adds and removes save to config at once, like the scrape targets.
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { EmptyState } from "@/components/ui/states";
import { SettingsSection } from "@/components/settings/SettingsSection";
import type { AiConfig, AppConfig, SearchCompanyConfig } from "@/lib/config";
import { careersDomain, COMPANIES_PER_RUN } from "@/lib/job-search-queries";
import type { SearchSource } from "@/lib/search-source";

const BLANK = { company: "", careers_url: "" };

async function putConfig(config: AppConfig): Promise<void> {
  const res = await fetch("/api/config", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(config) });
  if (!res.ok) throw new Error(await res.text());
}

async function trySave(run: () => Promise<void>, done: string): Promise<boolean> {
  try {
    await run();
    toast.success(done);
    return true;
  } catch (err) {
    toast.error(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

/** The parts of config this page edits. Each change saves at once and shows only if it was saved. */
export function useSearchSettings() {
  const [config, setConfig] = useState<(AppConfig & { ai_effective?: AiConfig }) | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    fetch("/api/config").then((r) => r.json()).then((data: AppConfig) => setConfig(data))
      .catch(() => { toast.error("Failed to load config"); setConfig({}); });
  }, []);
  async function update(patch: Partial<AppConfig>, done: string): Promise<boolean> {
    setSaving(true);
    const updated = { ...config, ...patch };
    const ok = await trySave(() => putConfig(updated), done);
    if (ok) setConfig(updated);
    setSaving(false);
    return ok;
  }
  return {
    loading: config === null,
    saving,
    provider: config?.ai_effective?.provider,
    preferredSource: config?.search_source,
    saveSource: (source: SearchSource) => update({ search_source: source }, "Search service saved"),
    companies: config?.search_companies ?? [],
    save: (next: SearchCompanyConfig[], done: string) => update({ search_companies: next }, done),
  };
}

function CompanyRows({ companies, saving, onRemove }: { companies: SearchCompanyConfig[]; saving: boolean; onRemove: (i: number) => void }) {
  return (
    <ListGroup>
      {companies.map((c, i) => (
        <ListRow
          key={`${c.company}-${i}`}
          title={c.company}
          actions={<Button onClick={() => onRemove(i)} disabled={saving} variant="ghost" size="sm" aria-label={`Remove ${c.company}`}>Remove</Button>}
        >
          <p className="text-xs text-muted-foreground">{careersDomain(c.careers_url) ? `Searches ${careersDomain(c.careers_url)}` : "Searches the whole web for this company"}</p>
        </ListRow>
      ))}
    </ListGroup>
  );
}

function AddCompanyForm({ saving, onCancel, onAdd }: { saving: boolean; onCancel: () => void; onAdd: (entry: SearchCompanyConfig) => void }) {
  const [draft, setDraft] = useState(BLANK);
  return (
    <Card variant="muted" className="gap-4">
      <h3 className="text-base font-semibold">New company</h3>
      <Field label="Company" required>{(f) => <Input {...f} placeholder="Acme Corp" value={draft.company} onChange={(e) => setDraft({ ...draft, company: e.target.value })} />}</Field>
      <Field label="Careers page" optional hint="The page that lists their openings. Find jobs stays on that site.">
        {(f) => <Input {...f} placeholder="https://careers.acme.com" value={draft.careers_url} onChange={(e) => setDraft({ ...draft, careers_url: e.target.value })} />}
      </Field>
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel} variant="ghost">Cancel</Button>
        <Button onClick={() => onAdd(draft)} loading={saving}>Add company</Button>
      </div>
    </Card>
  );
}

function cleanEntry(entry: SearchCompanyConfig): SearchCompanyConfig {
  const careers = entry.careers_url?.trim();
  return { company: entry.company?.trim(), ...(careers ? { careers_url: careers } : {}) };
}

export function SearchCompanies({ companies, saving, save }: Pick<ReturnType<typeof useSearchSettings>, "companies" | "saving" | "save">) {
  const [adding, setAdding] = useState(false);
  async function add(entry: SearchCompanyConfig) {
    const clean = cleanEntry(entry);
    if (!clean.company) { toast.error("Add the company's name"); return; }
    if (await save([...companies, clean], `Added ${clean.company}`)) setAdding(false);
  }
  const remove = (i: number) => void save(companies.filter((_, j) => j !== i), `Removed ${companies[i].company}`);
  return (
    <SettingsSection
      title="Target companies"
      description={`Optional. Find jobs searches each company for your target titles, up to ${COMPANIES_PER_RUN} companies a run. A longer list picks up where the last day's run stopped.`}
      actions={<Button onClick={() => setAdding(true)} variant="outline" size="sm"><Plus aria-hidden />Add company</Button>}
    >
      {companies.length === 0 && !adding && (
        <Card variant="muted" padding="none"><EmptyState compact title="No companies yet" description="Find jobs searches by your target titles. Add companies to search their careers sites too." /></Card>
      )}
      {companies.length > 0 && <CompanyRows companies={companies} saving={saving} onRemove={remove} />}
      {adding && <AddCompanyForm saving={saving} onCancel={() => setAdding(false)} onAdd={add} />}
    </SettingsSection>
  );
}
