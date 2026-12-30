"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AI_TABS, type AiTab } from "@/components/ai-page/ai-tabs";
import { cn } from "@/lib/utils";

/** "page" on the tab's own page, "true" on a page that sits under it. */
function current(tab: AiTab, pathname: string): "page" | "true" | undefined {
  if (pathname === tab.href) return "page";
  return tab.also?.includes(pathname) ? "true" : undefined;
}

/** Looks like Tabs, but each one is its own address. */
export default function AiTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="AI & bots sections" className="flex gap-1 overflow-x-auto border-b border-border">
      {AI_TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={current(tab, pathname)}
          className={cn("inline-flex h-10 shrink-0 items-center border-b-2 px-3 text-sm font-medium transition-colors duration-(--duration-fast)", current(tab, pathname) ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
