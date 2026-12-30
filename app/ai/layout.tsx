import AppShell from "@/components/shell/AppShell";
import AiTabs from "@/components/ai-page/AiTabs";
import { PageHeader } from "@/components/ui/page-header";

export default function AiLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      <PageHeader title="AI & bots" description="Who helps with your search, what they're doing, and what it costs." className="pb-4" meta={<AiTabs />} />
      <div className="flex min-w-0 flex-col gap-6 pt-2">{children}</div>
    </AppShell>
  );
}
