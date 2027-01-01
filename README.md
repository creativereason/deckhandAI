# deckhandAI

**A job search assistant you host yourself.** Deckhand helps you decide which roles are worth your time, apply with a resume written for each one, and see what to do next. You bring the AI key, so there's no Deckhand subscription.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fcreativereason%2FdeckhandAI&project-name=deckhand&repository-name=deckhand&env=APP_PASSWORD&envDescription=Pick%20a%20password.%20You%20will%20use%20it%20to%20sign%20in%20to%20Deckhand.&envLink=https%3A%2F%2Fgithub.com%2Fcreativereason%2FdeckhandAI%23deploy-to-vercel&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22supabase%22%2C%22productSlug%22%3A%22supabase%22%2C%22protocol%22%3A%22storage%22%7D%5D)

**[Try the live demo](https://deckhand-ai.vercel.app)** with no sign-up. It's a shared board with sample data that resets every night.<br>
**[Read the product overview](https://creativereason.com/deckhandai/)** for the story behind it.

[![Pipeline board with Prospects, Applied, Screening, Interview and Offer columns](docs/screenshots/board-pipeline--desktop.png)](docs/screenshots/board-pipeline--desktop.png)

If Deckhand helps your search, a star helps other job seekers find it.

## What changes for you

- **Decide on new roles quickly.** Found jobs wait in an Inbox, one at a time. Pass or add each with a single key, instead of rereading job boards.
- **Spend effort where it counts.** Each job gets a fit score against your titles, pay floor and location, with the reasons.
- **Skip the blank page.** Deckhand drafts a cover letter and tailors your resume from your real work history, as Word files that applicant tracking systems can read. You check it and send it.
- **Know what to follow up.** The Today view shows your next steps, and the pipeline shows where each application stands.
- **Hold on to your history.** Your search lives in accounts you control.

It can also search for openings, watch company job boards, help you find people at a company, and let Claude or another bot work your board. Use Anthropic, OpenAI, Gemini (which has a free tier), Grok, a local Ollama model or any OpenAI-compatible endpoint.

## How it works

1. **Find.** Jobs come in from searches, companies you watch, the assistant or your own bot. New finds wait in the Inbox.
2. **Sort.** Pass on each one or add it to your prospects.
3. **Apply.** Open a job, ask about the role, and draft a cover letter or a tailored resume.
4. **Follow up.** Move applications from Applied to Offer.

## Deploy to Vercel

**New to Vercel, Supabase or API keys?** Follow the [setup guide](https://creativereason.github.io/deckhandAI/before-you-start), which has a picture for each screen in Deckhand. It explains each service in plain language and walks you through getting an AI key, which is the first thing setup asks for.

1. Press **Deploy with Vercel** above. Vercel copies Deckhand into a new repo for you and sets up a free Supabase database.
2. Pick a password when Vercel asks. That's the only field.
3. Open your new site, sign in, and follow the setup wizard.

Hosting and the database can run on free plans. Your AI provider bills you for use. The [deploy step](docs/guide/deploy.md) has the limits and what to do if it fails. Already keeping data in GitHub? See [moving to Supabase](docs/reference/database-updates.md#moving-from-github-to-supabase).

## Run it on your own machine

You need Node.js 22 or newer and pnpm.

```bash
git clone https://github.com/creativereason/deckhandAI.git
cd deckhandAI
pnpm install
node scripts/setup.mjs   # asks questions, then writes .env.local
pnpm dev                 # http://localhost:3000
```

Just want to look around? `pnpm demo` runs the app with a fictional candidate and a full job board. It needs no account, AI key or database. [More ways to run it](docs/reference/settings.md#run-it-on-your-own-machine).

## Privacy

Your search, salary notes and work history are stored in your own deployment, not with Deckhand's makers. Your host and database provider hold that data. The AI provider you choose receives what each task needs, such as your resume when it writes a cover letter. Searches go to your provider or to Brave. Deckhand never signs in to LinkedIn, and you send every message yourself. [Where your data lives](docs/reference/data-and-privacy.md).

## Documentation

Easiest to read on the [docs site](https://creativereason.github.io/deckhandAI/). The same pages are here on GitHub:

**Get started, step by step**

1. [Before you start](docs/before-you-start.md)
2. [Deploy](docs/guide/deploy.md)
3. [Sign in](docs/guide/sign-in.md)
4. [Add an AI key](docs/guide/ai-key.md)
5. [Add your resume](docs/guide/resume.md)
6. [Set job preferences](docs/guide/preferences.md)
7. [Find your first jobs](docs/guide/first-jobs.md)
8. [Sort the Inbox](docs/guide/inbox.md)
9. [Tailor a resume](docs/guide/tailor.md)

**Look something up**

- [AI providers and cost](docs/reference/ai-providers.md)
- <a id="connect-claude-and-other-bots"></a>[Use Deckhand from Claude](docs/claude-quickstart.md) and [connect other bots](docs/reference/bots.md)
- <a id="find-jobs-automatically"></a>[Find jobs automatically](docs/reference/finding-jobs.md)
- [People and company research](docs/reference/people.md)
- <a id="where-your-data-lives"></a>[Data and privacy](docs/reference/data-and-privacy.md)
- <a id="database-migrations"></a><a id="moving-from-github-to-supabase"></a>[Database updates and moving from GitHub](docs/reference/database-updates.md)
- <a id="environment-variables"></a>[Settings and environment variables](docs/reference/settings.md)
- [REST API and MCP server](docs/agent-api.md)
- [Host a demo](docs/reference/hosting-a-demo.md)

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) to get set up and [ROADMAP.md](ROADMAP.md) for what's planned.

## License

[MIT](LICENSE)
