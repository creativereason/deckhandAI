# Before you start

Read this before you press **Deploy**. It covers what to have ready, what each account is for, and how to get the one thing people get stuck on: an AI key.

You don't need to know how to code.

## Your checklist

- [ ] **An AI key.** [Get one below](#get-your-ai-key). Do this first, because it's the first thing setup asks for.
- [ ] **A GitHub, GitLab or Bitbucket account.** Free. GitHub is a fine choice if you have none of them.
- [ ] **A Vercel account.** Free. You can create it during the deploy.
- [ ] **A password for your Deckhand.** You make this up. Use one you don't use elsewhere.
- [ ] **Your resume** as a PDF, Word file or text. Deckhand uses it to fill in most of the setup.
- [ ] **Your targets:** the job titles you want, the lowest pay you'd accept, and where you'd work.

You don't need to sign up for Supabase. The deploy sets it up for you.

## What are all these services?

Most job sites keep your data in their account. With Deckhand, you run your own private copy, and these services each do one part of that.

| Service | What it does for you | Think of it as |
|---|---|---|
| **GitHub** | Holds your copy of Deckhand's code. Your jobs and resume aren't stored here. | The blueprint |
| **Vercel** | Runs Deckhand and gives it a web address. | The building |
| **Supabase** | Stores your jobs, profile and settings in a database. | The filing cabinet |
| **AI provider** | Reads job posts, scores them, and drafts resumes and cover letters. | The assistant you call when you need one |

### Is it safe?

- **Who can open my board?** Anyone with its web address and your password, so choose a strong password.
- **Do Deckhand's makers see my data?** No. Your copy runs in your accounts and doesn't send your data to us.
- **Do these companies hold my data?** Yes. Supabase stores it, Vercel handles it while the app runs, and your AI provider receives what each task needs, such as your resume when it writes a cover letter.
- **Can it be used to train AI?** Check two settings:
  - **Vercel:** on the free plan, [Vercel's terms](https://vercel.com/legal/terms) let it use content on its service to train AI, and share it for that purpose. You can opt out in your Vercel team's settings. We suggest doing that before you add your resume.
  - **Google Gemini:** on the free tier, Google [uses your content to improve its products](https://ai.google.dev/gemini-api/docs/pricing). On the paid tier it doesn't.

### What does it cost?

- **Vercel:** free on the [Hobby plan](https://vercel.com/docs/plans/hobby), which is for personal, non-commercial use.
- **Supabase:** free to start. It [pauses free projects](https://supabase.com/docs/guides/platform/free-project-pausing) after about a week with almost no activity. Your data is kept, and you can resume it from the Supabase dashboard.
- **AI:** depends on the provider you choose next.

### Can I delete everything later?

Yes. This is permanent, so save anything you want to keep first.

1. In Vercel, open **Storage**, select your Supabase database, then choose **Settings > Delete Database**. This [deletes it from Supabase too](https://supabase.com/docs/guides/troubleshooting/how-to-delete-vercel-linked-projects-9d08aa).
2. Open your Deckhand project in Vercel, then choose **Settings > General > Delete Project**.
3. Delete the AI key on your provider's site.
4. Delete the copied repository on GitHub.

## Get your AI key

An AI key is a long password that lets Deckhand use an AI service on your behalf. You can track jobs by hand without one. Fit scores, summaries, resume reading, cover letters and the assistant all need it.

**Paying for a chat app usually isn't enough.** A regular ChatGPT, Claude or Gemini subscription is separate from the key Deckhand needs. A few higher-priced plans include some credit, noted on each provider's page.

### Which one should I pick?

<KeyPicker />

| | Upfront cost | Can it search for jobs inside Deckhand? | Good for |
|---|---|---|---|
| [Google Gemini](keys/gemini.md) | None on the free tier | Only with an extra Brave Search key | Trying Deckhand without paying |
| [Anthropic (Claude)](keys/anthropic.md) | $5 minimum | Yes, with nothing else to set up | The full set of features from one key |
| [OpenAI](keys/openai.md) | $5 minimum | Yes, on your key, at $10 per 1,000 searches | People who already have an OpenAI developer account |
| [Grok (xAI)](keys/grok.md) | Prepaid credits | Yes, on your key, at $5 per 1,000 searches or page visits | People who already use xAI |

Not sure? Start with **Gemini** if you don't want to pay yet and are comfortable with the free-tier privacy note above. Choose **Anthropic** if you want Deckhand to find jobs for you. You can switch later in **AI & bots > Setup**.

Most people need only one of these pages:

- [Get a Google Gemini key](keys/gemini.md)
- [Get an Anthropic (Claude) key](keys/anthropic.md)
- [Get an OpenAI key](keys/openai.md)
- [Get a Grok (xAI) key](keys/grok.md)

Chose Gemini and want Deckhand to find jobs? Add a [Brave Search key](keys/brave.md) too. You can do that later.

### Keep your key private

Anyone who has your key can spend your credits. Paste it only into Deckhand's setup screen, never into an email, chat or public page. If it leaks, delete it on the provider's site and make a new one.

Key not working? See [Add an AI key](guide/ai-key.md#if-it-fails).

---

Prices, plan terms and menu names were checked in December 2026 and can change.

**Next step:** [Deploy Deckhand](guide/deploy.md).
