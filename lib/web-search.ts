import { demoLimitFor } from "@/lib/demo-limit";

const MAX_RESULTS = 8;
const TIMEOUT_MS = 8000;

type BraveResult = { title?: string; url?: string; description?: string; page_age?: string };

export type WebSearchOutcome =
  | { results: { title: string; url: string; snippet: string; /** YYYY-MM-DD, when Brave knows it. */ published?: string }[] }
  | { error: string };

export async function searchWeb({
  query,
  fetchImpl = fetch,
  onBilled,
  count = MAX_RESULTS,
}: {
  query: string;
  fetchImpl?: typeof fetch;
  /** Called for each search Brave bills, which is each successful one. */
  onBilled?: () => void;
  /** Brave gives up to 20 for the same price. */
  count?: number;
}): Promise<WebSearchOutcome> {
  const token = process.env.BRAVE_SEARCH_API_KEY;
  if (!token) return { error: "Web search is not configured: BRAVE_SEARCH_API_KEY is not set." };
  const endpoint = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${count}`;
  try {
    const response = await fetchImpl(endpoint, {
      headers: { Accept: "application/json", "X-Subscription-Token": token },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return { error: demoLimitFor(response.status) ?? `Web search returned ${response.status}` };
    onBilled?.();
    const data = (await response.json()) as { web?: { results?: BraveResult[] } };
    const results = (data.web?.results ?? [])
      .filter((r): r is BraveResult & { url: string } => !!r.url)
      .map((r) => ({ title: r.title ?? "", url: r.url, snippet: r.description ?? "", ...(/^\d{4}-\d\d-\d\d/.test(r.page_age ?? "") && { published: r.page_age!.slice(0, 10) }) }));
    return { results };
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}
