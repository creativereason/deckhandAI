"use client";
import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";

export const fromText = (from: string[]) => (from.length === 1 ? from[0] : from.length === 2 ? "Both" : `${from.length} answers`);

interface FoundProps {
  label: string;
  name?: string;
  from: string[];
  checked: boolean;
  disabled?: boolean;
  onCheck: (checked: boolean) => void;
  children?: React.ReactNode;
}

/** One thing that was found, with a tick box for whether to save it. */
export function Found({ label, name = label, from, checked, disabled, onCheck, children }: FoundProps) {
  return (
    <div className="flex items-start gap-3 border-b border-border py-3 last:border-b-0">
      <Checkbox checked={checked} disabled={disabled} onCheckedChange={(v) => onCheck(v === true)} aria-label={`Save ${name}`} />
      <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm break-words">
        <span className="font-medium">{label}</span>
        {children}
      </div>
      <Badge variant="outline">{fromText(from)}</Badge>
    </div>
  );
}

export const RowText = ({ children }: { children: React.ReactNode }) => <span className="text-muted-foreground">{children}</span>;

export function RowAction({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return <Button variant="link" size="sm" className="self-start px-0" onClick={onClick}>{children}</Button>;
}

interface PickProps {
  title: string;
  label: string;
  value: string | undefined;
  options: { value: string; label: string; description: string }[];
  onPick: (value: string) => void;
}

/** Values that disagree, side by side, for the person to choose between. */
export function Pick({ title, label, value, options, onPick }: PickProps) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex flex-wrap items-center gap-2 text-sm font-medium">
        {title}
        {value === undefined && <Badge variant="warning"><AlertTriangle aria-hidden />Pick one</Badge>}
      </h3>
      <RadioGroup value={value ?? ""} onValueChange={(v) => onPick(String(v))} aria-label={label} className="grid sm:grid-cols-3">
        {options.map((o) => <RadioItem key={o.value} value={o.value} label={o.label} description={o.description} />)}
      </RadioGroup>
    </section>
  );
}
