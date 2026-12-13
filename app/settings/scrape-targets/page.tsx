import { redirect } from "next/navigation";

// Scrape targets now live on the Scraping tab with the schedule.
export default function ScrapeTargetsRedirect() {
  redirect("/settings/scraping");
}
