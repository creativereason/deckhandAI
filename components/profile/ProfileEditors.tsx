"use client";
// Editors for each part of the AI profile, shared by Settings → AI Profile and the setup wizard.
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/states";
import { ListTextarea } from "@/components/profile/ListTextarea";
import type { EducationEntry, ExperienceEntry, Profile, StrengthGroup } from "@/lib/profile";
import { emptyEducation, emptyExperience, removeAt, replaceAt } from "@/lib/profile-edit";

type Patch = (patch: Partial<Profile>) => void;

const AddButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <div><Button onClick={onClick} variant="outline" size="sm"><Plus aria-hidden />{label}</Button></div>
);
const RemoveIcon = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <IconButton label={label} size="icon-sm" onClick={onClick}><X aria-hidden /></IconButton>
);
const Empty = ({ title, description }: { title: string; description?: string }) => (
  <Card variant="muted" padding="none"><EmptyState compact title={title} description={description} /></Card>
);

export function HeadlineFields({ profile, onChange }: { profile: Profile; onChange: Patch }) {
  return (
    <>
      <Field label="Title" hint="Your current or most recent title.">
        {(f) => <Input {...f} placeholder="Senior UX Designer / Director" value={profile.title ?? ""} onChange={(e) => onChange({ title: e.target.value })} />}
      </Field>
      <Field label="Profile summary" hint="Bullet points, one per line.">
        {(f) => <ListTextarea {...f} separator="lines" rows={4} placeholder={"20+ years leading enterprise UX, product strategy, and design systems\nProven track record building and scaling high-performing design orgs"} value={profile.summaryBullets ?? []} onChange={(summaryBullets) => onChange({ summaryBullets })} />}
      </Field>
    </>
  );
}

export function PortfolioFields({ profile, onChange }: { profile: Profile; onChange: Patch }) {
  return (
    <>
      <Field label="Portfolio URL" optional>{(f) => <Input {...f} value={profile.portfolio_url ?? ""} onChange={(e) => onChange({ portfolio_url: e.target.value })} />}</Field>
      <Field label="Portfolio password" optional>{(f) => <Input {...f} value={profile.portfolio_password ?? ""} onChange={(e) => onChange({ portfolio_password: e.target.value })} />}</Field>
    </>
  );
}

function StrengthGroupCard({ group, index, onChange, onRemove }: { group: StrengthGroup; index: number; onChange: (patch: Partial<StrengthGroup>) => void; onRemove: () => void }) {
  return (
    <Card variant="muted" className="gap-3">
      <div className="flex items-end gap-2">
        <Field label="Group label" className="flex-1">{(f) => <Input {...f} placeholder="e.g. UX & Design" value={group.label} onChange={(e) => onChange({ label: e.target.value })} />}</Field>
        <RemoveIcon label={`Remove skill group ${group.label || index + 1}`} onClick={onRemove} />
      </div>
      <Field label="Items" hint="Comma-separated.">
        {(f) => <ListTextarea {...f} separator="commas" rows={2} className="min-h-16" placeholder="Product Design, UX Research, Design Systems" value={group.items} onChange={(items) => onChange({ items })} />}
      </Field>
    </Card>
  );
}

export function StrengthGroupsEditor({ groups = [], onChange }: { groups?: StrengthGroup[]; onChange: (groups: StrengthGroup[]) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-medium">Core strengths</h3>
        <p className="text-xs text-muted-foreground">Optionally split strengths into labeled groups (e.g. UX &amp; Design, Tools, Technical). One group is fine too.</p>
      </div>
      {groups.map((group, i) => (
        <StrengthGroupCard key={i} group={group} index={i} onChange={(patch) => onChange(replaceAt(groups, i, patch))} onRemove={() => onChange(removeAt(groups, i))} />
      ))}
      {groups.length === 0 && <Empty title="No skill groups yet" />}
      <AddButton label="Add skill group" onClick={() => onChange([...groups, { label: "", items: [] }])} />
    </div>
  );
}

function BulletList({ bullets, onChange }: { bullets: string[]; onChange: (bullets: string[]) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">Bullets</legend>
      {bullets.map((b, i) => (
        <div key={i} className="flex gap-2">
          <Input aria-label={`Bullet ${i + 1}`} value={b} onChange={(e) => onChange(bullets.map((x, j) => (j === i ? e.target.value : x)))} />
          <RemoveIcon label={`Remove bullet ${i + 1}`} onClick={() => onChange(removeAt(bullets, i))} />
        </div>
      ))}
      <AddButton label="Add bullet" onClick={() => onChange([...bullets, ""])} />
    </fieldset>
  );
}

function RoleCard({ role, onChange, onRemove }: { role: ExperienceEntry; onChange: (patch: Partial<ExperienceEntry>) => void; onRemove: () => void }) {
  return (
    <Card variant="muted" className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company">{(f) => <Input {...f} value={role.company} onChange={(e) => onChange({ company: e.target.value })} />}</Field>
        <Field label="Role">{(f) => <Input {...f} value={role.role} onChange={(e) => onChange({ role: e.target.value })} />}</Field>
        <Field label="Start" hint="YYYY-MM">{(f) => <Input {...f} placeholder="2022-03" value={role.start} onChange={(e) => onChange({ start: e.target.value })} />}</Field>
        <Field label="End" hint="YYYY-MM, or leave blank for present">{(f) => <Input {...f} placeholder="2024-06" value={role.end ?? ""} onChange={(e) => onChange({ end: e.target.value || null })} />}</Field>
      </div>
      <BulletList bullets={role.bullets ?? []} onChange={(bullets) => onChange({ bullets })} />
      <div className="flex justify-end"><Button onClick={onRemove} variant="ghost" size="sm" className="text-destructive">Remove role</Button></div>
    </Card>
  );
}

export function WorkHistoryEditor({ roles = [], onChange }: { roles?: ExperienceEntry[]; onChange: (roles: ExperienceEntry[]) => void }) {
  return (
    <div className="flex flex-col gap-4">
      {roles.length === 0 && <Empty title="No work history yet" description="Add your most recent roles." />}
      {roles.map((role, i) => (
        <RoleCard key={i} role={role} onChange={(patch) => onChange(replaceAt(roles, i, patch))} onRemove={() => onChange(removeAt(roles, i))} />
      ))}
      <AddButton label="Add role" onClick={() => onChange([...roles, emptyExperience()])} />
    </div>
  );
}

function SchoolCard({ school, onChange, onRemove }: { school: EducationEntry; onChange: (patch: Partial<EducationEntry>) => void; onRemove: () => void }) {
  return (
    <Card variant="muted" className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Institution" className="sm:col-span-2">{(f) => <Input {...f} value={school.institution ?? ""} onChange={(e) => onChange({ institution: e.target.value })} />}</Field>
        <Field label="Degree">{(f) => <Input {...f} value={school.degree ?? ""} onChange={(e) => onChange({ degree: e.target.value })} />}</Field>
        <Field label="Graduated">{(f) => <Input {...f} placeholder="2020-05" value={school.graduated ?? ""} onChange={(e) => onChange({ graduated: e.target.value })} />}</Field>
        <Field label="Honors" optional className="sm:col-span-2">{(f) => <Input {...f} value={school.honors ?? ""} onChange={(e) => onChange({ honors: e.target.value })} />}</Field>
      </div>
      <div className="flex justify-end"><Button onClick={onRemove} variant="ghost" size="sm" className="text-destructive">Remove</Button></div>
    </Card>
  );
}

export function EducationEditor({ schools = [], onChange }: { schools?: EducationEntry[]; onChange: (schools: EducationEntry[]) => void }) {
  return (
    <div className="flex flex-col gap-4">
      {schools.map((school, i) => (
        <SchoolCard key={i} school={school} onChange={(patch) => onChange(replaceAt(schools, i, patch))} onRemove={() => onChange(removeAt(schools, i))} />
      ))}
      <AddButton label="Add education" onClick={() => onChange([...schools, emptyEducation()])} />
    </div>
  );
}

export function WritingRulesEditor({ rules = [], onChange }: { rules?: string[]; onChange: (rules: string[]) => void }) {
  return (
    <div className="flex flex-col gap-2">
      {rules.map((rule, i) => (
        <div key={i} className="flex gap-2">
          <Input aria-label={`Rule ${i + 1}`} value={rule} onChange={(e) => onChange(rules.map((x, j) => (j === i ? e.target.value : x)))} />
          <RemoveIcon label={`Remove rule ${i + 1}`} onClick={() => onChange(removeAt(rules, i))} />
        </div>
      ))}
      {rules.length === 0 && <Empty title="No rules yet" />}
      <AddButton label="Add rule" onClick={() => onChange([...rules, ""])} />
    </div>
  );
}
