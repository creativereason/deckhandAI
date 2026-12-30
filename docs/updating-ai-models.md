# Updating the AI model list

`lib/ai-models.json` is the one place that says which models Deckhand suggests, what they cost and when they shut down. It also holds web search prices. The wizard, AI & bots > Setup and every AI request read it.

A GitHub Action runs `pnpm check:models` each Monday. It opens an issue when the list hasn't been checked in 45 days, or when a default model has a shutdown date. It can't look up new prices or models, so a person or an AI agent does that part.

## Steps

You can ask Claude Code to "update the AI model list by following docs/updating-ai-models.md".

1. Open each provider's `sources` links. Use only the provider's own pages, never memory or third-party lists.
2. Update prices, in USD per 1 million tokens at the standard rate. For each model also set `cacheRead`, `cacheWrite` (if writes are billed) and `longPrompt` (if long prompts cost more; `from` is the first prompt size billed at the higher rate). Under `search`, update the price per 1,000 web searches and any monthly free credit for Anthropic, OpenAI, Grok and Brave. Grok's price is per 1,000 searches or page visits.
   - Set `"webSearch": true` only on an OpenAI or Grok model that accepts the `web_search` tool on the Responses API. Models without it are never sent a search. Deckhand then uses Brave if it's set, or asks the person to pick a model that can search. Anthropic doesn't use this flag.
3. Record announced shutdowns under `retiring`, with the date and a listed replacement. Keep past ones, because people still have those models saved.
4. Add newer models worth offering, including the cheapest that works. Keep it to two or three per provider.
5. Before listing a model, confirm in its docs that it:
   - works with Chat Completions (or the Messages API for Anthropic), **including tool calls**, which the assistant needs
   - doesn't reject the fields Deckhand sends
   - doesn't spend the output limit on thinking. If it thinks by default, turn that off in `request`, or use low effort and add `extraOutputTokens`
6. Change a `default` only after testing that model with a real key: save the key, score a job, and ask the assistant something that uses a tool.
7. Set `checkedOn` to today, even if nothing changed. Update the defaults in the README table.
8. Run `pnpm check:models` and `pnpm test`.

## Not listed, and why

- `gpt-6.1-terra` and `gpt-6.2-sol`: their tool calls need OpenAI's Responses API, which Deckhand doesn't use yet.
- `gemini-3.6-flash` and `gemini-3.8-flash`: they think at a medium level by default, and their prices double on January 1, 2027. Worth testing as a step up from Flash-Lite.
