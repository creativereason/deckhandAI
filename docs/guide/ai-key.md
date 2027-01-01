# Step 4: Add an AI key

Deckhand uses your own key to read your resume, write cover letters and score jobs. If you don't have one yet, [get a key first](../before-you-start.md#which-one-should-i-pick).

## What to do

1. On the first setup step, pick your provider: Anthropic, OpenAI, Gemini or Grok.
2. Paste the key.
3. Press **Check and save key**. Deckhand sends one short test request, then stores the key encrypted.

![First setup step, with four AI providers to pick from, a box for the key and a Check and save key button](../screenshots/setup-ai-key--desktop.png)

Adding a key later? Open **AI & bots > Setup**. Ollama and custom endpoints are set there too. See [AI providers and cost](../reference/ai-providers.md).

## What you should see

**A key is saved and working.**

No key yet? Press **Skip for now**. You can still add and move jobs by hand.

## If it fails

- **"The provider turned this key down":** copy the whole key again, with no spaces, and check that you picked the matching provider. If a Gemini key is brand new, wait a minute.
- **A message about credit, balance or quota:** add credits on the provider's site. For the Gemini free tier, wait for the limit to reset.
- **A message that the model isn't found:** choose a current model in **AI & bots > Setup**.
- **It says your key comes from `AI_API_KEY`:** your host already sets the key, and that wins over a key saved in the app.

**Next step:** [Add your resume](resume.md).
