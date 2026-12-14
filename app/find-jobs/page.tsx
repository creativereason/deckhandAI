import { redirect } from "next/navigation";
import { FIND_JOBS_HREF } from "@/lib/board-view";
import { FIRST_SEARCH_PATH } from "@/lib/first-search";

/** Find jobs moved to a tab of the inbox; old links and bookmarks land there, keeping a first-run request. */
export default async function FindJobsPage({ searchParams }: { searchParams: Promise<{ run?: string | string[] }> }) {
  const { run } = await searchParams;
  redirect(run === "first" ? FIRST_SEARCH_PATH : FIND_JOBS_HREF);
}
