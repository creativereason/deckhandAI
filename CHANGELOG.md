# Changelog

## 0.2.0 (unreleased)

The first release meant for people other than its author. You can deploy your own Deckhand in a few minutes, fill your profile from a resume, and let Claude work your board.

### Get started faster

- **One-click Vercel deploy.** The Deploy with Vercel button asks for one thing, a password. Vercel's Supabase integration creates the database, and the first production deploy creates the tables (#52, #53, #55).
- **A setup wizard.** The first sign-in walks you through your AI key, your resume, contact details, location, target jobs and the profile the AI writes from. You can run it again from Settings > Profile (#56, #57, #58, #59).
- **Resume import.** Upload a PDF or Word file, or paste the text, and the wizard fills in the steps that follow (#57).
- **Try it with no accounts.** `pnpm demo` runs the app locally with sample data and no keys.

### Find jobs

- **Find jobs page.** Deckhand builds searches from your target titles and location and adds new openings to your Inbox. Claude runs the web searches with an Anthropic key, and other providers use Brave Search. The page shows what a run costs before you start it, and the wizard can run your first search for you (#62).
- **Target companies.** Settings > Search takes an optional list of companies, and each run searches up to three of their careers sites (#63).
- **Scraping only where it can run.** Vercel can't run the Playwright scraper, so those installs hide the scrape options and say why (#61).

### Bots and Claude

- **MCP server and agent API.** Claude and other MCP clients can read jobs and add to your Inbox with a scoped key. Bots can't delete or restore anything, and every change is recorded under the bot's name (#34, #35, #36, #37, #39).
- **Claude quickstart.** A new page walks through connecting Claude with example prompts ([docs/claude-quickstart.md](docs/claude-quickstart.md)).

### Data

- **Supabase backend.** Jobs live one row each in Postgres, with soft delete and an append-only change history. The GitHub JSON backend is still supported, and `pnpm migrate:supabase` moves your data across (#22, #32, #33).

### Board and inbox

- **Inbox and triage view.** New jobs wait in an Inbox, and you keep or pass each one with a single key (#23, #42, #43, #44, #46, #49).
- **Redesign.** One design system across every screen, with an app shell, light and dark themes and WCAG AA contrast checks (#45, #41).
- **AI role summaries** on cards and job pages (#14).

### Fixes

- Fonts are self-hosted, so builds never fetch Google Fonts (#54).
- Duplicate company and role pairs can no longer change the wrong job (#51).
- The chat no longer goes silent on large batches (#24).

## 0.1.0

The first public version: a board, cover letters and resume tailoring with any AI model, career page scraping, DOCX and PDF export, and a demo with nightly reset.
