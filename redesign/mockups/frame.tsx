import * as React from "react";
import { Bot, Home, Inbox, KanbanSquare, MoreHorizontal, Settings, X } from "lucide-react";
import { BrandMark } from "@/components/shell/BrandMark";
import { AskAIButton } from "@/components/ai/ai";
import { Button } from "@/components/ui/button";
import { NavRail } from "@/components/ui/nav";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/utils";

/** Static stand-ins for the parts of the app that need a browser (portals, routing, focus). Everything else in a mockup is the real component. */
export function Shell({ active, withAi, children }: { active: string; withAi?: boolean; children: React.ReactNode }) {
  const ai = withAi ? ([["AI", Bot]] as const) : [];
  const items = [["Today", Home], ["Board", KanbanSquare], ["Inbox", Inbox], ...ai, ["Settings", Settings]] as const;
  return (
    <div className="flex min-h-full bg-background">
      <aside className="flex w-(--spacing-rail) shrink-0 flex-col items-center gap-4 border-r border-border bg-card px-2 py-4">
        <BrandMark size={40} />
        <NavRail className="w-full" items={items.map(([label, Icon]) => ({ href: "#", label, icon: <Icon aria-hidden />, active: label === active, badge: label === "Inbox" ? 6 : undefined }))} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-end gap-2 border-b border-border px-6">
          <AskAIButton />
          <Button variant="outline" size="icon" aria-label="Account and tools"><MoreHorizontal aria-hidden /></Button>
        </header>
        <div className="flex w-full flex-1 flex-col px-6 py-6">{children}</div>
      </div>
    </div>
  );
}

const TABS = ["Profile", "Search", "Experience", "AI Setup", "AI usage", "Export Style", "Agents"];
export function SettingsFrame({ active, children }: { active: string; children: React.ReactNode }) {
  return (
    <Shell active="Settings">
      <PageHeader title="Settings" description="Your profile, experience, job search, AI setup and agent access." />
      <div className="grid grid-cols-[14rem_minmax(0,1fr)] gap-6">
        <nav aria-label="Settings sections" className="flex flex-col gap-1 self-start">
          {TABS.map((t) => <a key={t} href="#" className={cn("inline-flex h-10 items-center rounded-md px-3 text-sm font-medium", t === active ? "bg-primary-subtle text-primary-subtle-foreground" : "text-muted-foreground")}>{t}</a>)}
        </nav>
        <div className="flex min-w-0 flex-col gap-6">{children}</div>
      </div>
    </Shell>
  );
}

export function Dialog({ title, description, step, total = 8, size = "md", footer, children }: { title: string; description: string; step?: number; total?: number; size?: "md" | "lg"; footer: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-full items-center justify-center bg-muted p-8">
      <div className={cn("flex w-full flex-col rounded-xl border border-border bg-popover text-popover-foreground shadow-lg", size === "md" ? "max-w-xl" : "max-w-3xl")}>
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
          <div className="flex flex-col gap-1"><h2 className="text-lg font-semibold">{title}</h2><p className="text-sm text-muted-foreground">{description}</p></div>
          <Button variant="ghost" size="icon-sm" aria-label="Close"><X aria-hidden /></Button>
        </div>
        <div className="flex flex-col gap-4 px-6 py-4">
          {step && <div className="flex gap-2">{Array.from({ length: total }).map((_, i) => <div key={i} className={cn("h-2 flex-1 rounded-sm", i < step ? "bg-primary" : "bg-muted")} />)}</div>}
          {children}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-border px-6 py-4">{footer}</div>
      </div>
    </div>
  );
}

/** Looks like TabsList/TabsTrigger, which need a browser to pick the active tab. */
export function TabStrip({ tabs, active }: { tabs: string[]; active: string }) {
  return (
    <div role="tablist" className="flex gap-1 border-b border-border">
      {tabs.map((t) => <button key={t} type="button" role="tab" aria-selected={t === active} className={cn("inline-flex h-10 items-center border-b-2 px-3 text-sm font-medium", t === active ? "border-primary text-foreground" : "border-transparent text-muted-foreground")}>{t}</button>)}
    </div>
  );
}

/** NEW component to add to components/ui and /styleguide if a design that uses it is approved. */
export function Switch({ on, label }: { on: boolean; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={cn("inline-flex h-6 w-10 shrink-0 items-center rounded-full border p-1", on ? "justify-end border-primary bg-primary" : "justify-start border-input bg-card")}>
      <span className={cn("size-4 rounded-full", on ? "bg-primary-foreground" : "bg-input")} />
    </button>
  );
}

/** The proposed top-level AI & bots page, which takes the AI tabs out of Settings. */
export function AiFrame({ active, children }: { active: "Overview" | "Bots" | "Usage and cost" | "Setup"; children: React.ReactNode }) {
  return (
    <Shell active="AI" withAi>
      <PageHeader title="AI & bots" description="Who helps with your search, what they're doing, and what it costs." className="pb-4" meta={<TabStrip tabs={["Overview", "Bots", "Usage and cost", "Setup"]} active={active} />} />
      <div className="flex min-w-0 flex-col gap-6">{children}</div>
    </Shell>
  );
}
