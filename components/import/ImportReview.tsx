"use client";
import { Notice } from "@/components/settings/SettingsSection";
import { Found, Pick, RowAction, RowText } from "@/components/import/ReviewRows";
import type { ImportedJob } from "@/lib/import-answer";
import type { FieldRow, ListRow, Merged } from "@/lib/import-merge";
import { isTracked, itemKey, type BoardMatch, type Entry, type Picks, type selection } from "@/lib/import-review";
import type { JobSection } from "@/lib/jobs";
import type { ExperienceEntry } from "@/lib/profile";

const PLACES: Record<JobSection, string> = {
  applied: "Applied list", prospect: "Prospects", local: "Local prospects", staffing: "Staffing prospects", passed: "Passed list", pending: "Inbox",
};

export type Change = (change: (picks: Picks) => Picks) => void;
type Chosen = ReturnType<typeof selection>;

const tick = (change: Change, id: string) => (checked: boolean) => change((p) => ({ ...p, ticks: { ...p.ticks, [id]: checked } }));
const sourcesOf = <T,>(entry: Entry<T>) => [...new Set(entry.parts.map((p) => p.source))];

function matchText(match: BoardMatch) {
  const place = match.archived ? "removed list" : PLACES[match.section];
  if (isTracked(match)) return `Already in your ${place}, so it's skipped.`;
  if (match.match === "same") return "You removed this job before. Tick it to add it again.";
  return `Looks like ${match.role} at ${match.company} in your ${place}. Tick it if it's a different job.`;
}

function Disagreements<T>({ entry, name, change }: { entry: Entry<T>; name: string; change: Change }) {
  return entry.disagreements.map((d) => (
    <Pick
      key={d.key} title={`${d.label} doesn't match`} label={`${d.label} for ${name}`}
      value={entry.chosen[d.key as keyof T]} options={d.values.map((v) => ({ value: v.value, label: v.value, description: `From ${v.from.join(" and ")}` }))}
      onPick={(value) => change((p) => ({ ...p, jobFields: { ...p.jobFields, [`${entry.id}.${d.key}`]: value } }))}
    />
  ));
}

function EntryRow<T extends ImportedJob | ExperienceEntry>({ entry, all, change, children }: { entry: Entry<T>; all: Entry<T>[]; change: Change; children?: React.ReactNode }) {
  const name = `${entry.chosen.company}, ${entry.chosen.role}`;
  const other = all.find((e) => e.id === entry.possibleOf);
  return (
    <Found label={name} from={sourcesOf(entry)} checked={entry.ticked} disabled={isTracked(entry.match) || !!entry.known} onCheck={tick(change, entry.id)}>
      {children}
      {entry.match && <RowText>{matchText(entry.match)}</RowText>}
      {entry.known && (
        <>
          <RowText>Looks like {entry.known.role} at {entry.known.company}, which you already have, so it&apos;s skipped.</RowText>
          <RowAction onClick={() => change((p) => ({ ...p, separate: [...p.separate, entry.id] }))}>It&apos;s a different role, add it</RowAction>
        </>
      )}
      {other && (
        <>
          <RowText>May be the same as {other.chosen.role} at {other.chosen.company}. Tick it to save both.</RowText>
          <RowAction onClick={() => change((p) => ({ ...p, combined: [...p.combined, entry.id] }))}>Same one, combine them</RowAction>
        </>
      )}
      {entry.parts.length > 1 && !entry.wasSplit && (
        <RowAction onClick={() => change((p) => ({ ...p, split: [...p.split, entry.id], combined: p.combined.filter((id) => entry.id !== id) }))}>These are different ones</RowAction>
      )}
      <Disagreements entry={entry} name={name} change={change} />
    </Found>
  );
}

function jobSummary(entry: Entry<ImportedJob>) {
  const { status, date, role } = entry.chosen;
  const facts = [status && `${status[0].toUpperCase()}${status.slice(1)}`, date].filter(Boolean).join(" ");
  const others = entry.parts.filter((p) => p.role !== role).map((p) => `${p.source} called it ${p.role}.`);
  return [facts && `${facts}.`, ...others, "It goes to your Inbox first."].filter(Boolean).join(" ");
}

function ConflictField({ row, picks, change }: { row: FieldRow; picks: Picks; change: Change }) {
  const keep = row.current ? [{ value: "keep", label: row.current, description: "What you have now" }] : [];
  return (
    <Pick
      title={`${row.label} doesn't match`} label={row.label}
      value={picks.fields[row.key] ?? (row.current ? "keep" : undefined)}
      options={[...keep, ...row.options.map((o, i) => ({ value: String(i), label: o.text, description: `From ${o.from.join(" and ")}` }))]}
      onPick={(value) => change((p) => ({ ...p, fields: { ...p.fields, [row.key]: value } }))}
    />
  );
}

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="flex flex-col"><h3 className="text-sm font-medium">{title}</h3>{children}</section>
);

function NewAnswers({ merged, picks, change }: { merged: Merged; picks: Picks; change: Change }) {
  const rows = [
    ...merged.fields.filter((r) => !r.conflict).map((r) => ({ key: r.key, label: r.label, value: r.options[0].text, from: r.options[0].from })),
    ...merged.lists.filter((r) => !r.pickEach && r.items.length).map((r) => ({ key: r.key, label: r.label, value: r.items.join(", "), from: r.from })),
  ];
  if (!rows.length) return null;
  return (
    <Group title="New answers">
      {rows.map((r) => (
        <Found key={r.key} label={r.label} from={r.from} checked={picks.ticks[r.key] ?? true} onCheck={tick(change, r.key)}>
          <RowText>{r.value}</RowText>
        </Found>
      ))}
    </Group>
  );
}

/** New items for a list that already has some, each with its own tick. */
function ListAdditions({ row, picks, change }: { row: ListRow; picks: Picks; change: Change }) {
  return (
    <Group title={`Add to your ${row.label.toLowerCase()}`}>
      <RowText>You already have some saved. Tick only what&apos;s new.</RowText>
      {row.items.map((item, i) => (
        <Found key={item} label={item} from={row.from} checked={picks.ticks[itemKey(row, i)] ?? false} onCheck={tick(change, itemKey(row, i))} />
      ))}
    </Group>
  );
}

/** Repeats that were left out, and what each one repeats, so a wrong match can be seen. */
function CoveredItems({ row }: { row: ListRow }) {
  return (
    <details className="text-sm">
      <summary className="font-medium">{row.label}: {row.covered.length} already covered, so skipped</summary>
      <ul className="flex flex-col gap-2 py-2">
        {row.covered.map(({ item, by }) => <li key={item}>{item} <RowText>Matches: {by}</RowText></li>)}
      </ul>
      <RowText>If one of these is really different, add it by hand in Settings.</RowText>
    </details>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Notes({ merged, chosen }: { merged: Merged; chosen: Chosen }) {
  const tracked = chosen.entries.filter((e) => e.match?.match === "same").length;
  return (
    <>
      {tracked > 0 && <p className="text-sm text-muted-foreground">{plural(tracked, "job is", "jobs are")} already tracked and left unticked.</p>}
      {merged.knownRoles > 0 && <p className="text-sm text-muted-foreground">{plural(merged.knownRoles, "role is", "roles are")} already in your work history.</p>}
      {merged.matching.length > 0 && <p className="text-sm text-muted-foreground">Nothing to change in: {merged.matching.join(", ").toLowerCase()}.</p>}
      {merged.skipped.length > 0 && (
        <Notice tone="warning" title="Some things were left out">
          <ul>{merged.skipped.map((s, i) => <li key={i}>{s}</li>)}</ul>
        </Notice>
      )}
    </>
  );
}

/** Everything that was found, before any of it is saved. */
export default function ImportReview({ merged, chosen, picks, change }: { merged: Merged; chosen: Chosen; picks: Picks; change: Change }) {
  return (
    <div className="flex flex-col gap-4">
      {merged.fields.filter((r) => r.conflict).map((row) => <ConflictField key={row.key} row={row} picks={picks} change={change} />)}
      <NewAnswers merged={merged} picks={picks} change={change} />
      {merged.lists.filter((r) => r.pickEach && r.items.length).map((row) => <ListAdditions key={row.key} row={row} picks={picks} change={change} />)}
      {chosen.roles.length > 0 && (
        <Group title="Work history">
          {chosen.roles.map((entry) => (
            <EntryRow key={entry.id} entry={entry} all={chosen.roles} change={change}>
              <RowText>
                {[entry.chosen.start, entry.chosen.end].filter(Boolean).join(" to ")}
              </RowText>
            </EntryRow>
          ))}
        </Group>
      )}
      {chosen.entries.length > 0 && (
        <Group title="Jobs in progress">
          {chosen.entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} all={chosen.entries} change={change}>
              <RowText>{jobSummary(entry)}</RowText>
            </EntryRow>
          ))}
        </Group>
      )}
      {merged.lists.filter((r) => r.covered.length).map((row) => <CoveredItems key={row.key} row={row} />)}
      <Notes merged={merged} chosen={chosen} />
    </div>
  );
}
