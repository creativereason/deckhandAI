/** Sample usage priced at Claude Sonnet 4.6 ($3 in, $15 out per 1M tokens; $10 per 1,000 web searches). */
export type Row = { name: string; auto?: boolean; runs: number; unit: string; tin: number; tout: number; web?: number; off?: boolean; note: string };
export const each = (r: Row) => (r.tin * 3 + r.tout * 15) / 1e6 + (r.web ?? 0) * 0.01;
export const spent = (r: Row) => (r.off ? 0 : r.runs * each(r));
export const usd = (n: number) => (n > 0 && n < 0.01 ? "under $0.01" : `$${n.toFixed(2)}`);
export const ROWS: Row[] = [
  { name: "Score new jobs", auto: true, runs: 62, unit: "jobs", tin: 3400, tout: 300, note: "Runs when you open the Inbox" },
  { name: "Summarize new jobs", auto: true, runs: 62, unit: "jobs", tin: 1800, tout: 120, note: "Runs when a job is added" },
  { name: "Daily job search", auto: true, runs: 22, unit: "searches", tin: 90000, tout: 4000, web: 16, off: true, note: "Runs every weekday morning" },
  { name: "Find jobs", runs: 3, unit: "searches", tin: 90000, tout: 4000, web: 16, note: "When you press Search" },
  { name: "Ask Deckhand", runs: 28, unit: "messages", tin: 9000, tout: 500, note: "Each message you send" },
  { name: "Tailored resumes", runs: 5, unit: "resumes", tin: 9000, tout: 3500, note: "From a job page" },
  { name: "Company briefs", runs: 2, unit: "briefs", tin: 40000, tout: 1500, web: 5, note: "From a job page" },
  { name: "Evaluate a job link", runs: 9, unit: "links", tin: 6000, tout: 700, note: "When you paste a link" },
  { name: "Cover letters", runs: 6, unit: "letters", tin: 7000, tout: 900, note: "From a job page" },
];
export const total = (rows: Row[]) => rows.reduce((n, r) => n + spent(r), 0);
