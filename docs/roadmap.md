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
| 6 | 34. Company brief | 5 | Medium | 32, 33 |
| 7 | 35. People to contact | 3 | Medium to large | 32, 33, 34 |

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
- Runs only on request, for one job at a time. Save only the contacts the person keeps: name, title, company, link. Let them delete these.
- Deckhand can draft a message; the person sends it.

**First version:** 1 and 4 only. They need no search spending and show whether people use it.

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

## Questions to settle

Settled: the guide lives in this repo, and creativereason.com links to it.

Nothing else is open across slices. Each slice lists its own.
