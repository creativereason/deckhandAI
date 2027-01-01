# Database updates

## How updates run

The first production deploy creates the tables. Before `next build`, Vercel runs `pnpm db:migrate`, which applies every file in `supabase/migrations/` the database hasn't recorded yet, in one transaction. A failed update stops the deploy before new code goes live.

Preview builds skip it because they share the production database. It does nothing for the GitHub backend, without a connection string, or when `DECKHAND_SKIP_MIGRATIONS=1`.

To run it by hand, set `SUPABASE_DB_URL` to the session pooler connection string (Supabase dashboard > Connect > Session pooler) and run `pnpm db:migrate`. While `GITHUB_DATA_REPO` is still set, run `DATA_BACKEND=supabase pnpm db:migrate`.

## What each update adds

| Migration | What it adds |
|-----------|--------------|
| `init_jobs_and_documents` | the `jobs` table and `documents` (config, profile, scrape targets) |
| `soft_delete_jobs` | jobs are never physically deleted. Removing one sets `deleted_at`, and the server key has no DELETE privilege on `jobs` |
| `job_events` | an append-only history of every create, edit, move, archive and restore, written by a database trigger |
| `agents` | bot identities: name, scopes, a hash of the key and when it was revoked |
| `app_secrets` | an AI key entered in the app, stored encrypted |
| `ai_usage` | what each AI and search request used, as counts only |
| `agent_targets_scope` | lets a bot be allowed to read what to search for |
| `company_checks` | when each watched company was last checked |
| `search_services` | records OpenAI and Grok searches in usage |
| `agent_work` | the shared work list and score limits for bots |
| `contacts` | people you may write to at each company. Removing one really deletes it |
| `find_people_usage` | records Find people in usage |
| `company_briefs_and_daily_search` | company briefs and the days the daily search ran |

Row-level security is on with no policies, so only the server key can read or write.

## If you applied updates by hand

If you ran them in the SQL editor, the database has no update history and `pnpm db:migrate` leaves it alone. Keep applying new files by hand, or record the ones you've applied so deploys take over. For example, after the first four:

```sql
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
insert into supabase_migrations.schema_migrations (version, name) values
  ('20261112120000', 'init_jobs_and_documents'),
  ('20261113120000', 'soft_delete_jobs'),
  ('20261114120000', 'job_events'),
  ('20261114130000', 'agents');
```

## Moving from GitHub to Supabase

1. Create a Supabase project, set `SUPABASE_DB_URL` in `.env.local` and run `DATA_BACKEND=supabase pnpm db:migrate`.
2. Add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to `.env.local`. The service-role key bypasses row-level security, so keep it server-side and never in a `NEXT_PUBLIC_` variable.
3. Preview the import with `pnpm migrate:supabase`. It reads your data repo and writes nothing.
4. Import with `pnpm migrate:supabase --apply`. Your GitHub data isn't changed, and running it again is safe.
5. Set `DATA_BACKEND=supabase` and restart. Set it back to `github` to roll back.

`--verify` compares the two without writing, and `--from-dir <dir>` imports from local JSON files.

The scheduled scripts (`scrape-careers.mjs`, `scrape-staffing.mjs`, `job-search.mjs`, `backfill-ai-summaries.mjs`) follow the same `DATA_BACKEND` setting. On Supabase they need `DATA_BACKEND`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in their environment. Switch every scheduled job at the same time as the app, or their results land in the wrong place.
