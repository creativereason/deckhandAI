"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AppShell from "@/components/shell/AppShell";
import { PageHeader } from "@/components/ui/page-header";
import { settingsTabs } from "@/components/settings/settings-tabs";
import { useCapabilities } from "@/components/use-capabilities";
import { cn } from "@/lib/utils";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const tabs = settingsTabs(useCapabilities(), pathname);

  return (
    <AppShell>
      <PageHeader title="Settings" description="Your profile, experience, job search, AI setup and agent access." />
      <div className="grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto border-b border-border lg:flex-col lg:self-start lg:overflow-visible lg:border-b-0">
          {tabs.map((tab) => {
            const active = tab.href === "/settings" ? pathname === "/settings" : pathname.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center rounded-md px-3 text-sm font-medium transition-colors duration-(--duration-fast) max-lg:rounded-b-none max-lg:border-b-2",
                  active
                    ? "bg-primary-subtle text-primary-subtle-foreground max-lg:border-primary max-lg:bg-transparent max-lg:text-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground max-lg:border-transparent"
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </AppShell>
  );
}
