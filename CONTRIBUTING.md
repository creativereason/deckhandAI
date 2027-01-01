# Contributing to deckhandAI

Thanks for your interest. deckhandAI is a personal tool built for public use. Contributions are welcome, especially bug fixes, scraper improvements, setup feedback and documentation.

---

## Ground rules

- Keep it self-hosted. Anyone should be able to run their own copy on free plans, with their own AI key.
- Two data backends, one set of rules. Supabase (Postgres) is the default for the one-click deploy and is required for bots. A private GitHub repo of JSON files still works for people who don't want a database. Job rules live in `lib/job-ops.ts` and `lib/agent-job-ops.ts`, and both backends must pass the contract suite in `lib/__tests__/helpers/job-repository-contract.ts`.
- No lock-in. AI generation must work with any OpenAI-compatible endpoint.
- Nothing is permanently deleted. Archiving is a soft delete, and bots can only add to the Inbox unless the user grants more.
- Keep the setup path simple. A new user should be running in under 10 minutes.

---

## Getting started

You need Node.js 22 or newer and pnpm.

```bash
git clone https://github.com/creativereason/deckhandAI.git
cd deckhandAI
pnpm install
pnpm demo                # the app with sample data, no accounts or keys needed
```

To run it against your own data, use `node scripts/setup.mjs` and then `pnpm dev`. [Run it on your own machine](docs/reference/settings.md#run-it-on-your-own-machine) has the details.

---

## Update the screenshots

The pictures in the README and docs come from the demo data, so they never show anyone's real search. To retake them after a UI change:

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

The docs site is covered in [Maintaining the docs site](docs/maintaining-the-site.md).

---

## What to work on

Check the [open issues](https://github.com/creativereason/deckhandAI/issues) first, especially ones labeled `good first issue`. Good areas for contributions:

- **Setup feedback.** If you got stuck deploying or connecting a bot, [tell us where](https://github.com/creativereason/deckhandAI/issues/new?template=setup-feedback.yml). That's the most useful thing a new user can send.
- **Scraper targets.** New target formats such as Greenhouse, Lever and Workday variants.
- **AI provider support.** Testing and fixing generation and job search with different providers.
- **Accessibility.** Bug reports from keyboard and screen reader users.
- **Documentation.** Setup guides, troubleshooting and example configs.

---

## Pull requests

- Open an issue before starting significant work so we can agree on direction.
- Keep PRs focused, one thing per PR.
- Run `pnpm verify` before opening a PR. It runs the type check, lint, the design token and contrast checks, unit tests with coverage, and the Playwright e2e suite.
- `data/jobs.json`, `data/config.json` and `data/profile.json` are gitignored. Never commit personal data files.

---

## Code style

- TypeScript everywhere in `app/`, `components/` and `lib/`.
- Scripts in `scripts/` use ES modules (`.mjs` or `"type": "module"`).
- New behavior starts with a failing test. `CLAUDE.md` describes the test order and quality gates the project follows.

---

## What this project is not trying to be

- A multi-user or team platform
- An ATS or HR system
- A hosted service or SaaS offering

If your contribution pushes in those directions, it's better suited as a fork.
