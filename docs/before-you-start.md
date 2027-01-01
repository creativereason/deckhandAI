# Before you start

Read this before you press **Deploy**. It covers what to have ready, what each account is for, and how to get the one thing people get stuck on: an AI key.

You don't need to know how to code.

## Your checklist

- [ ] **An AI key.** [Get one below](#get-your-ai-key). Do this first, because it's the first thing Deckhand asks for.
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

**Paying for a chat app usually isn't enough.** A regular ChatGPT, Claude or Gemini subscription is separate from the key Deckhand needs. A few higher-priced plans include some credit, noted below.

### Which one should I pick?

| | Upfront cost | Can it search for jobs inside Deckhand? | Good for |
|---|---|---|---|
| [Google Gemini](#google-gemini) | None on the free tier | Only with an extra Brave Search key | Trying Deckhand without paying |
| [Anthropic (Claude)](#anthropic-claude) | $5 minimum | Yes, with nothing else to set up | The full set of features from one key |
| [OpenAI](#openai) | $5 minimum | Yes, on your key, at $10 per 1,000 searches | People who already have an OpenAI developer account |
| [Grok (xAI)](#grok-xai) | Prepaid credits | Yes, on your key, at $5 per 1,000 searches or page visits | People who already use xAI |

Not sure? Start with **Gemini** if you don't want to pay yet and are comfortable with the free-tier privacy note above. Choose **Anthropic** if you want Deckhand to find jobs for you. You can switch later in **AI & bots > Setup**.

### Google Gemini

1. Go to [Google AI Studio](https://aistudio.google.com/api-keys) and sign in with your Google account.
2. If a key is already listed, copy it. Otherwise choose **Create API key** and follow the prompts.
3. Save the key somewhere safe, such as a password manager.

You don't need to add a card for the free tier. It limits how much you can use per minute and per day, so if Deckhand reports a limit, wait and try again. A new key can take about a minute to start working.

### Anthropic (Claude)

1. Sign in or create an account at the [Claude Console](https://platform.claude.com). This is separate from the Claude chat app.
2. Open [Billing](https://platform.claude.com/spending/billing) and buy credits. The minimum is $5. Credits expire after a year and aren't refundable.
3. Open [Spend limits](https://platform.claude.com/spending/spend-limits) and set a monthly limit you're comfortable with.
4. Open [API keys](https://platform.claude.com/keys/api-keys) and choose **Create key**. If it offers other ways to connect first, choose **Somewhere else**.
5. Name it "Deckhand". For **Scope**, pick a workspace such as the default one, not **Organization**, which won't work with Deckhand. If you set an expiry date, you'll need a new key when it passes.
6. Copy the key right away. It's shown only once.

**On a Claude Max, Ultra or Team plan?** Your plan may include [monthly API credits](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers). Claim them in Claude's billing settings before you buy any. The Pro plan doesn't include them.

### OpenAI

1. Sign in at the [OpenAI platform](https://platform.openai.com). You may need to verify a phone number.
2. Open **Billing** and buy credits. The [minimum is $5](https://help.openai.com/en/articles/8264778). **Auto-recharge may be on by default**, so turn it off if you don't want automatic charges.
3. Open [API keys](https://platform.openai.com/api-keys) and create a key named "Deckhand". Set a monthly limit on it if you're offered one.
4. Copy the key and save it somewhere safe.

**On a ChatGPT Pro or Business plan?** You may be able to claim [API credits](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions).

### Grok (xAI)

1. Create an account at the [xAI Console](https://console.x.ai) and add credits.
2. Open **API Keys** and create a key named "Deckhand".
3. Copy it right away. It's shown only once.

### Optional: a Brave Search key

You can skip this if you chose Anthropic, OpenAI or Grok, which search on your key. OpenAI and Grok need a model that can search, and Deckhand tells you which one to pick. Gemini needs this key, because Google's terms don't allow saving links from its search.

[Brave Search](https://brave.com/search/api/) charges $5 per 1,000 searches and includes $5 in free credits each month, so about 1,000 searches a month are free. Anthropic's and OpenAI's built-in search cost $10 per 1,000, and Grok's cost $5 per 1,000 searches or page visits. All of them also use some AI tokens to read the results. If you have both keys, choose between them in **AI & bots > Setup**. Only the official OpenAI and xAI addresses get these searches. A custom address uses Brave or nothing.

1. Sign up at [Brave Search API](https://brave.com/search/api/) and choose the **Search** plan.
2. Create an API key and copy it.
3. After you deploy, open your project in Vercel and go to **Settings > Environment Variables**. Add `BRAVE_SEARCH_API_KEY` with your key as the value, then redeploy.

You can do this any time.

### Keep your key private

Anyone who has your key can spend your credits. Paste it only into Deckhand's setup screen, never into an email, chat or public page. If it leaks, delete it on the provider's site and make a new one.

## What happens when you deploy

1. Press **Deploy with Vercel** on the [Deckhand page](https://github.com/creativereason/deckhandAI#readme) and sign in.
2. Vercel asks where to put your copy of the code, sets up the Supabase database, and asks for the password you chose.
3. When it finishes, open your new site and sign in with that password.
4. **The first screen asks for your AI key.** Pick your provider, paste the key, and choose **Check and save key**. Deckhand tests it, then stores it encrypted.
5. Upload your resume. Check what Deckhand filled in, then finish setup.

No key yet? Choose **Skip for now** and add it later in **AI & bots > Setup**.

### If your key doesn't work

- **"The provider turned this key down":** copy the whole key again, with no spaces, and check that you picked the matching provider. If a Gemini key is brand new, wait a minute.
- **A message about credit, balance or quota:** add credits on the provider's site. For the Gemini free tier, wait for the limit to reset.
- **A message that the model isn't found:** choose a current model in **AI & bots > Setup**.

---

Prices, plan terms and menu names were checked in December 2026 and can change.

**Next step:** [Deploy Deckhand](guide/deploy.md).
