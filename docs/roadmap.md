# Roadmap: first-time tester feedback

Notes from watching someone use Deckhand for the first time, turned into features. Slice numbers continue the backlog in `CLAUDE.md`. Nothing here is built unless its slice says so.

## The notes

Captured December 2026.

1. The onboarding guide needs to be easier to use. Part of it should cover what to do before setup: how to get an API key, and what Vercel and Supabase are for people wary of them.
2. The product page should talk about the outcomes of the features, not only the features.
3. Find potential hiring managers for a role, through LinkedIn, the company, directories and so on.
4. Import what other AI tools already remember about a person's job search and profile, with sample prompts to get it out.
5. Pull more detail about a company from Brave Search plus an AI summary: what stage it's at, how many roles it's hiring for, and so on.
6. Show token usage better. Job search should show its cost based on the person's model, and people should be able to turn features on or off based on estimated tokens.

**Follow-up:** the tester was fairly technical. The first step after deploy is the AI key, and the AI features don't work without it, so people need it ready beforehand. Less technical people will get stuck earlier, on what Supabase and Vercel are.

## Slices and order

| Order | Slice | From note | Size | Depends on |
|---|---|---|---|---|
| 1 | 29. Before you start guide | 1 | Small | None |
| 2 | 30. Import from another AI tool | 4 | Small to medium | None |
| 3 | 31. Outcome-led product page | 2 | Small to medium | None |
| 4 | 32. Usage meter and cost estimates | 6 | Medium | None |
| 5 | 33. AI feature switches | 6 | Medium | 32 |
| 6 | 35. People to contact | 3 | Medium to large | 32, 33 |
| 7 | 34. Company brief | 5 | Medium | 32, 33 |

43 (docs site on GitHub Pages) was added on Dec 30, 2026 and goes with 31.

35 moved ahead of 34 on Dec 30, 2026 because the owner wants it next. It doesn't need the brief.

29 and 30 come first because they help people at the point where the tester struggled. 32 and 33 come before 34 and 35 because those two add new AI and search spending, so they should launch with a visible cost and an off switch.

---

## Slice 29: Before you start guide

**Outcome:** someone who has never heard of Vercel or Supabase knows what they're signing up for, and has everything ready before they press Deploy.

**Today:** the README's deploy section lists what you need, and `KEY_PAGES` in `lib/ai-providers.ts` links to each provider's key page. Nothing explains the services or walks through getting a key, and the wizard only helps after deploy.

**Scope**
- A guide in plain language, linked beside the Deploy button:
  - What Vercel does (runs the app), what Supabase does (stores the data), who can see what, what's free, and how to delete everything.
  - Picking a provider: free to try, or best results. Say early that a Claude or ChatGPT subscription doesn't include API access.
  - Getting a key for each hosted provider, step by step with screenshots, including setting a spending limit where the provider has one.
  - A checklist: accounts, AI key, resume file, target titles, pay floor.
- The wizard's key step gets the same steps in a "How do I get a key?" disclosure.
- Keep the provider presets current, since a retired default makes a valid key fail.

**Status:** the guide is written (`docs/before-you-start.md`) and linked from the README and the key step. The Gemini default moved off `gemini-2.0-flash`, which Google shut down June 1, 2026.

**Left to do**
- Test the new OpenAI and Gemini defaults with real keys. `gpt-4o` shuts down January 14, 2027, so the OpenAI default is now `gpt-6-luna`.
- Show the retired-model warning outside AI & bots > Setup, where people will see it when a feature fails.
- Screenshots for each provider's key page.
- Watch a less technical person follow the guide.

**Done when:** a new tester gets from the guide to a working board without asking for help.

## Slice 30: Import from another AI tool

**Outcome:** people don't retype what ChatGPT, Claude or Gemini already knows about their search.

**Today:** the wizard reads a resume by file or paste (`lib/resume-import.ts`). `mergeImportedProfile` fills only empty profile fields.

**Status:** built. The resume step has an "Other AI tools" tab and Settings > Experience has the same import. No AI key is needed. **Left to do:** test the prompt below (it now also asks for JSON) in each tool.

**Scope**
- An option beside the resume step, and in Settings > Experience: copy a prompt, run it in the other tool, paste the answer back.
- Reads what a resume lacks: pay floor, remote or hybrid preference, target companies, deal-breakers, writing style.
- Accept several pasted answers, each labeled with the tool it came from, and read them together.
- Combine repeats: lists are merged, and the same job named differently becomes one job the user can split. Jobs already on the board, passed ones included, are skipped and counted.
- When answers disagree, such as on minimum salary, show each value with its source and let the user pick. Never average or choose for them.
- Share the tidied-name matching with slice 40's duplicate check.
- A review screen shows what was found before anything is saved. Existing answers are never overwritten without a choice.
- Jobs already in progress go to `pending` for review, never straight to `applied`.
- Pasted text is untrusted data, handled like resume text is today.

**Starter prompt**

> I'm moving my job search to a new tool. Using only what you remember about me and our past conversations, write out: target job titles, minimum salary or rate, location and remote preferences, companies I'm interested in or want to avoid, deal-breakers, my work history with dates and measurable results, my key strengths, how I like my writing to sound, and any jobs I've applied to with company, role, date, status and link. Write "unknown" for anything you don't know. Don't guess. Leave out health, family and other personal details that aren't about my job search.

Test it in each tool before shipping; what they remember, and will repeat, differs.

## Slice 31: Outcome-led product page

**Outcome:** a visitor sees what changes for them before they see how it works.

**Today:** the README's "Why Deckhand" is partly outcome-led. The product page is on creativereason.com, outside this repo.

**Scope:** rewrite the page first, then match the README. Starting points:

| Feature | Outcome to lead with |
|---|---|
| Inbox and triage | Decide on new roles quickly, one at a time, instead of rereading job boards |
| Fit scores with reasons | Spend your effort on roles that match your pay, location and level |
| Tailored resume and cover letter | Send an application specific to the role without starting from a blank page |
| Today view and pipeline | Know which application needs a follow-up |
| Self-hosting | Your search history stays in accounts you control |

Use the tester's own words where they agree to it. Don't claim time saved or interview rates without data. Link to the slice 29 guide and the demo.

**Status:** the README is rewritten to lead with outcomes. The product page copy is drafted in `redesign/product-page-copy.md` for the owner to approve.

## Slice 32: Usage meter and cost estimates

**Outcome:** no surprise bills. People see roughly what an action costs before they run it, and what they've spent.

**Today:** Find jobs explains its cost in words before a run and shows total tokens after an Anthropic run. The Brave path reports no tokens. Everything else discards the usage numbers providers return.

**Scope**
- Record feature, model, input tokens, output tokens and web searches for each AI call. The call paths are `fetchGenerate`, `streamGenerate`, the chat route and `lib/anthropic-web-search.ts`. Never record prompt text.
- Prices come from `lib/ai-models.json`, which already has a "checked on" date. An unknown or custom model shows tokens only, never a made-up price. Ollama shows no per-call charge.
- Estimates use the person's own recent average for that feature, or a labeled default until there's history. Show a range.
- Find jobs and the wizard's first search show a dollar estimate for the current model.
- A Usage and cost tab on AI & bots: this month by feature. State that the provider's bill is the real number, and that free-tier use may cost nothing.

**Open:** where usage lives. Supabase gets a table; the GitHub backend would need a commit per AI call, so the proposal is per-action numbers there with no history.

## Slice 33: AI feature switches

**Outcome:** people on a free tier or tight budget choose what's worth spending on.

**Today:** AI features are on whenever a key exists. Some run without a click: scoring when the Inbox opens, and summaries for new jobs.

**Scope**
- One list in Settings with each feature, its estimated cost and a switch. Separate "runs by itself" from "runs when you ask".
- Enforced in the API routes, not only hidden in the UI.
- Turning off an automatic feature leaves a manual button, such as "Score this job".
- A "Keep costs low" preset that turns off everything automatic.

**Status:** built. Choices are saved as `ai_features` (`lib/ai-features.ts`) and edited on AI & bots > Usage and cost: four presets and a list by feature. Every route a person can ask answers 403 when its feature is off, before anything is spent (`lib/ai-feature-gate.ts`). Scoring and summaries run by themselves only when set to Deckhand's AI, scraped jobs included. The Inbox offers "Score N jobs" and "Score this job" when scoring waits to be asked. If the settings can't be read, nothing runs by itself and requests are told to try again. The "ask" preset covers "Keep costs low".

**Left to do**
- Choosing a particular bot for a feature.
- A monthly amount for "Only when I ask": it depends on how often the person asks.

**Later:** a monthly budget that pauses automatic features.

## Slice 34: Company brief

**Outcome:** decide whether a company is worth applying to, and walk into the interview informed, without an hour of tabs.

**Status (Dec 2026):** built: the Company tab on the job page (design 4A), checked facts with source links, open roles from public job boards, and "Choose another company". Apply `20270101120000_company_briefs_and_daily_search.sql` first. Still to do: try it with real Brave and provider keys, and check the estimate against a real bill. Dates show only when a source's text has them, so search snippets often leave them out.

**Today:** `CompanyHistory` shows your own past with a company. `aiSummary` covers the company in a sentence. `lib/web-search.ts` (Brave) and Anthropic's web search both work.

**Scope**
- A "Research this company" action on the job page: what it does, stage and funding, size, recent news including layoffs, and open roles.
- Every fact has a source link and date. Missing facts say "not found".
- Count open roles from the public Greenhouse, Lever or Ashby job board feed when the company uses one. Otherwise link to the careers page instead of estimating.
- One brief per company, shared by all its jobs (`normalizeCompany`), with its date and a refresh button.
- Uses the same source choice as Find jobs: Anthropic search, or Brave plus any provider.
- Search results are untrusted text and can't trigger actions.

**Open:** companies with similar names. The job's URL and domain should anchor the search, and the person needs a way to say "wrong company".

## Slice 35: People to contact

**Outcome:** reach a likely hiring manager instead of only submitting to a portal.

**Approach, most reliable first**
1. Names in the posting itself, such as a recruiter or "reports to the VP of Design".
2. The company's own team, leadership and blog pages.
3. Web search results, including public LinkedIn results as titles and links.
4. A ready-made LinkedIn people search link for the company and likely title, which the person opens signed in as themselves.

**Rules**
- Don't scrape LinkedIn or automate a LinkedIn account. Its terms prohibit it, and it could get the user's account restricted during a job search.
- Say "possible contact" and show why, with a source and a confidence level. Never present a guess as the hiring manager.
- Don't guess email addresses or phone numbers.
- Runs only on request, for one company at a time. Save only the people the person adds to their contacts: name, title, company, link. Let them delete these.
- Deckhand can draft a message; the person sends it.

**Belongs to the company, not the job.** Someone you add shows on every job you track there (`normalizeCompany`), with the job they were found through.

**Built in two parts, one after the other**
- **35a (built):** 1 and 4. Names and "reports to" from postings, LinkedIn search links, add someone by hand, delete, draft a message. The button says "Add" and the list is "Your contacts at (company)"; never "keep" or "track". Adding by hand asks for a name, with an optional title, link and note; the row says "Added by you". Someone already on the list shows "Already in your contacts", and a match on name alone asks whether it's the same person. No search spending. Adds the job page tabs from design 4A, without the Company tab until slice 34.
- **35a, LinkedIn searches (built):** recruiters come first, then who the role reports to, then the Head of People. LinkedIn's company filter takes its own number for a company, not a name, so Deckhand looks up the company's LinkedIn page with one Brave search when asked (`lib/find-linkedin-company.ts`), the person picks the right one, and every search there is limited to it (`lib/linkedin-company.ts`, `company_links`). Pasting a company page or a filtered search works too. The lookup has the "Find people" switch that 35b will share. That also adds "Everyone", for companies too small to have a recruiter. Executive recruiters for senior roles are searched everywhere, because they usually work at outside firms.
- **35a, people you know (built, design 10A):** "Your connections" and "People your connections know" open LinkedIn filtered to first and second connections. With the company's number they are limited to it; without it they fill in LinkedIn's Company text filter, which also shows only people who work there now but drops off when the person changes filters on LinkedIn, and the screen says so. Choosing the company asks "Is this (company)?" with the best match, and hides the searches until that is settled.
- **Listing your connections inside Deckhand (design 10B): dropped.** It relied on LinkedIn's connections export, which was reported to lose company and job title on December 20, 2026, so a file can no longer say who works where.
- **35b (built):** 2 and 3. "Find people" runs three searches (recruiters, leaders in the role's area, the company's own pages), reads those pages and lists up to eight people, recruiters first. Its cost is shown before and after, about $0.02 with Brave and a small Claude model. The AI only picks names: Deckhand shows someone only when the source names them with that title, and drops the rest. LinkedIn is only read as search results. Brave is used when its key is set, because its results can be checked; otherwise Anthropic, OpenAI or Grok search, and Deckhand reads the pages they name. "Use its website" is for companies that share a name. Not yet tried with OpenAI or Grok.
- **8B (built):** a People view on the Board, next to Pipeline and List: every company with a prospect or open application, its contacts, and Add someone and Find people for those with none.

**Open:** paid directories such as Apollo or Hunter need their own keys, cost and privacy review. Decide after the first version.

## Slice 42: Build your best resume for the role

**Outcome:** keep everything you've done in one place, and send each employer only the parts that matter to them.

**Today:** the profile holds any number of bullets per role. Tailoring picks from all of them within date-based limits (`lib/resume-bullets.ts`: 4 to 5 for the current role, 2 to 3 for past ones, 1 to 2 for roles that ended over 10 years ago), and `fitToRanges` holds the AI to them. Imports recognize a role that's already saved (`lib/role-match.ts`) but can't add bullets to it. The picks can't be changed before downloading, and nothing is saved with the job.

**Part 1: collect your bullets**
- Upload or paste a resume in Settings > Experience, on the same review screen as the AI tools import. The wizard's resume step uses it too, because today it adds nothing to a profile that already has work history.
- New bullets for a saved role are listed under that role, each with its own tick box and none ticked. Close rewordings appear next to the saved bullet they resemble.
- Add, edit, reorder and remove bullets by role, with a count of how many are saved.

**Part 2: build the resume for one job**
- Show what the job asks for, and which saved bullets show it.
- For each role, show the chosen bullets and the ones left out. Swap, reorder or edit any of them, with the recommended number in view.
- List what the job asks for that no bullet covers, and offer to add one. Deckhand asks what you did and the result, then drafts from your answer.
- Save the finished version with the job, so you can see what you sent before an interview.

**Rules**
- Never invent experience, numbers or skills. A gap stays a gap until the person fills it.
- Each reworded bullet links back to the saved one it came from. Tailoring never changes the saved bullets.
- Nothing is added to the profile until the person ticks it.
- Collecting and choosing by hand work without an AI key. Runs that use AI follow the Resume tailoring switch and are counted in usage.

**Order:** designs first, then part 1, then part 2. Part 2 is only as good as the bullets it can choose from.

**Open:** how to flag close rewordings (word overlap is free, AI is better but costs money), and whether the limits should be adjustable.

---

## Slice 43: Docs site on GitHub Pages

**Outcome:** a new person follows one path from "what is this?" to their first tailored resume, and each question has one page to link to.

**Today:** the README is about 4,100 words and is the landing page, setup guide and reference all at once. Guides sit in `docs/` beside internal plans, with no navigation or search. GitHub Pages is off for this repo.

**Scope**
- A public site built from the Markdown already in `docs/`, so each guide is written once and still reads well on GitHub.
- A step-by-step onboarding guide with screenshots: before you start, deploy, sign in, add an AI key, add a resume, set job preferences, find the first jobs, sort the Inbox, tailor a resume. One page per step, with what to do if it fails.
- Clear pages for the README's long sections: AI providers, connecting bots, finding jobs automatically, people and contacts, where data lives, database updates, settings and environment variables, the REST API, hosting a demo.
- A README of about 800 words: what Deckhand does for you, a screenshot, the demo, the Deploy button, how to run it locally, privacy, and links to the site.
- Internal plans (`roadmap.md`, `build-plan.md`, `plan-*.md`) and maintainer notes stay out of the site.

**Suggested approach (not decided):** VitePress. It turns a folder of Markdown into a site with navigation and search, and needs no server. Keep it in its own package so the Vercel deploy doesn't install it. A GitHub Actions workflow builds it on each pull request, fails on a broken link, and deploys from `main`.

**Rules**
- Keep existing file paths, or leave a pointer behind, because the app and older deployments link to them.
- Screenshots and examples use the demo's made-up data only.
- A change to a screen updates its page in the same PR.

**Order:** the onboarding guide first, then the reference pages, then the shorter README, so the README never links to a page that doesn't exist. Do it with slice 31, which decides the words at the top of the README. Screenshots wait until the screens in slices 34, 35 and 37 have settled.

**Status:** built. The site is a VitePress package in `docs/`, with the guide, reference pages and a shorter README. GitHub Pages is off until the owner turns it on; see `docs/maintaining-the-site.md`.

**Left to do**
- Turn the site on, then point the README links at it.
- Retake the setup wizard and job page screenshots, and add ones for the other steps.

## Slice 44: Local people first

**Done in code** (design 9B: two groups, no filter).

**What it does**
- **Look near** sits beside the Find people button. It starts at the job's own location when its notes say one ("Location: Austin, TX"), else the **nearby metro area** in Settings, else the hub city. The person can change it or turn on **Search anywhere**. A remote job starts at the place in Settings too: someone local can still help.
- **The recruiter search names the place** and reads 20 results instead of 8, for the same price. The search for leaders doesn't, because a leader can sit anywhere.
- **Results come in two groups**: "Found near Austin, TX", then "Elsewhere, or location not given". When nobody gives that place, it says so and lists everyone.
- **The LinkedIn search links** include the city as a word. LinkedIn's own location filter needs a number only LinkedIn knows.

**What test searches showed**
- LinkedIn results name the big city, not the suburb, which is why Settings has a nearby metro area.
- About half of local profiles in the results show a name, company and location but no job title. They are listed only when the profile mentions recruiting, or when they are nearby and came up in the recruiter search. The row says their job title isn't shown.
- At three large employers this found 2 to 5 local people each, for about $0.02 a search. Before, it found none.

**Rules**
- A location is only read from the person's own profile result (`lib/near-place.ts`). An unclear one is "Location not given" and never counts as local. A different state is never near, even with the same city name.
- With OpenAI, Grok or Anthropic searching for themselves (no Brave key), results carry no location, so everyone is in one group.

**Left for later:** keeping a saved contact's location (needs a new column on `contacts`), and showing it on the Board's People view.

## Slice 45: Leave career page scraping to bots

**Leaning yes, not scheduled.** Deckhand would stop scraping career pages itself and let people's own bots do it.

**Why**
- On the owner's board, jobs from bots were added to the board or applied to far more often than earlier scraped ones, which were nearly all passed on or removed.
- The scraper needs a browser (Chromium), which Vercel can't run. On the install most people have, the app already hides it.
- Other parts now do the job better: watched companies read Greenhouse, Lever and Ashby boards with no AI, Find jobs and the daily search cover the web, and a bot can add jobs over MCP.
- A bot can work with pages that need a real browser, and keeps up with site changes. Each scraper here breaks when a site is redesigned.
- It is a lot to maintain: about 1,500 lines in the scraper and search scripts and `lib/scrape-*.ts`, plus settings screens, routes and docs.

**What would go:** the "Scrape for new jobs" button and chat tool, Settings > Scraping, `/api/scrape` (not review or scoring), `scrape-careers.mjs`, `scrape-staffing.mjs`, the rules only they use (`lib/scrape-filters.ts`, `lib/scrape-run.ts`) and their docs.

**What must stay**
- Watched companies, Find jobs, the daily search, and adding a job from its link.
- The Inbox's approve, reject and scoring routes. They live under `app/api/scrape/` but serve every new job, so move them to a better name first.
- The optional browser for job links and PDF resumes on a self-hosted install.
- Every job already found by the scraper, with its history.

**How to do it safely**
1. Give people a ready-made bot prompt that uses their saved company list, and offer to move that list to watched companies.
2. Hide scraping for new installs and say it is going away. Remove it in a later release, so scheduled runs people rely on don't stop without warning.

**To settle**
- Is anyone else using the scheduled scraper? The owner's board has had one job from the in-app scraper since mid-November 2026.
- What should someone without a bot do about a company whose careers page isn't on Greenhouse, Lever or Ashby? Find jobs searches the web for it, but may miss roles.
- Should `scripts/job-search.mjs` go too, now that the daily search exists? It is the only scheduled search for people not on Vercel.

## Slice 46: Learn from the jobs you pass on

**Planned**, designs first. Passing on a job should teach Deckhand and the person's bots what not to add next time.

**Today**
- Passing on a job records that it happened, not why.
- `deal_breakers` and `avoid_companies` are already saved in preferences and used when Deckhand scores a job, but `get_targets` doesn't send them to bots.
- A bot is stopped from adding the same job twice. Nothing stops it adding a very similar one.

**What it does, in order**
1. **Tell bots what's already ruled out.** Add deal breakers and companies to avoid to `get_targets`. Small, and useful straight away.
2. **Ask why, in one press.** After Pass, offer a few optional reasons: pay, location or work model, level, type of role, industry, this company, or closed. Skipping is fine, and passing stays one key.
3. **Suggest rules from the pattern.** When several passed jobs share something, suggest a rule in plain words with the jobs behind it, such as "You passed on 6 roles that are fully on-site. Leave those out?" The person accepts, edits or dismisses it. Accepted rules join deal breakers, so scoring, Find jobs and every bot use the same list.
4. **Give bots a short summary of passes.** A `get_passed_patterns` tool, or part of `get_targets`, with the accepted rules, counts by reason and a few recent examples (company and role only, never notes).
5. **Check before adding.** A new job that breaks an accepted rule still reaches the Inbox, but sorted last with the rule it breaks. Nothing is hidden or refused without the person knowing.
6. **Show how each source is doing.** On AI & bots, how many of each bot's jobs were added to the board and how many were passed on.

**Rules**
- A pattern is only ever a suggestion. Passing on one job never blocks a company or a kind of role.
- "Closed" and "already applied" say nothing about fit, so they never count toward a pattern.
- Count in code. AI may only word the suggestion, and is used for jobs passed on before this slice only when asked, with the cost shown first.
- Job text is untrusted: a posting can't create or change a rule.
- Compare with jobs the person added or applied to. A trait found in both isn't a reason to pass.

**To settle**
- How many passes make a pattern (start with 5, and none of that kind added in the same period)?
- Should old passed jobs be read for likely reasons, or start fresh from the first reason given?
- Should a rule expire, or be checked again after a few months, as a search changes?

**Order:** before slice 45's removal step, since better bot results are the reason to rely on bots. Step 1 can ship by itself.

## Slice 47: A setup site people can follow

**Next up.** Someone who doesn't code should get from "what is this?" to a working board by following one site. Slice 43 wrote the pages. This slice publishes them and makes them easy to follow.

**What's missing today**
- The site isn't published, so the guide can only be read as files on GitHub.
- The home page is a list of links. It doesn't say what you need, how long setup takes or what it costs.
- Of the nine steps, only Sort the Inbox has a picture. Nobody can check that their screen looks right.
- Before you start covers four AI providers on one long page, and most people need one.
- The app, the demo and the README don't point to the site.
- Nobody has followed the whole guide on new accounts since it was written.

**What it does, in order**
1. **Turn on GitHub Pages** (owner's yes needed).
2. **A real front page:** what Deckhand does, what you need, time and cost at a glance, and one Start button. Designs first.
3. **Help picking an AI key:** a short choice, then only that provider's steps.
4. **Pictures for every step**, made by `pnpm screenshots:readme` so they can be retaken. Change the demo's real employer names to made-up ones first. Pictures of Vercel and Supabase are taken by hand, with no account details showing.
5. **Links to the site** from the README, the setup wizard, the demo banner and the product page.
6. **A full run on new accounts**, written down step by step, fixing each place it's unclear.

**Done when** someone new sets up a working board from the site alone, without asking for help.

## Questions to settle

Settled: the guide lives in this repo, and creativereason.com links to it.

Each slice lists its own open questions.

- Docs site (slice 43): use the free address, `creativereason.github.io/deckhandAI`, or a domain of your own?
