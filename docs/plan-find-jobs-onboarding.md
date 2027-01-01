# Plan: find and add jobs without Playwright

The next phase of onboarding. A new user finishes the setup wizard and has an empty board. This plan adds a "Find jobs" step after the wizard, works out whether this install can scrape, and gives every install at least one way to fill the inbox that doesn't need a browser.

Status: steps 1 and 2 are built. Step 1 is the scrape capability check. Step 2 is `/api/job-search` with Anthropic's search tool and Brave, and a Find jobs tab on the Inbox (`/?view=inbox&tab=find`; the old `/find-jobs` address redirects there) that shows the token cost before a run and offers connecting your own bot over MCP instead. The wizard's last step offers to run a first search when the key can search (Anthropic, or Brave with another provider), with the cost shown and the box unticked. Settings shows a Scraping tab (schedule and scrape targets) only where scraping works, and a Search tab with optional target companies that Find jobs searches on each careers site. The hub location moved to Settings > Profile. The page also covers part of steps 3 and 6. `scripts/job-search.mjs` still has its own copy of the search loop for now.

Step 4 is built in code: OpenAI and Grok search with their own web search (`lib/responses-web-search.ts`, `lib/search-source.ts`), for models marked `"webSearch": true` in `lib/ai-models.json`. Not yet tested with real OpenAI or Grok keys. Step 5 is not planned: Gemini stays on Brave, because Google's search terms don't allow saving links and results the way Find jobs does (https://aistudio.google.com/docs/terms). Section 5 is built as Watch companies (`lib/watch-check.ts`, `lib/company-boards.ts`): Greenhouse, Lever and Ashby boards are read directly, with no AI, when the Inbox opens. The rest is planned.

## Where things stand

- Scraping (`app/api/scrape/*`, `lib/scrape-run.ts`) needs Playwright and a Chromium binary. Vercel functions can't run it, so a one-click deploy has no working scraper. The UI still offers it and fails with "Playwright not installed".
- `lib/web-search.ts` searches Brave, but only when `BRAVE_SEARCH_API_KEY` is set. The assistant uses it through the `web_search` chat tool.
- `lib/job-fetcher.ts` reads a single job URL with plain `fetch` (`fetch_only`), which works on Vercel for most ATS pages.
- `scripts/job-search.mjs` already does the search-then-extract loop: it runs `websearch_passes` from config, searches Brave (or DuckDuckGo), asks the AI provider to pull out roles, and writes them to pending. It runs from GitHub Actions, cron or Claude Code `/schedule`, never from inside the app.
- Bots (Claude Duet, Grok bot, Muse, scripts) can add jobs today through `/api/agent/v1` and the MCP server at `/api/mcp`, using the `add_pending_job` tool. Both need the Supabase backend, which the one-click deploy sets up. The only setup a user lacks is instructions.
- The wizard ends on `STEP.done` (`components/OnboardingWizard.tsx`), which shows the setup checklist and stops.

## 1. Know whether this install can scrape

Detect it at runtime instead of saving a flag during the one-click install.

- Vercel sets `VERCEL=1` on every build and function, so a Vercel install is easy to spot without anything extra at deploy time.
- A flag written at install time goes stale when someone moves hosts, and it can't tell a local install that never ran `pnpm exec playwright install chromium` from one that did.
- An explicit override still helps for odd hosts. Add `DECKHAND_SCRAPING=off|on`, read first.

New `lib/scrape-capability.ts`:

```ts
type ScrapeCapability =
  | { canScrape: true }
  | { canScrape: false; reason: "serverless" | "browser-missing" | "disabled" };
```

Order of checks: the override, then `VERCEL`, then a cheap probe that imports `playwright` and checks that `chromium.executablePath()` exists on disk. It doesn't launch a browser.

Expose it at `GET /api/capabilities` (also reports whether a search provider and the bot API are available). The scrape buttons and Settings > Scraping read it and, when scraping is off, explain why and point to the Find jobs step instead of failing.

Tests: each branch of the check order with injected env and probe, plus the route.

## 2. A "Find jobs" step after the wizard

Add `STEP.find` after `STEP.done`, titled "Find your first jobs". It also opens on its own from an empty board and from Settings, the same way "Run setup again" works.

The step shows the ways that work on this install, best first:

1. **Search from Deckhand.** One button, "Find jobs now", runs a search built from the target titles and location the wizard just collected. Results land in the inbox. This is the default on Vercel.
2. **Connect a bot.** Copyable setup for Claude Duet (MCP), Grok bot and Muse (REST with an agent key), with a ready-made prompt for a daily search. Creating the key stays in AI & bots > Bots, which the step links to.
3. **Paste a link.** The existing add-by-URL flow, which already works without Playwright.
4. **Scrape company pages.** Shown only when `canScrape` is true.

The step stays skippable, and the checklist on `STEP.done` gains a "Find jobs" line.

## 3. Searches run by the app

Move the core of `scripts/job-search.mjs` into `lib/job-search.ts` so both the script and the app use one version.

- **Queries from the wizard.** `buildSearchPasses(config)` turns target titles, location and remote preference into `websearch_passes` entries (the ATS `site:` queries the sample config uses). The user can edit them later in Settings.
- **Search provider.** Decided Dec 12: the AI key's own web search is the default, so the AI key alone is enough. Brave is optional, used when `BRAVE_SEARCH_API_KEY` is set and the provider has no search of its own.

  | Provider | How it searches | Work needed |
  | --- | --- | --- |
  | Anthropic | Server tool `web_search_20260318` on the Messages API, which `lib/model.ts` already calls. Models older than Claude 4.6 take `web_search_20250305` | Add the tool to the request and read `web_search_tool_result` blocks |
  | OpenAI | `{"type": "web_search"}` on the Responses API | New Responses call path, since `lib/model.ts` uses Chat Completions |
  | Grok | `{"type": "web_search"}` on xAI's Responses API (`/v1/responses`) | Same Responses path as OpenAI |
  | Gemini | Google Search grounding (`google_search` tool) on the native `generateContent` API. Forum answers say the OpenAI-compatible endpoint we use doesn't support it | Not planned. Uses Brave, see Status |
  | Ollama, custom | None | Brave if set, otherwise the step points to bots and pasting links |

  Provider searches cost the user API credits on top of tokens, so the step shows that before the first run. DuckDuckGo stays in the script only, because it tends to block datacenter traffic like Vercel's.
- **Extraction and dedupe.** Reuse the script's AI extraction, then the existing duplicate check (`lib/duplicate-listing.ts`) so reruns don't refill the inbox with the same roles.
- **Route.** `POST /api/job-search` runs the passes in small batches so one call fits Vercel's function time limit, and returns counts (found, added, duplicates).

Tests: pass building, provider selection, batching and dedupe with fetch injected. Coverage on the new `lib/` files at 80% or more.

## 4. Run it on a schedule

Built as slice 37 with Vercel Schedules (weekday mornings, off by default). The notes below are the earlier plan. See [scheduled-job-search.md](scheduled-job-search.md).

- Add a cron entry to `vercel.json` that calls `/api/cron/job-search`. Vercel sends `Authorization: Bearer $CRON_SECRET` when that variable is set, and the route refuses anything else.
- Vercel's free plan limits how often cron jobs run. Check the current limit before promising a schedule in the UI. Daily fits the job-search use.
- Locally and on other hosts, the existing GitHub Actions and Claude Code `/schedule` docs keep working.
- The Find jobs step offers "Search every morning" only when the cron route is configured.

## 5. Watch companies without scraping (built)

Greenhouse, Lever and Ashby publish job boards as public JSON. Watch companies polls those with plain `fetch` (`lib/watch-check.ts`), with no AI and no Playwright. See the README's Find jobs section.

## Order of work

Each step is its own PR off this branch's plan.

1. Scrape capability check and `/api/capabilities`, with the scrape UI explaining itself.
2. `lib/job-search.ts` shared by the script and a new `/api/job-search`, with Anthropic's search tool and Brave as the first two sources.
3. The Find jobs wizard step and empty-board entry.
4. OpenAI and Grok search through one Responses API path. Done in code; not yet tested with real keys.
5. Gemini search through the native API. Dropped: Gemini uses Brave.
6. Bot setup instructions in the step and in AI & bots > Bots.
7. Vercel Cron.

## Open questions

- Does the Find jobs step run the first search automatically at the end of the wizard, or wait for the button? This plan uses the button so nobody spends AI credits by surprise.
