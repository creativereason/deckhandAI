import { CheckCircle2, Circle, CircleAlert } from "lucide-react";
import type { ChecklistItem, ChecklistStatus } from "@/lib/profile-checklist";

const STATUS: Record<ChecklistStatus, { icon: typeof Circle; className: string; word: string }> = {
  done: { icon: CheckCircle2, className: "text-success", word: "Done" },
  partial: { icon: CircleAlert, className: "text-warning-subtle-foreground", word: "Partly done" },
  missing: { icon: CircleAlert, className: "text-warning-subtle-foreground", word: "Missing" },
  optional: { icon: Circle, className: "text-muted-foreground", word: "Optional" },
};

/** The last step of setup: each part of the profile the AI reads, and whether it is filled in. */
export default function SetupChecklist({ items }: { items: ChecklistItem[] }) {
  return (
    <ul aria-label="What the AI will use" className="flex flex-col gap-2">
      {items.map((item) => {
        const { icon: Icon, className, word } = STATUS[item.status];
        return (
          <li key={item.label} className="flex items-start gap-2 text-sm">
            <Icon className={`mt-1 size-4 shrink-0 ${className}`} aria-hidden />
            <div className="flex flex-col">
              <span><span className="font-medium">{item.label}</span><span className="sr-only">, {word}</span>: {item.detail}</span>
              <span className="text-xs text-muted-foreground">Used for {item.usedFor}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
