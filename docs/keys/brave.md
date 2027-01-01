# Get a Brave Search key

Optional. You need this to search for jobs with a Gemini key, because Google's terms don't allow saving links from its search. Anthropic, OpenAI and Grok keys can search without it.

## What to do

1. Sign up at [Brave Search API](https://brave.com/search/api/) and choose the **Search** plan.
2. Create an API key and copy it.
3. After you deploy, open your project in Vercel and go to **Settings > Environment Variables**. Add `BRAVE_SEARCH_API_KEY` with your key as the value, then redeploy.

You can do this any time.

## What it costs

Brave charges $5 per 1,000 searches and includes $5 in free credits each month, so about 1,000 searches a month are free. Anthropic's and OpenAI's built-in search cost $10 per 1,000, and Grok's cost $5 per 1,000 searches or page visits. All of them also use some AI tokens to read the results. If you have both keys, choose between them in **AI & bots > Setup**. Only the official OpenAI and xAI addresses get these searches. A custom address uses Brave or nothing.

If you add a card, set a spending limit in your Brave account so a busy month can't surprise you.

## Keep it private

Anyone who has your key can use it. Put it only in your Vercel settings, or in `.env.local` on your own computer. If it leaks, delete it on Brave's site and make a new one.

---

Prices, plan terms and menu names were checked in December 2026 and can change.

**Next step:** go back to [your checklist](../before-you-start.md#your-checklist), or [deploy Deckhand](../guide/deploy.md) if everything is ready.
