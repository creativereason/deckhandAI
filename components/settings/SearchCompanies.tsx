"use client";
// The companies to watch. One whose link names a public job board is checked there with no AI;
// the rest are searched by name on the web. Changes save to config at once.
import { useEffect, useState } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { AlertTriangle, Check, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { EmptyState } from "@/components/ui/states";
import { Notice, SettingsSection } from "@/components/settings/SettingsSection";
import type { AiConfig, AppConfig, SearchCompanyConfig } from "@/lib/config";
import { patchConfig } from "@/lib/config-client";
import { BOARD_NAMES, boardFromUrl } from "@/lib/company-boards";
import type { SearchSource } from "@/lib/search-source";
import { WATCH_ERRORS, type WatchList, type WatchRow } from "@/lib/watch-companies";

const BLANK = { company: "", careers_url: "" };
const BOARD_EXAMPLES = "Greenhouse, Lever and Ashby links are checked with no AI. Paste a link from job-boards.greenhouse.io, jobs.lever.co or jobs.ashbyhq.com.";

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

/** The parts of config that search settings edit. Each change saves at once and shows only if it was saved. */
export function useSearchSettings() {
  const [config, setConfig] = useState<(AppConfig & { ai_effective?: AiConfig }) | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    // A failed load must never look like an empty list: the next save would replace the real one.
    fetch("/api/config").then((r) => (r.ok ? r.json() : Promise.reject(new Error()))).then((data: AppConfig) => setConfig(data))
      .catch(() => setFailed(true));
  }, []);
  async function update(patch: Partial<AppConfig>, done: string): Promise<boolean> {
    setSaving(true);
    const ok = await trySave(() => patchConfig(patch), done);
    if (ok) setConfig((prev) => ({ ...prev, ...patch }));
    setSaving(false);
    return ok;
  }
  return {
    loading: config === null && !failed,
    failed,
    saving,
    provider: config?.ai_effective?.provider,
    preferredSource: config?.search_source,
    saveSource: (source: SearchSource) => update({ search_source: source }, "Search service saved"),
    companies: config?.search_companies ?? [],
    save: (next: SearchCompanyConfig[], done: string) => update({ search_companies: next }, done),
  };
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** The line under a company's name: what was checked, or why it can't be. */
function RowDetail({ entry, row }: { entry: SearchCompanyConfig; row?: WatchRow }) {
  const board = boardFromUrl(entry.careers_url);
  if (row?.avoided) return <p className="text-xs text-muted-foreground">On your avoid list, so it isn&apos;t checked.</p>;
  if (!board) return <p className="text-xs text-muted-foreground">No job board found, so Find jobs searches the web for this company.</p>;
  if (row?.error) return <p className="flex items-center gap-2 text-xs text-destructive"><AlertTriangle aria-hidden className="size-4 shrink-0" />{WATCH_ERRORS[row.error]}</p>;
  return <p className="text-xs text-muted-foreground">{row?.checkedAt ? `Last checked ${when(row.checkedAt)}` : "Not checked yet"}</p>;
}

function boardSummary(entry: SearchCompanyConfig, row?: WatchRow): string | undefined {
  const board = boardFromUrl(entry.careers_url);
  if (!board) return undefined;
  const open = row?.openRoles;
  return open === undefined ? BOARD_NAMES[board.provider] : `${BOARD_NAMES[board.provider]}, ${open} open ${open === 1 ? "role" : "roles"}`;
}

function Matches({ row }: { row?: WatchRow }) {
  if (row?.matches === undefined || row.error || row.avoided) return null;
  if (!row.matches) return <span>No matches</span>;
  return <Badge variant="success"><Check aria-hidden />{row.matches} {row.matches === 1 ? "match" : "matches"}</Badge>;
}

function BoardLinkForm({ company, saving, onCancel, onSave }: { company: string; saving: boolean; onCancel: () => void; onSave: (link: string) => void }) {
  const [link, setLink] = useState("");
  const [error, setError] = useState<string>();
  const submit = () => (boardFromUrl(link) ? onSave(link.trim()) : setError(`That isn't a job board link. ${BOARD_EXAMPLES}`));
  return (
    <div className="flex flex-col gap-2 pt-2">
      <Field label={`Job board link for ${company}`} hint={BOARD_EXAMPLES} error={error}>
        {(f) => <Input {...f} placeholder="https://jobs.lever.co/acme" value={link} onChange={(e) => setLink(e.target.value)} />}
      </Field>
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel} variant="ghost" size="sm">Cancel</Button>
        <Button onClick={submit} loading={saving} size="sm">Save link</Button>
      </div>
    </div>
  );
}

type RowProps = { entry: SearchCompanyConfig; row?: WatchRow; saving: boolean; onRemove: () => void; onLink: (link: string) => Promise<boolean> };

function CompanyRow({ entry, row, saving, onRemove, onLink }: RowProps) {
  const [pasting, setPasting] = useState(false);
  const needsLink = !boardFromUrl(entry.careers_url) || row?.error === "not-found";
  async function save(link: string) {
    if (await onLink(link)) setPasting(false);
  }
  return (
    <ListRow
      title={entry.company}
      meta={boardSummary(entry, row)}
      trailing={<Matches row={row} />}
      actions={<Button onClick={onRemove} disabled={saving} variant="ghost" size="icon-sm" aria-label={`Stop watching ${entry.company}`}><Trash2 aria-hidden /></Button>}
    >
      <RowDetail entry={entry} row={row} />
      {needsLink && !pasting && <div><Button onClick={() => setPasting(true)} variant="link" size="sm" aria-label={`Add board link for ${entry.company}`}>Add board link</Button></div>}
      {pasting && <BoardLinkForm company={entry.company ?? ""} saving={saving} onCancel={() => setPasting(false)} onSave={save} />}
    </ListRow>
  );
}

function AddCompanyForm({ saving, onCancel, onAdd }: { saving: boolean; onCancel: () => void; onAdd: (entry: SearchCompanyConfig) => void }) {
  const [draft, setDraft] = useState(BLANK);
  return (
    <Card variant="muted" className="gap-4">
      <h3 className="text-base font-semibold">New company</h3>
      <Field label="Company" required>{(f) => <Input {...f} placeholder="Acme Corp" value={draft.company} onChange={(e) => setDraft({ ...draft, company: e.target.value })} />}</Field>
      <Field label="Job board or careers link" optional hint={BOARD_EXAMPLES}>
        {(f) => <Input {...f} placeholder="https://jobs.lever.co/acme" value={draft.careers_url} onChange={(e) => setDraft({ ...draft, careers_url: e.target.value })} />}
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

type Settings = Pick<ReturnType<typeof useSearchSettings>, "companies" | "saving" | "save">;
type ListProps = Settings & { list: WatchList | null; checking: boolean; onCheck: () => void };

function rowFor(list: WatchList | null, entry: SearchCompanyConfig): WatchRow | undefined {
  return list?.companies.find((row) => row.company === entry.company?.trim() && row.careersUrl === (entry.careers_url?.trim() ?? ""));
}

export function WatchCompanyList({ companies, saving, save, list, checking, onCheck }: ListProps) {
  const [adding, setAdding] = useState(false);
  async function add(entry: SearchCompanyConfig) {
    const clean = cleanEntry(entry);
    if (!clean.company) { toast.error("Add the company's name"); return; }
    if (await save([...companies, clean], `Added ${clean.company}`)) setAdding(false);
  }
  const remove = (i: number) => void save(companies.filter((_, j) => j !== i), `Removed ${companies[i].company}`);
  const link = (i: number, careers_url: string) => save(companies.map((c, j) => (j === i ? { ...c, careers_url } : c)), "Board link saved");
  const watched = companies.some((c) => boardFromUrl(c.careers_url));
  return (
    <SettingsSection
      title="Watch companies"
      description="Checks their public job boards when you open your Inbox, at most once a day. Uses no AI."
      actions={<Button onClick={() => setAdding(true)} variant="outline" size="sm"><Plus aria-hidden />Add company</Button>}
    >
      {companies.length === 0 && !adding && (
        <Card variant="muted" padding="none"><EmptyState compact title="No companies yet" description="Add companies you want to work for. New openings that match your target titles show up in your Inbox." /></Card>
      )}
      {list?.needsTitles && <Notice>Deckhand needs target titles to match openings. Add them under <Link href="/settings" className="font-medium text-foreground underline underline-offset-4">Settings &gt; Job preferences</Link>.</Notice>}
      {companies.length > 0 && (
        <ListGroup>
          {companies.map((c, i) => <CompanyRow key={`${c.company}-${i}`} entry={c} row={rowFor(list, c)} saving={saving} onRemove={() => remove(i)} onLink={(url) => link(i, url)} />)}
        </ListGroup>
      )}
      {watched && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">Checked when you open your Inbox, at most once a day.</p>
          <Button onClick={onCheck} loading={checking} variant="outline" size="sm"><RefreshCw aria-hidden />Check now</Button>
        </div>
      )}
      {adding && <AddCompanyForm saving={saving} onCancel={() => setAdding(false)} onAdd={add} />}
    </SettingsSection>
  );
}
