# deckhandAI

**A job search assistant you host yourself.** Deckhand keeps every role you're tracking on one board. It scores each new job against what you're looking for, and drafts the tailored resume and cover letter when you decide to apply. You bring the AI key, so no one else sees your search and there's no subscription.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fcreativereason%2FdeckhandAI&project-name=deckhand&repository-name=deckhand&env=APP_PASSWORD&envDescription=Pick%20a%20password.%20You%20will%20use%20it%20to%20sign%20in%20to%20Deckhand.&envLink=https%3A%2F%2Fgithub.com%2Fcreativereason%2FdeckhandAI%23deploy-to-vercel&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22supabase%22%2C%22productSlug%22%3A%22supabase%22%2C%22protocol%22%3A%22storage%22%7D%5D)

**[Try the live demo](https://deckhand-ai.vercel.app)** with no sign-up. It's a shared board with sample data that resets every night.<br>
**[Read the product overview](https://creativereason.com/deckhandai/)** for the story behind it.<br>
**[Use Deckhand from Claude](docs/claude-quickstart.md)** in about ten minutes with the MCP server.

<a href="https://raw.githubusercontent.com/creativereason/deckhandAI/main/docs/screenshots/board-pipeline--desktop.png"><img src="docs/screenshots/board-pipeline--desktop.png" alt="Pipeline board with Prospects, Applied, Screening, Interview and Offer columns" width="820"></a>

If Deckhand helps your search, a star helps other job seekers find it.

## Contents

**Start here**
- [Why Deckhand](#why-deckhand)
- [Before you start](docs/before-you-start.md): what to have ready, and how to get an AI key
- [Deploy to Vercel](#deploy-to-vercel) in about five minutes, free
- [Run it on your own machine](#run-it-on-your-own-machine)
- [How it works](#how-it-works), with screenshots

**Features**
- [What the AI does](#what-the-ai-does)
- [Pick an AI provider](#pick-an-ai-provider)
- [Connect Claude and other bots](#connect-claude-and-other-bots)
- [Find jobs automatically](#find-jobs-automatically)

**Reference**
- [Where your data lives](#where-your-data-lives)
- [Database migrations](#database-migrations)
- [Moving from GitHub to Supabase](#moving-from-github-to-supabase)
- [Environment variables](#environment-variables)
- [Config and profile files](#config-and-profile-files)
- [Bot scopes and the REST API](#bot-scopes-and-the-rest-api)
- [Host your own demo](#host-your-own-demo)
- [Update the README screenshots](#update-the-readme-screenshots)
- [Privacy](#privacy)
- [Contributing](#contributing)

---

## Why Deckhand

Job boards are built to keep you scrolling. Spreadsheets don't read job descriptions. Deckhand sits between the two.

- **New jobs wait in an Inbox.** Scraped roles, job-board searches and anything a bot finds land there first. You pass or keep each one with a single key, so your board only holds roles you chose.
- **Every job gets a fit score.** The AI checks a posting against your target titles, pay floor and location, then tells you why it's a strong fit or a stretch.
- **Applying takes minutes.** Deckhand writes a cover letter and tailors your resume from your real work history. Both export as ATS-safe Word files.
- **Claude can work your board.** Connect Claude (or any MCP client) and ask it to find roles, add them to your Inbox or prep you for an interview. Each bot gets its own key with only the permissions you grant, and nothing a bot does is permanent.
- **Your data stays yours.** It lives in your own Supabase database or a private GitHub repo. The only outside service that sees it is the AI provider you pick.
- **Use any model.** Anthropic, OpenAI, Gemini (which has a free tier), Grok, a local Ollama model or any OpenAI-compatible endpoint.

---

## Deploy to Vercel

**New to Vercel, Supabase or API keys?** Read [Before you start](docs/before-you-start.md) first. It explains each service in plain language and walks you through getting an AI key, which is the first thing setup asks for.

1. Press **Deploy with Vercel** at the top of this page. Vercel copies Deckhand into a new repo for you and sets up a free Supabase database.
2. Pick a password when Vercel asks. That's the only field.
3. Open your new site and sign in. The setup wizard walks you through the rest:
   - your AI key, which Deckhand checks and stores encrypted
   - your resume (PDF, Word or pasted text), which fills in the next steps for you
   - contact details, location and the jobs you're targeting
   - your profile and work history, which the AI uses when it writes for you
   - a checklist showing what the AI will work from and what's still missing

You can skip the AI key and resume steps and come back later. **Run setup again** under Settings > Profile walks you back through the wizard, starting from what you've already saved.

**What you need:** a Vercel account (you can make one during the deploy), a GitHub, GitLab or Bitbucket account for the copied repo, and an API key from your AI provider. You don't need a Supabase account, because the Vercel integration creates one for you.

**What it costs:** hosting and the database are free if Deckhand fits within Vercel's [Hobby plan](https://vercel.com/docs/plans/hobby) and Supabase's free plan (2 active projects, 500 MB of database each; see [Supabase pricing](https://supabase.com/pricing)). Your AI provider bills you for API use. A cover letter with Claude Sonnet costs a few cents. Supabase [pauses a free project](https://supabase.com/docs/guides/platform/free-project-pausing) after a week with almost no activity, so if you step away from your search, unpause it from the Supabase dashboard. Plan limits were checked in December 2026 and can change.

Scraping career pages doesn't run on Vercel. See [Find jobs automatically](#find-jobs-automatically) for the ways around that.

## Run it on your own machine

You need Node.js 22 or newer and pnpm.

```bash
git clone https://github.com/creativereason/deckhandAI.git
cd deckhandAI
pnpm install
node scripts/setup.mjs   # asks for your data store, password, profile and AI provider, then writes .env.local and data/
pnpm dev                 # http://localhost:3000
```

Just want to look around? `pnpm demo` runs the app in demo mode with a fictional candidate and a full job board. It needs no account, AI key or database, and nothing you change is saved. `pnpm demo dev` switches to a staff engineer's search, and `pnpm demo onboarding` starts from an empty account so you can see the setup wizard.

Want sample data of your own to start from? `node scripts/init-sample-repo.mjs` creates a GitHub data repo with a fictional candidate, a job board and scrape targets. To set things up by hand instead, copy `data/config.sample.json`, `data/profile.sample.json` and `data/jobs.sample.json` to the same names without `.sample`, then edit them in vim.

---

## How it works

1. **Find.** Jobs come in from the career pages you scrape, scheduled job-board searches, the chat assistant or a connected bot. All of them land in the Inbox.
2. **Triage.** Go through the Inbox one job at a time. <kbd>P</kbd> passes, <kbd>S</kbd> skips and <kbd>A</kbd> adds it to your prospects. Each job shows its fit score and a two-sentence summary.
3. **Apply.** Open a job to read the AI's take on it, chat about the role, and generate a cover letter or a tailored resume.
4. **Track.** Drag applications across the pipeline from Applied to Offer. The Today view shows your next steps, and declined applications stay out of the way until you ask for them.

<table>
<tr>
<td align="center" width="33%">
<a href="https://raw.githubusercontent.com/creativereason/deckhandAI/main/docs/screenshots/today--desktop.png"><img src="docs/screenshots/today--desktop.png" alt="Today view with a briefing, a next steps list, the pipeline funnel and the assistant panel" width="260"></a><br>
Today, with the assistant docked
</td>
<td align="center" width="33%">
<a href="https://raw.githubusercontent.com/creativereason/deckhandAI/main/docs/screenshots/inbox-triage--desktop.png"><img src="docs/screenshots/inbox-triage--desktop.png" alt="Inbox triage, one job at a time with pass, skip and add to prospects" width="260"></a><br>
Inbox triage
</td>
<td align="center" width="33%">
<a href="https://raw.githubusercontent.com/creativereason/deckhandAI/main/docs/screenshots/job-detail--desktop.png"><img src="docs/screenshots/job-detail--desktop.png" alt="Job detail with AI summary, notes, generation and a role-specific chat" width="260"></a><br>
Job detail and AI writing
</td>
</tr>
<tr>
<td align="center" width="33%">
<a href="https://raw.githubusercontent.com/creativereason/deckhandAI/main/docs/screenshots/board-pipeline-dark--desktop.png"><img src="docs/screenshots/board-pipeline-dark--desktop.png" alt="Pipeline board in dark mode" width="260"></a><br>
Dark mode
</td>
<td align="center" width="33%">
<a href="https://raw.githubusercontent.com/creativereason/deckhandAI/main/docs/screenshots/board-pipeline--mobile.png"><img src="docs/screenshots/board-pipeline--mobile.png" alt="Pipeline board on a phone, one stage at a time" width="130"></a><br>
On a phone
</td>
<td align="center" width="33%">
<a href="https://raw.githubusercontent.com/creativereason/deckhandAI/main/docs/screenshots/onboarding-step1-filled--desktop.png"><img src="docs/screenshots/onboarding-step1-filled--desktop.png" alt="The setup wizard" width="260"></a><br>
The setup wizard
</td>
</tr>
</table>

---

## What the AI does

Every feature runs through the provider you configure, so one key covers all of it.

- **Chat assistant.** A panel on every page, plus a chat on each job. Ask about your pipeline, paste a job URL to evaluate it, check for ghost jobs, start a scrape, or have it add, move and update jobs for you.
- **Fit scores.** Each job is scored against your target titles, pay floor and location, with the reasons spelled out.
- **Role summaries.** Every job gets a one or two sentence summary of the role and the company. New jobs get one automatically. Run `pnpm backfill:summaries` once to cover an older board.
- **Cover letters.** Drafted from your work history and the job description, streamed as it writes, editable in place and exported as a styled Word file or a PDF.
- **Tailored resumes.** Your summary and bullets are rewritten for the role in a single-column layout with real list markup, so ATS parsers read it cleanly. It exports as a Word file.

## Pick an AI provider

The setup wizard and AI & bots > Setup handle Anthropic, OpenAI, Gemini and Grok with just a key. Ollama and custom endpoints are set in AI & bots > Setup or in `data/config.json`.

| Provider | Default model | Notes |
|---|---|---|
| Anthropic | `claude-sonnet-4-6` | Needs a [Claude Console](https://platform.claude.com) account with credits. Claude Max, Ultra and Team plans include some; Free and Pro don't. |
| OpenAI | `gpt-6-luna` | Needs a [platform.openai.com](https://platform.openai.com/api-keys) account with credits. |
| Gemini | `gemini-3.5-flash-lite` | Free tier with a Google account. Get a key at [Google AI Studio](https://aistudio.google.com/api-keys). |
| Grok | `grok-4.3` | Get a key at the [xAI Console](https://console.x.ai). |
| Ollama | `llama3` | Runs locally with no key and no per-call cost. |
| Custom | your choice | Any OpenAI-compatible server, such as LM Studio or vLLM. |

AI & bots > Setup lists cheaper and newer models for each provider with their prices. Maintainers keep that list current with [docs/updating-ai-models.md](docs/updating-ai-models.md).

To set the provider in `data/config.json`:

```json
{
  "ai": {
    "provider": "ollama",
    "model": "llama3",
    "base_url": "http://localhost:11434/v1"
  }
}
```

`provider` is one of `anthropic`, `openai`, `gemini`, `grok`, `ollama` or `custom`. Gemini uses `https://generativelanguage.googleapis.com/v1beta/openai` as its `base_url` and Grok uses `https://api.x.ai/v1`. Anthropic and OpenAI leave it `null`. For Ollama, run `ollama pull llama3` once and `ollama serve` to start it.

The key goes in `.env.local` as `AI_API_KEY`. With the Supabase backend you can enter it in the app instead, in the setup wizard or under AI & bots > Setup. The app sends one short request to check it, then stores it in the `app_secrets` table, encrypted with AES-256-GCM using a key derived from the Supabase server key. It never goes into `config.json` or back to the browser. If you rotate the Supabase server key, enter the AI key again. An `AI_API_KEY` environment variable wins over a key saved in the app.

---

## Connect Claude and other bots

Chat agents and scripts can work your board through a narrow, audited door instead of holding your database or GitHub credentials. This needs the Supabase backend, which the one-click deploy sets up.

Create a key under **AI & bots > Bots**. The page gives you the command to connect Claude Code, which looks like this:

```bash
claude mcp add --transport http deckhand https://YOUR-HOST/api/mcp --header "Authorization: Bearer dk_…"
```

Claude on the web or desktop can connect the same way if your account has the **Request headers** option. In Customize > Connectors, choose Add custom connector, enter `https://YOUR-HOST/api/mcp`, pick No sign-in, and under Request headers add `authorization` with the value `Bearer dk_…`. Anthropic is still rolling that option out, and Deckhand has no OAuth sign-in yet, so if you don't see it, use Claude Code. Any other MCP client that can send a request header works too.

- **One key per bot.** The key is shown once and only a hash is stored. Revoke a bot and its next request is refused.
- **Scopes.** A new bot can read jobs and add to the Inbox. You can grant editing, triage and archiving one at a time.
- **Hard limits.** Bots can't delete or restore anything. Everything they add lands in the Inbox, duplicates are refused, and only `http(s)` links are accepted.
- **Audit trail.** Every change is recorded under the bot's name, and each bot is rate limited (120 requests a minute by default, set with `AGENT_RATE_LIMIT`).

For a step-by-step walkthrough with example prompts, see the [Claude quickstart](docs/claude-quickstart.md). The full list of scopes and the REST API are under [Bot scopes and the REST API](#bot-scopes-and-the-rest-api).

## Find jobs automatically

**Search from Deckhand.** Open the Inbox and choose its Find jobs tab. Deckhand builds searches from your target titles and location, shows what a run costs, and adds new openings to your Inbox. With an Anthropic, OpenAI or Grok key, that provider's own web search runs the searches on your key. Anthropic and OpenAI charge $10 per 1,000 searches, and Grok charges $5 per 1,000 searches or page visits. Pages read also count as tokens. OpenAI and Grok need a model that can search, and Deckhand tells you which one to pick. Gemini uses `BRAVE_SEARCH_API_KEY`, because [Google's terms](https://aistudio.google.com/docs/terms) don't allow saving links from its search the way Find jobs does. To skip those costs, the same page walks you through letting your own bot add jobs over MCP. This works on Vercel. When setup finishes with a key that can search, the wizard asks whether to run your first search, shows the cost, and runs it only if you tick the box.

**Watch companies.** Add a company's careers link to the list. If the link goes to a Greenhouse, Lever or Ashby job board, Deckhand reads that board directly, with no AI. It checks when you open your Inbox, at most once a day, or when you press Check now. Other companies are searched on the web by Find jobs. If a company's site hides which board it uses, paste the board's link instead. New matches go to the Inbox only, and never a job you already track, archived or passed on. A job that isn't remote must name your hub city, which you set under Settings > Profile. A run checks up to 30 companies and adds up to 25 new jobs per company. Watch companies needs the Supabase migration `20261230140000_company_checks.sql`, which runs on the next deploy. A GitHub data repo keeps its state in `data/watch-companies.json`.

**Scrape company career pages.** Add the companies you care about under Settings > Scraping, then run the scraper on a schedule or ask the chat assistant to "scrape for new jobs." The scraper uses Playwright and Chromium, which Vercel can't run, so scheduled scraping runs from GitHub Actions or your own machine. On a Vercel install the app hides the scrape options, and Settings has no Scraping tab. See [docs/scheduled-scraping.md](docs/scheduled-scraping.md).

```bash
npx playwright install chromium
node scripts/scrape-careers.mjs
```

To scrape on a schedule, copy the workflow in [docs/scheduled-scraping.md](docs/scheduled-scraping.md) into your private data repo. This repo doesn't ship the workflow, so your secrets never go near the shared upstream project.

**Search job boards on a schedule.** Deckhand can also search job boards and fill your Inbox with no effort from you, using GitHub Actions, cron or Claude Code's scheduler. See [docs/scheduled-job-search.md](docs/scheduled-job-search.md).

---

## Reference

### Where your data lives

The one-click deploy uses Supabase (Postgres). You can also keep everything in a private GitHub repo as JSON files, which needs no database but leaves out the bot features. Pick with `DATA_BACKEND`. When it's unset, Deckhand uses Supabase if `SUPABASE_URL` and a server key are present and `GITHUB_DATA_REPO` isn't.

On Supabase, archiving a job hides it but keeps the row, and restoring is a signed-in action. Every change is attributed to you, the scraper, a script or a bot. Each write touches one job's row, so two writers can't overwrite each other.

**Contacts.** **People** on the Board lists every company you're pursuing and your contacts at each. The People tab on a job lists your contacts at that company, names its postings mention, and LinkedIn searches you run yourself. Deckhand never signs in to LinkedIn or guesses an email address, and you send every message yourself. Contacts need the Supabase migration `20261231120000_contacts.sql`, which runs on the next deploy. A GitHub data repo keeps them in `data/contacts.json`. **Limit to this company** looks up its LinkedIn page with one Brave search, or takes a link you paste, so those searches show only people who work there. **Find people** searches the web and the company's own pages for recruiters and leaders, shows its cost first, and lists only people a source names. It needs an AI key, and works best with a Brave Search key.

### Database migrations

The first production deploy creates the tables. Before `next build`, Vercel runs `pnpm db:migrate`, which applies every file in `supabase/migrations/` the database hasn't recorded yet, in one transaction. A failed migration stops the deploy before new code goes live. Preview builds skip it because they share the production database. It does nothing for the GitHub backend, without a connection string, or when `DECKHAND_SKIP_MIGRATIONS=1`.

To run it by hand, set `SUPABASE_DB_URL` to the session pooler connection string (Supabase dashboard > Connect > Session pooler) and run `pnpm db:migrate`. While `GITHUB_DATA_REPO` is still set, run `DATA_BACKEND=supabase pnpm db:migrate`.

| Migration | What it adds |
|-----------|--------------|
| `init_jobs_and_documents` | the `jobs` table and `documents` (config, profile, scrape targets) |
| `soft_delete_jobs` | jobs are never physically deleted. Removing one sets `deleted_at`, and the server key has no DELETE privilege on `jobs` |
| `job_events` | an append-only history of every create, edit, move, archive and restore, written by a database trigger |
| `agents` | bot identities: name, scopes, a hash of the key and when it was revoked |
| `app_secrets` | an AI key entered in the app, stored encrypted |
| `contacts` | people you may write to at each company. Removing one really deletes it |

Row-level security is on with no policies, so only the server key can read or write.

If you applied migrations by hand in the SQL editor, the database has no migration history and `pnpm db:migrate` leaves it alone. Keep applying new files by hand, or record the ones you've applied so deploys take over. For example, after the first four:

```sql
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
insert into supabase_migrations.schema_migrations (version, name) values
  ('20261112120000', 'init_jobs_and_documents'),
  ('20261113120000', 'soft_delete_jobs'),
  ('20261114120000', 'job_events'),
  ('20261114130000', 'agents');
```

### Moving from GitHub to Supabase

1. Create a Supabase project, set `SUPABASE_DB_URL` in `.env.local` and run `DATA_BACKEND=supabase pnpm db:migrate`.
2. Add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to `.env.local`. The service-role key bypasses row-level security, so keep it server-side and never in a `NEXT_PUBLIC_` variable.
3. Preview the import with `pnpm migrate:supabase`. It reads your data repo and writes nothing.
4. Import with `pnpm migrate:supabase --apply`. Your GitHub data isn't changed, and running it again is safe.
5. Set `DATA_BACKEND=supabase` and restart. Set it back to `github` to roll back.

`--verify` compares the two without writing, and `--from-dir <dir>` imports from local JSON files.

The scheduled scripts (`scrape-careers.mjs`, `scrape-staffing.mjs`, `job-search.mjs`, `backfill-ai-summaries.mjs`) follow the same `DATA_BACKEND` setting. On Supabase they need `DATA_BACKEND`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in their environment. Switch every scheduled job at the same time as the app, or their results land in the wrong place.

### Environment variables

The one-click deploy needs only `APP_PASSWORD`. Locally, `node scripts/setup.mjs` writes `.env.local` for you.

| Variable | Required | Description |
|---|---|---|
| `APP_PASSWORD` | Yes | The password you sign in with |
| `COOKIE_SECRET` | Only without Supabase | Random 32+ character string for signing session cookies. With Supabase the app derives one from the server key |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | With Supabase | Server-side only. `SUPABASE_SECRET_KEY`, the name the Vercel integration uses, works too, and `SUPABASE_SERVICE_ROLE_KEY` wins when both are set |
| `GITHUB_TOKEN` | With a GitHub data repo | Personal access token with `repo` scope |
| `GITHUB_DATA_REPO` | With a GitHub data repo | `username/repo-name` of your private data repo |
| `GITHUB_DATA_BRANCH` | No | Branch to read and write (default `main`) |
| `DATA_BACKEND` | No | `github` or `supabase`. See [Where your data lives](#where-your-data-lives) for how it's picked when unset |
| `AI_API_KEY` | No | Your AI provider's key. With Supabase you can add it in the app instead |
| `AI_PROVIDER` | No | Overrides the provider in `config.json` |
| `AI_BASE_URL` | No | Ollama or custom endpoint base URL |
| `BRAVE_SEARCH_API_KEY` | No | Used by the job-board search script, and by "Evaluate a job" to find a readable copy of a posting it can't fetch (such as Workday). Skipped when unset |
| `AGENT_RATE_LIMIT` | No | Requests per minute per bot key (default 120) |
| `DECKHAND_SCRAPING` | No | `on` or `off` to say whether this host can run the scraper. Unset, Deckhand turns scraping off on Vercel and checks for Playwright's Chromium elsewhere |
| `DEMO_MODE` | No | `true` turns off sign-in and the scraper, for a public demo |
| `NEXT_PUBLIC_DEMO_MODE` | No | `true` shows the demo banner |

To deploy with a GitHub data repo instead of Supabase, use this button and set the variables in your Vercel project:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fcreativereason%2FdeckhandAI&env=GITHUB_TOKEN,GITHUB_DATA_REPO,APP_PASSWORD,COOKIE_SECRET&envDescription=Required%20environment%20variables%20for%20deckhandAI&envLink=https%3A%2F%2Fgithub.com%2Fcreativereason%2FdeckhandAI%23environment-variables)

### Config and profile files

`data/config.json` holds your contact details (`candidate`), job preferences (`preferences.titles`, `salary`, `locations`) and AI settings (`ai`). `data/profile.json` is your work history, strengths and writing rules, which the AI draws on for cover letters and resumes. The setup wizard writes both, and Settings edits them. See `data/config.sample.json` and `data/profile.sample.json` for every field.

### Bot scopes and the REST API

| Scope | Lets the bot |
|-------|--------------|
| `jobs:read` | list and read jobs |
| `jobs:add_pending` | add a job to the **Inbox (`pending`) only** |
| `jobs:edit` | change a small set of fields (see [`docs/agent-api.md`](docs/agent-api.md)) |
| `jobs:triage` | move a job between sections, including out of the Inbox |
| `jobs:archive` | archive (soft-delete) a job |

The MCP endpoint is `POST /api/mcp`. It exposes `list_jobs`, `get_job`, `add_pending_job`, `update_job`, `move_job` and `archive_job`, and a tool outside a bot's scopes isn't listed. The same operations are on a REST API at `/api/agent/v1`:

```bash
curl -H "Authorization: Bearer $DK" "https://YOUR-HOST/api/agent/v1/jobs?section=pending&limit=20"
curl -X POST -H "Authorization: Bearer $DK" -H "Content-Type: application/json" \
  -d '{"company":"Acme","role":"Designer","url":"https://example.com/jobs/1","notes":"..."}' \
  https://YOUR-HOST/api/agent/v1/jobs
```

Request shapes and error codes are in [`docs/agent-api.md`](docs/agent-api.md).

- **Use HTTPS.** Keys travel in a request header. Behind nginx or Caddy, let the `Authorization` header through.
- **Expose only what you must.** A bot on the same machine can use `localhost`. For bots elsewhere, use a private network such as Tailscale, or a tunnel that forwards only `/api/agent/` and `/api/mcp`.
- **Grant narrowly.** Start with read and add-to-Inbox. Treat everything a bot reads from a job posting as untrusted text.
- **Without Supabase** (such as the public demo) these routes answer `409` and expose nothing.
- **Known limits.** The rate limit is held in memory per server instance, and failed key attempts aren't rate limited yet.

### Host your own demo

1. Make a Supabase project just for the demo, apply the schema with `pnpm db:migrate`, and load the sample board with `pnpm demo:reset`. The samples are a fictional candidate, Alex Chen, a Director of Product Design in Austin.
2. Deploy with that project's Supabase settings, `DEMO_MODE=true` and `NEXT_PUBLIC_DEMO_MODE=true`. No password is needed.
3. Add the repo secret `DEMO_DATABASE_URL` with the demo project's session pooler connection string, then turn on the `Reset demo data` workflow. It resets the board every night, and you can run it by hand any time.
4. Use separate, low-limit keys for the demo's `AI_API_KEY` and `BRAVE_SEARCH_API_KEY`, since anonymous visitors can reach both.

`pnpm demo:reset` removes every job, its history, the profile, settings and scrape targets, then loads `data/*.sample.json` in one transaction. Bot keys and a saved AI key stay. It reads only `DEMO_DATABASE_URL` and never your board's own database settings, so an env file set up for your real board can't wipe it. To reset from the Supabase SQL editor instead, run `pnpm demo:reset --print` and paste what it prints.

The GitHub-repo version of the demo still works: point `GITHUB_DATA_REPO` at a public repo made with `node scripts/init-sample-repo.mjs`. Nothing resets it automatically.

### Update the README screenshots

The pictures in this README come from the demo data, so they never show anyone's real search. To retake them after a UI change:

```bash
pnpm exec playwright install chromium   # once per machine
pnpm screenshots:readme
```

It starts the app in demo mode on port 3791, opens each screen in Playwright at 2x, and writes over the files in `docs/screenshots/`. Stop any `pnpm dev` running in the same folder first, since Next.js allows one dev server per project. Then check the new pictures with `git diff --stat docs/screenshots` and commit the ones you want.

To shoot a demo that's already running, point it at that address:

```bash
pnpm demo                                                     # in one terminal
SCREENSHOT_URL=http://localhost:3000 pnpm screenshots:readme  # in another
```

The same works for a hosted demo, such as `SCREENSHOT_URL=https://deckhand-ai.vercel.app`, though a hosted demo shows its own data and the demo banner. The list of screens lives in `lib/readme-shots.ts`. A test fails if the README shows a screenshot that the list doesn't cover.

---

## Privacy

`jobs.json`, `config.json` and `profile.json` are gitignored. Your search, salary notes and work history stay in your own deployment. AI requests go from your server straight to the provider you configure and nowhere else.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) to get set up and [ROADMAP.md](ROADMAP.md) for what's planned.

## License

MIT
