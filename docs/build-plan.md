# Build plan: slices 29 to 41

How the work in [roadmap.md](roadmap.md) and the unfinished steps of [plan-find-jobs-onboarding.md](plan-find-jobs-onboarding.md) get built. Designs come first; no feature code starts until its design is approved.

Designs: https://claude.ai/artifact/RdCxvC1ZwEBtGbCVYYoVRx (private to the owner). Source: `redesign/mockups/`, built from the real `components/ui` with `node redesign/mockups/build.mjs <out-dir>`.

## Design decisions

| # | Screen | Slices | Recommended | Approved |
|---|---|---|---|---|
| 1 | Import from another AI tool | 30 | 1A, a tab in the resume step, taking several pasted answers | Dec 30, 2026 |
| 2 | AI usage and switches | 32, 33 | 2C, which is 2B plus bot choices, with a who-does-it list underneath | Dec 30, 2026 |
| 3 | Find jobs, daily search, watched companies | 37, 38 | 3A, plus 3C when a bot does the searching | Dec 30, 2026 |
| 4 | Company brief and people to contact | 34, 35 | 4A, tabs on the job page | Dec 30, 2026 |
| 5 | Model shutting down | 29 | Both 5A and 5B | Dec 30, 2026 |
| 6 | Use your own bot | 40 | 6B as the overview, 6C as the shared work list, 6A as the help page, plus Add a bot | Dec 30, 2026 |

## Order

Slices in one wave don't depend on each other. Each slice is a branch in its own worktree, combined into one PR per wave.

| Wave | Slices | Waits for |
|---|---|---|
| 1 | 29 model warning, 30 import, 32 usage recording and estimates, `Switch` component, 40 bot tools for targets and duplicates, 41 AI & bots page and redirects | Designs 1, 2, 5, 6 |
| 2 | 33 AI switches, 36 search with OpenAI, Grok and Gemini keys, 38 watch companies, 40 scoring for bots and the bot screens | Wave 1, designs 3 and 6 |
| 3 | 19 see and restore deleted jobs, then 35 people to contact (35a, then 35b) | Wave 2, design 4, and a design for 35b |
| 4 | 34 company brief, 37 daily search | Wave 3 |
| 5 | 31 README and product page copy, new screenshots, and 43 docs site on GitHub Pages with a shorter README | Wave 4 |

Wave 2 status: slices 33 (AI switches), 36 (OpenAI and Grok search), 38 (watch companies) and the rest of 40 (`score_job`, the shared work list, per-bot numbers and the bot screens) are built. Not yet tried: real OpenAI and Grok keys, and connecting Duet, Muse or Grok. Slices 34 and 37 are not in wave 2; they wait for wave 4, after people to contact.

Slice 37 (daily search) is built: it uses Vercel Schedules, not Vercel Cron. Still to try: a real deployment. See [scheduled-job-search.md](scheduled-job-search.md).

Wave 3 status: slice 19 and 35a (contacts per company, the job page tabs, names from postings, LinkedIn search links, message drafts) are built. 35a needs the migration `20261231120000_contacts.sql`. 35b (Find people) and 8B (the People view on the Board) are built.

39 (Storybook and design tokens, in a git stash) is left alone until its owner says to continue it.

The Find jobs work builds on the Inbox tab from `feat/rail-find-jobs` (PR #64 plus one commit that isn't pushed).

## Wording

Never use the phrase "needs you" (or "what needs you") in the app, docs or mockups. The Today list is called "Next steps".

6D is shelved: too complicated.

## Slices 32 and 33: where cost numbers come from

The amounts in mockups 2A to 2C are made-up examples. The app shows real ones or says it doesn't know.

- **Tokens:** recorded from the usage numbers each provider returns with every answer, never guessed from text length.
- **Prices:** the bundled `lib/ai-models.json`, refreshed at most once a day from OpenRouter's public model list (no key, nothing about the user is sent). If that fails or a model isn't in it, the bundled price is used. Every price shows the date it was checked. A refreshed price more than 10 times higher or lower than the bundled one is ignored.
- **Web searches:** counted separately for Anthropic ($10 per 1,000) and Brave ($5 per 1,000, with $5 of free credit a month, about 1,000 searches). The Brave credit is applied to the month's total, and the page shows how much of it is used. Searches made outside Deckhand with the same Brave key can't be seen.
- **Before there's any use:** no monthly amount. Show the cost of one use as a labeled "typical" figure.
- **After that:** the monthly estimate uses the person's own average per feature and how often they use it, and says how many days it's based on.
- **Unknown or custom models:** tokens only, never a price. Ollama: no charge.
- **Choosing a model:** compare what the person's own last 30 days would have cost on each listed model. Which models are listed stays a tested, hand-kept list, because a model can be cheap and still fail at tool calls. The current recommended one is marked.
- The provider's bill is always the real number. Individual Anthropic accounts can't use its cost reporting API, so Deckhand can't read the bill.

## Slice 41: an AI & bots page

AI settings move out of Settings into their own page in the main menu (menu label "AI"), so Settings is only about the person.

| Tab | Holds | Comes from |
|---|---|---|
| Overview | How a job moves (6B), with today's numbers, bot status, cost and key | New |
| Bots | Bots and waiting work (6C), Add a bot, Who does what (6A) | Settings > Agents |
| Usage and cost | 2C | New |
| Setup | AI key, provider, model, web search service | Settings > AI Setup and Search |

- Settings keeps Profile, Experience, Export style, and Scraping on self-hosted installs.
- Find jobs becomes an Inbox tab. Watched companies live there.
- Old addresses (`/settings/model`, `/settings/agents`, `/settings/search`, `/find-jobs`) redirect, and links and docs that name the old tabs are updated.
- Build the page and redirects first in wave 1, so the new screens are built once, in the right place.
- `/api/agents` keeps its own rule: a signed-in session, never an agent key.

## Slice 40: your own bots find, Deckhand holds it together

The main path: one or more bots such as Duet, Muse or Claude search (Indeed, the web) on their own plans and schedules, and Deckhand removes duplicates and scores what's left.

**Several bots at once.** Deckhand is the shared list. Bots never talk to each other; each reads from and writes to Deckhand with its own key. This makes it practical to use free monthly usage from more than one tool.

- Deckhand can't start a bot or see how much free usage it has left. It can only see when a bot last checked in, so a quiet bot is shown as quiet, with a possible reason, never a stated one.
- Work left over by one bot stays open for the others, or goes to Deckhand's AI if the user picked that.
- Text one bot writes is untrusted data to the next.

What bots can't do today, and what gets built:

| Gap | Build |
|---|---|
| No tool returns target titles, pay floor or location, so people copy them into the bot's instructions, where they go stale | `get_targets`, under a new read-only scope. Never returns contact details, work history or keys |
| To avoid duplicates, a bot has to load every job with its full notes | `check_duplicates`: send a list of company, role and link, get back which are already tracked and where. No AI |
| Duplicates match on an exact link or an exact company and role | Match on tidied names too ("Sr." and "Senior", "Inc", punctuation). Near matches are reported as possible duplicates, never dropped silently |
| Links from job alert emails carry tracking codes, so the same job has a different link each time | Strip known tracking parameters before comparing and saving |
| Two bots could summarize or score the same job | `get_waiting_work` lists what needs doing within the bot's scopes, and `claim_work` holds an item for one bot for a short time, then releases it. Finished work is never redone |
| Nothing shows how each bot is doing | Last check-in, added, kept and repeats removed for each bot, from `agents.last_used_at` and `job_events`. Repeats need a small count of refused adds, which aren't logged today |
| Scoring waits until someone opens the Inbox | `score_job` under the existing `jobs:evaluate` scope, with a daily limit per bot. Never rescores a job that has a score |

The Work waiting list on the Bots page has a Summarize button: it fills in the summary of bot-added jobs that have none, using the same rule as the count.

`docs/claude-quickstart.md` says Claude uses your target titles and profile when it searches. That isn't true until `get_targets` exists, so fix the page in the same change.

Test the connection steps with each bot named on the connect screen before listing it there.

## Who does what

| Work | Model |
|---|---|
| Split slices, write interfaces and the first failing test, review every diff, run the gates | Opus (orchestrator) |
| Logic with several parts: usage recording, provider search calls, company brief, import parsing, migrations | Sonnet |
| Well-specified pieces: UI from an approved mockup, price math, `Switch` and its styleguide entry, job board feed parsers, fixtures, docs | Haiku |

Rules for every delegated task:
- The brief names the files to read, the files it may change, the tests to pass and the approved mockup.
- Tests come first, in ZOMBIES order.
- A task that fails review twice moves up one model.
- Anything touching auth, keys, stored data or fetching outside URLs is reviewed line by line by the orchestrator.
- `pnpm verify` passes before a wave is offered for review.

## What needs the owner

Only these. Everything else proceeds without asking.

1. The five design choices above.
2. Pushing a branch or opening a PR, once per wave, with screenshots of what changed.
3. Real OpenAI and Gemini keys to test the new defaults. `gpt-4o` shuts down January 14, 2027.
4. The product page copy, since the page lives on creativereason.com.

## Defaults used unless told otherwise

- Usage history is stored on Supabase only. The GitHub backend shows the cost of each action with no history, since saving it would take a commit per AI call.
- Company briefs start from the job's own link so similar names don't get mixed up, and "Choose another company" fixes a wrong match.
- People to contact starts with names from the posting and a LinkedIn search link (35a). Searching company pages and the web follows right after (35b).
- Every new AI feature launches with a visible estimate and a switch.
- The daily search runs on Vercel Schedules, on weekday mornings.
