# Where your data lives and privacy

## Storage

The one-click deploy uses Supabase (Postgres). You can also keep everything in a private GitHub repo as JSON files, which needs no database but leaves out the bot features.

Pick with `DATA_BACKEND`. When it's unset, Deckhand uses Supabase if `SUPABASE_URL` and a server key are present and `GITHUB_DATA_REPO` isn't.

On Supabase:

- Archiving a job hides it but keeps the row. Restoring is something only you can do, signed in, from **Deleted jobs** on the Board.
- Every change is attributed to you, the scraper, a script or a bot.
- Each write touches one job's row, so two writers can't overwrite each other.

## Who receives your data

- Your search, salary notes and work history are stored in your own deployment. `jobs.json`, `config.json` and `profile.json` are gitignored.
- Your host and database provider, such as Vercel and Supabase, hold and handle that data.
- AI requests go from your server straight to the provider you set up. It receives what each task needs, such as your resume when it writes a cover letter.
- When you search, the search service receives the search words. That is your AI provider's search or Brave.

[Before you start](../before-you-start.md#is-it-safe) covers two settings worth checking about AI training.

## Move or delete

- [Move from GitHub to Supabase](database-updates.md#moving-from-github-to-supabase)
- [Delete everything](../before-you-start.md#can-i-delete-everything-later)
