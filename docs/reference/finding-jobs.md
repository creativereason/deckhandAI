# Find jobs automatically

Whatever finds a job, you decide what goes on your board. Searches, watched companies, the scheduled job-board search and bots add to your Inbox.

## Search from Deckhand

Open the **Inbox** and choose its **Find jobs** tab. Deckhand builds searches from your target titles and location, shows what a run costs, and adds new openings to your Inbox.

- With an Anthropic, OpenAI or Grok key, that provider's own web search runs the searches on your key. Anthropic and OpenAI charge $10 per 1,000 searches, and Grok charges $5 per 1,000 searches or page visits. Pages read also count as tokens. OpenAI and Grok need a model that can search, and Deckhand tells you which one to pick.
- Gemini uses `BRAVE_SEARCH_API_KEY`, because [Google's terms](https://aistudio.google.com/docs/terms) don't allow saving links from its search the way Find jobs does.
- To skip those costs, the same page walks you through letting your own bot add jobs over MCP.
- This works on Vercel. When setup finishes with a key that can search, the wizard asks whether to run your first search, shows the cost, and runs it only if you tick the box.

## Daily search

On **Inbox > Find jobs**, turn on **Search every weekday morning**. It is off until you do. It runs around 7 am Eastern, Monday to Friday.

It works only when Deckhand is hosted on Vercel, and only while Find jobs is set to Deckhand's AI under **AI & bots > Usage and cost**. It uses your key. The switch shows what a month might cost once there is enough history. For setup, and other ways to schedule a search, see [Scheduled job search](../scheduled-job-search.md).

## Watch companies

Add a company's careers link to the list on the Find jobs tab.

- If the link goes to a Greenhouse, Lever or Ashby job board, Deckhand reads that board directly, with no AI. It checks when you open your Inbox, at most once a day, or when you press **Check now**.
- Other companies are searched on the web by Find jobs. If a company's site hides which board it uses, paste the board's link instead.
- New matches go to the Inbox only, and never a job you already have, archived or passed on. A job that isn't remote must name your hub city, which you set under **Settings > Profile**.
- A run checks up to 30 companies and adds up to 25 new jobs per company.

It needs the Supabase database update `20261230140000_company_checks.sql`, which runs on the next deploy. A GitHub data repo keeps its state in `data/watch-companies.json`.

## Scrape company career pages

Add the companies you care about under **Settings > Scraping**, then run the scraper on a schedule or ask the assistant to "scrape for new jobs."

The scraper uses Playwright and Chromium, which Vercel can't run, so scheduled scraping runs from GitHub Actions or your own machine. On a Vercel install the app hides the scrape options, and Settings has no Scraping tab.

```bash
npx playwright install chromium
node scripts/scrape-careers.mjs
```

To scrape on a schedule, copy the workflow in [Scheduled career page scraping](../scheduled-scraping.md) into your private data repo. This repo doesn't ship the workflow, so your secrets never go near the shared upstream project.

## Search job boards on a schedule

Deckhand can also search job boards and fill your Inbox using GitHub Actions, cron or Claude Code's scheduler. See [Scheduled job search](../scheduled-job-search.md).
