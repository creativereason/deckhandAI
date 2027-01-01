# Step 3: Sign in

## What to do

1. Open your site's address.
2. Type the password you chose during the deploy and press **Sign in**.

![Sign in page with the Deckhand logo, a password box and a Sign in button](../screenshots/setup-sign-in--desktop.png)

## What you should see

The first time, a setup window opens with the title **Welcome to deckhandAI**. It has eight steps:

| Setup step | Covered here in |
|---|---|
| Your AI key | [Add an AI key](ai-key.md) |
| Bring in your resume or other notes | [Add your resume](resume.md) |
| Contact details, location and target jobs | [Set job preferences](preferences.md) |
| Your profile and work history | [Add your resume](resume.md) |
| Check your setup | [Find your first jobs](first-jobs.md) |

You can skip the AI key and resume steps and come back later.

## If it fails

- **"Incorrect password":** check the `APP_PASSWORD` setting. In Vercel, open your project and go to **Settings > Environment Variables**. If you change it, redeploy. On your own computer it's in `.env.local`.
- **The setup window doesn't open:** it only opens while your name isn't saved. Open **Settings** and press **Run setup again**.
- **The page doesn't load after a break:** Supabase may have paused your free project. Resume it from the Supabase dashboard.

**Next step:** [Add an AI key](ai-key.md).
