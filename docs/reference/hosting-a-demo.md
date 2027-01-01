# Host a demo

1. Make a Supabase project just for the demo, apply the schema with `pnpm db:migrate`, and load the sample board with `pnpm demo:reset`. The samples are a fictional candidate, Alex Chen, a Director of Product Design in Austin.
2. Deploy with that project's Supabase settings, `DEMO_MODE=true` and `NEXT_PUBLIC_DEMO_MODE=true`. No password is needed.
3. Add the repo secret `DEMO_DATABASE_URL` with the demo project's session pooler connection string, then turn on the `Reset demo data` workflow. It resets the board every night, and you can run it by hand any time.
4. Use separate, low-limit keys for the demo's `AI_API_KEY` and `BRAVE_SEARCH_API_KEY`, since anonymous visitors can reach both. When either one runs out, visitors see a message that the demo's free allowance is used up. A Gemini key on the free tier stops at its daily limit instead of billing you; Brave bills past its free monthly credit unless you set a limit in its dashboard.

`pnpm demo:reset` removes every job, its history, the profile, settings and scrape targets, then loads `data/*.sample.json` in one transaction. Bot keys and a saved AI key stay. It reads only `DEMO_DATABASE_URL` and never your board's own database settings, so an env file set up for your real board can't wipe it. To reset from the Supabase SQL editor instead, run `pnpm demo:reset --print` and paste what it prints.

The GitHub-repo version of the demo still works: point `GITHUB_DATA_REPO` at a public repo made with `node scripts/init-sample-repo.mjs`. Nothing resets it automatically.
