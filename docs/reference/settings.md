# Settings and environment variables

## Settings in the app

| Page | What's there |
|---|---|
| **Settings > Profile** | contact details, job preferences, **Run setup again** |
| **Settings > Experience** | work history, education, writing rules, notes from other AI tools |
| **Settings > Export Style** | how your Word files look |
| **Settings > Scraping** | career pages to scrape, shown only where the scraper can run |
| **AI & bots > Setup** | provider, model, key and search service |
| **AI & bots > Usage and cost** | estimated cost and who does each task |
| **AI & bots > Bots** | bot keys and permissions |

## Config and profile files

`data/config.json` holds your contact details (`candidate`), job preferences (`preferences.titles`, `salary`, `locations`) and AI settings (`ai`). `data/profile.json` is your work history, strengths and writing rules, which the AI draws on for cover letters and resumes. The setup wizard writes both, and Settings edits them. See [`config.sample.json`](https://github.com/creativereason/deckhandAI/blob/main/data/config.sample.json) and [`profile.sample.json`](https://github.com/creativereason/deckhandAI/blob/main/data/profile.sample.json) for every field.

## Environment variables

The one-click deploy needs only `APP_PASSWORD`. Locally, `node scripts/setup.mjs` writes `.env.local` for you.

| Variable | Required | Description |
|---|---|---|
| `APP_PASSWORD` | Yes | The password you sign in with |
| `COOKIE_SECRET` | Only without Supabase | Random 32+ character string for signing session cookies. With Supabase the app derives one from the server key |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | With Supabase | Server-side only. `SUPABASE_SECRET_KEY`, the name the Vercel integration uses, works too, and `SUPABASE_SERVICE_ROLE_KEY` wins when both are set |
| `GITHUB_TOKEN` | With a GitHub data repo | Personal access token with `repo` scope |
| `GITHUB_DATA_REPO` | With a GitHub data repo | `username/repo-name` of your private data repo |
| `GITHUB_DATA_BRANCH` | No | Branch to read and write (default `main`) |
| `DATA_BACKEND` | No | `github` or `supabase`. See [Where your data lives](data-and-privacy.md#storage) for how it's picked when unset |
| `AI_API_KEY` | No | Your AI provider's key. With Supabase you can add it in the app instead |
| `AI_PROVIDER` | No | Overrides the provider in `config.json` |
| `AI_MODEL` | No | Overrides the model in `config.json` |
| `AI_BASE_URL` | No | Ollama or custom endpoint base URL |
| `BRAVE_SEARCH_API_KEY` | No | Used by the job-board search script, and by "Evaluate a job" to find a readable copy of a posting it can't fetch (such as Workday). Skipped when unset |
| `AGENT_RATE_LIMIT` | No | Requests per minute per bot key (default 120) |
| `DECKHAND_SCRAPING` | No | `on` or `off` to say whether this host can run the scraper. Unset, Deckhand turns scraping off on Vercel and checks for Playwright's Chromium elsewhere |
| `DEMO_MODE` | No | `true` turns off sign-in and the scraper, for a public demo |
| `NEXT_PUBLIC_DEMO_MODE` | No | `true` shows the demo banner |
| `AGENT_SCORE_DAILY_LIMIT` | No | Scores a bot may ask for in any 24 hours (default 50) |
| `GENERATE_RATE_LIMIT` | No | Cover letters and tailoring notes one signed-in session may generate per hour (default 20) |
| `ENABLE_PLAYWRIGHT_FALLBACK` | No | `true` lets a self-hosted server use a browser to read hard-to-fetch postings and make styled PDFs. Leave it off on Vercel |
| `SUPABASE_DB_URL` | No | Postgres connection string, used only to update the database. Vercel's integration sets `POSTGRES_URL_NON_POOLING`, which wins |
| `DECKHAND_SKIP_MIGRATIONS` | No | `1` stops deploys from changing the database |

## Deploy with a GitHub data repo

To deploy with a GitHub data repo instead of Supabase, use this button and set the variables in your Vercel project:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fcreativereason%2FdeckhandAI&env=GITHUB_TOKEN,GITHUB_DATA_REPO,APP_PASSWORD,COOKIE_SECRET&envDescription=Required%20environment%20variables%20for%20deckhandAI&envLink=https%3A%2F%2Fgithub.com%2Fcreativereason%2FdeckhandAI%23environment-variables)

## Run it on your own machine

You need Node.js 22 or newer and pnpm.

```bash
git clone https://github.com/creativereason/deckhandAI.git
cd deckhandAI
pnpm install
node scripts/setup.mjs   # asks questions, then writes .env.local
pnpm dev                 # http://localhost:3000
```

Just want to look around? `pnpm demo` runs the app in demo mode with a fictional candidate and a full job board. It needs no account, AI key or database, and nothing you change is saved. `pnpm demo dev` switches to a staff engineer's search, and `pnpm demo onboarding` starts from an empty account so you can see the setup wizard.

Want sample data of your own to start from? `node scripts/init-sample-repo.mjs` creates a GitHub data repo with a fictional candidate, a job board and scrape targets. To set things up by hand instead, copy `data/config.sample.json`, `data/profile.sample.json` and `data/jobs.sample.json` to the same names without `.sample`, then edit them.
