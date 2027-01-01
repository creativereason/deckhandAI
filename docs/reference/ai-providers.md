# AI providers and cost

Bring your own AI key. There is no Deckhand subscription. Your provider bills you for what you use.

To get a key, follow the steps for [Gemini](../keys/gemini.md), [Anthropic](../keys/anthropic.md), [OpenAI](../keys/openai.md) or [Grok](../keys/grok.md).

## Providers

The setup wizard and **AI & bots > Setup** handle Anthropic, OpenAI, Gemini and Grok with just a key. Ollama and custom endpoints are set in **AI & bots > Setup** or in `data/config.json`.

| Provider | Default model | Notes |
|---|---|---|
| Anthropic | `claude-sonnet-4-6` | Needs a [Claude Console](https://platform.claude.com) account with credits. Claude Max, Ultra and Team plans include some; Free and Pro don't. |
| OpenAI | `gpt-6-luna` | Needs a [platform.openai.com](https://platform.openai.com/api-keys) account with credits. |
| Gemini | `gemini-3.5-flash-lite` | Free tier with a Google account. Get a key at [Google AI Studio](https://aistudio.google.com/api-keys). |
| Grok | `grok-4.3` | Get a key at the [xAI Console](https://console.x.ai). |
| Ollama | `llama3` | Runs locally with no key and no per-call cost. |
| Custom | your choice | Any OpenAI-compatible server, such as LM Studio or vLLM. |

**AI & bots > Setup** lists cheaper and newer models for each provider with their prices. Maintainers update that list by following [this note](https://github.com/creativereason/deckhandAI/blob/main/docs/updating-ai-models.md). Deckhand warns you when your model is shutting down.

## Set the provider in a file

In `data/config.json`:

```json
{
  "ai": {
    "provider": "ollama",
    "model": "llama3",
    "base_url": "http://localhost:11434/v1"
  }
}
```

`provider` is one of `anthropic`, `openai`, `gemini`, `grok`, `ollama` or `custom`. Gemini uses `https://generativelanguage.googleapis.com/v1beta/openai` as its `base_url` and Grok uses `https://api.x.ai/v1`. Anthropic and OpenAI leave it `null`. For Ollama, run `ollama pull llama3` once and `ollama serve` to start it.

The `AI_PROVIDER`, `AI_MODEL` and `AI_BASE_URL` [environment variables](settings.md#environment-variables) override these settings.

## Where your key is kept

The key goes in `.env.local` as `AI_API_KEY`. With the Supabase backend you can enter it in the app instead, in the setup wizard or under **AI & bots > Setup**. The app sends one short request to check it, then stores it in the `app_secrets` table, encrypted with AES-256-GCM using a key derived from the Supabase server key. It never goes into `config.json` or back to the browser.

If you rotate the Supabase server key, enter the AI key again. An `AI_API_KEY` environment variable wins over a key saved in the app.

## What the AI does

Every feature runs through the provider you set, so one key covers them.

- **Assistant.** A panel on every page, plus a chat on each job. Ask about your pipeline, paste a job link to evaluate it, check for ghost jobs, start a scrape, or have it add, move and update jobs.
- **Fit scores.** Jobs are scored against your target titles, pay floor and location, with reasons.
- **Role summaries.** A one or two sentence summary of the role and company. New jobs get one automatically. Run `pnpm backfill:summaries` once to cover an older board.
- **Cover letters.** Drafted from your work history and the job description, shown as it's written, editable, and exported as a Word file or PDF.
- **Tailored resumes.** Your summary and bullets are rewritten for the role in a single-column layout with real list markup. It exports as a Word file.

## Cost and switches

**AI & bots > Usage and cost** shows an estimate of what Deckhand's AI has used, by feature. Your provider's bill is the real number. Bots use their own accounts, so their work isn't counted there.

On the same page you choose who does each task. Depending on the task, the choices are **Deckhand's AI**, **Only when I ask**, **My bots** and **Off**. Only scoring and summaries start without a click. If you choose nothing, Deckhand's AI does the task.

Web searches are billed separately. See [Find jobs automatically](finding-jobs.md).
