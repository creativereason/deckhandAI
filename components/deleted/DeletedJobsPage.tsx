"use client";
import { useState } from "react";
import { Search, Trash2 } from "lucide-react";
import { plural } from "@/components/ai-page/money";
import { useReloadableJson, type Loaded } from "@/components/ai-page/use-json";
import { DeletedGroup } from "@/components/deleted/DeletedGroup";
import { useRestore, type Restoring } from "@/components/deleted/use-restore";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { groupDeletedJobs, type DeletedJob } from "@/lib/deleted-job-groups";

type DeletedResponse = { available: false } | { available: true; jobs: DeletedJob[] };

function Header({ count }: { count: number }) {
  const description = count ? `${plural(count, "job")}. Restore puts a job back where it was, with its notes and history.` : undefined;
  return <PageHeader title="Deleted jobs" description={description} breadcrumbs={[{ label: "Board", href: "/" }, { label: "Deleted jobs" }]} />;
}

function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative w-full sm:max-w-sm">
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" aria-label="Search deleted jobs" placeholder="Search company or role" value={value} onChange={(e) => onChange(e.target.value)} className="pl-10" />
    </div>
  );
}

function matching(jobs: DeletedJob[], search: string): DeletedJob[] {
  const needle = search.trim().toLowerCase();
  if (!needle) return jobs;
  return jobs.filter((job) => [job.company, job.role].some((text) => text.toLowerCase().includes(needle)));
}

function DeletedList({ jobs, ...restoring }: { jobs: DeletedJob[] } & Restoring) {
  const [search, setSearch] = useState("");
  const groups = groupDeletedJobs(matching(jobs, search), new Date());
  return (
    <div className="flex flex-col gap-6">
      <SearchBox value={search} onChange={setSearch} />
      {groups.length === 0 && <EmptyState compact title="No matching jobs" description="Try another company or role." />}
      {groups.map((group) => <DeletedGroup key={group.key} group={group} {...restoring} />)}
    </div>
  );
}

function Body({ loaded, reload, ...restoring }: { loaded: Loaded<DeletedResponse>; reload: () => void } & Restoring) {
  if (loaded.state === "loading") return <LoadingState label="Loading deleted jobs" />;
  if (loaded.state === "failed") return <ErrorState description="Your deleted jobs couldn't be loaded." onRetry={reload} />;
  if (!loaded.data.available) return <EmptyState icon={<Trash2 />} title="Not available here" description="Seeing and restoring deleted jobs needs Supabase storage." />;
  if (loaded.data.jobs.length === 0) return <EmptyState icon={<Trash2 />} title="No deleted jobs" description="Jobs you or your bots delete show up here." />;
  return <DeletedList jobs={loaded.data.jobs} {...restoring} />;
}

export default function DeletedJobsPage() {
  const [loaded, reload] = useReloadableJson<DeletedResponse>("/api/jobs/deleted");
  const restoring = useRestore(reload);
  const count = loaded.state === "ready" && loaded.data.available ? loaded.data.jobs.length : 0;
  return (
    <>
      <Header count={count} />
      <Body loaded={loaded} reload={reload} {...restoring} />
    </>
  );
}
