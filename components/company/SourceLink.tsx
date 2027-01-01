import { cn } from "@/lib/utils";

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

/** "2026-10" is "Oct 2026", and "2026-10-14" is "Oct 14, 2026". */
export function shortDate(date = ""): string {
  const [, year, month, day] = /^(\d{4})-(\d\d)(?:-(\d\d))?$/.exec(date) ?? [];
  const name = MONTHS[Number(month) - 1];
  if (!name) return "";
  return day ? `${name} ${Number(day)}, ${year}` : `${name} ${year}`;
}

/** Only an http(s) address becomes a link. */
export default function SourceLink({ url, size = "text-xs", children }: { url: string; size?: "text-xs" | "text-sm"; children: React.ReactNode }) {
  if (!/^https?:\/\//i.test(url)) return <span className={cn("text-muted-foreground", size)}>{children}</span>;
  return <a href={url} target="_blank" rel="noreferrer" className={cn("break-words text-muted-foreground underline underline-offset-4", size)}>{children}</a>;
}
