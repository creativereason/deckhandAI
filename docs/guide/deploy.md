# Step 2: Deploy

This makes your own private copy of Deckhand. It takes about five minutes.

## What to do

1. Go to the [Deckhand page on GitHub](https://github.com/creativereason/deckhandAI#deploy-to-vercel) and press **Deploy with Vercel**.
2. Sign in to Vercel, or create a free account.
3. Vercel asks where to put your copy of the code. Use your GitHub, GitLab or Bitbucket account.
4. Approve the free Supabase database when Vercel offers it. You don't need a Supabase account, because the Vercel integration creates one for you.
5. Pick a password. It's the only field Deckhand asks for.
6. Wait for the build to finish, then open your new site.

## What you should see

A page with the Deckhand logo and a password box.

## What it costs

- Hosting and the database are free if Deckhand fits within Vercel's [Hobby plan](https://vercel.com/docs/plans/hobby) and Supabase's free plan (2 active projects, 500 MB of database each; see [Supabase pricing](https://supabase.com/pricing)).
- Your AI provider bills you for API use. A cover letter with Claude Sonnet costs a few cents.
- Supabase [pauses a free project](https://supabase.com/docs/guides/platform/free-project-pausing) after a week with almost no activity. If you step away from your search, unpause it from the Supabase dashboard.

Plan limits were checked in December 2026 and can change.

## If it fails

- **The build stops on a database step.** The first production deploy creates the tables before it builds the app. A failed update stops the deploy. Read the build log in Vercel, and see [Database updates](../reference/database-updates.md).
- **The build stops on the schedule.** The weekday morning search uses [Vercel Schedules](https://vercel.com/docs/schedules), which is in beta and available on every Vercel plan. If the build log names `schedules`, remove the `functions` and `schedules` parts of `vercel.json` in your copy and deploy again. Only the daily search stops working.
- **Still stuck?** [Open a setup issue](https://github.com/creativereason/deckhandAI/issues/new?template=setup-feedback.yml) and say where you got stuck.

Scraping company career pages with a browser doesn't run on Vercel. [Find jobs automatically](../reference/finding-jobs.md) lists the ways around that.

Want to run it on your own computer instead? See [Run it on your own machine](../reference/settings.md#run-it-on-your-own-machine).

**Next step:** [Sign in](sign-in.md).
