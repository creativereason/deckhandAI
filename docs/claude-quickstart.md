# Use Deckhand from Claude

Deckhand has an MCP server, so Claude can read your board, find roles and drop them in your Inbox for you to triage. This page gets that working in about ten minutes.

## What you need

- A Deckhand install on Vercel. Press **Deploy with Vercel** in the [README](../README.md#deploy-to-vercel) if you don't have one yet. The one-click deploy sets up the Supabase database the MCP server needs.
- Claude Code, or Claude on the web or desktop with the **Request headers** option in its custom connector dialog.

If your install keeps its data in a GitHub repo instead of Supabase, bots can't connect. See [Moving from GitHub to Supabase](../README.md#moving-from-github-to-supabase).

## 1. Finish the setup wizard

Sign in to your Deckhand site. The wizard asks for your AI key, your resume and the jobs you're targeting. Claude uses your target titles and profile when it searches, so fill them in before you connect it. You can run the wizard again any time from **Settings > Profile**.

## 2. Create a key for Claude

1. Open **Settings > Agents** and press **New agent**.
2. Name it after the bot, such as `claude-code`. The name shows in the job history next to everything this bot changes, and it can't be renamed later.
3. Pick what it may do. **Inbox contributor** (read jobs and add to the Inbox) is the safe default. **Triager** also lets it edit notes and fit, and move jobs between columns.
4. Press **Create agent** and copy the key. It starts with `dk_` and is shown only once.

## 3. Connect Claude

**Claude Code.** Settings > Agents shows the full command with your site's address and key filled in. It looks like this:

```bash
claude mcp add --transport http deckhand https://YOUR-HOST/api/mcp --header "Authorization: Bearer dk_…"
```

Run `claude mcp list` to check that `deckhand` shows as connected.

**Claude on the web or desktop.** In Customize > Connectors, choose **Add custom connector**. Enter `https://YOUR-HOST/api/mcp`, pick **No sign-in**, and under **Request headers** add `authorization` with the value `Bearer dk_…`. Anthropic is still rolling out Request headers. If your dialog doesn't have that section, use Claude Code for now. Deckhand doesn't support OAuth sign-in yet.

**Any other MCP client** works if it can send an `Authorization: Bearer dk_…` header with each request.

## 4. Try it

Start with these:

- "What's waiting in my Deckhand inbox?"
- "Find three open senior product designer roles that are remote in the US, and add each one to my Deckhand inbox."
- "Add this posting to my Deckhand inbox: https://…"

With the Triager scopes you can also ask:

- "Move the Acme role to applied."
- "Update the notes on the Acme role with what we just talked about."

Everything a bot adds lands in the Inbox. You decide what moves onto your board.

## What Claude can and can't do

| Tool | Scope it needs | What it does |
|------|----------------|--------------|
| `list_jobs` | `jobs:read` | Lists jobs with their id and column |
| `get_job` | `jobs:read` | Reads one job |
| `add_pending_job` | `jobs:add_pending` | Adds a job to the Inbox. Duplicates, archived ones included, are refused |
| `update_job` | `jobs:edit` | Changes a job's url, notes, summary, fit or fit reason |
| `move_job` | `jobs:triage` | Moves a job to another column, including out of the Inbox |
| `archive_job` | `jobs:archive` | Archives a job. You can restore it, the bot can't |

Claude only sees the tools its key allows. No bot can delete or restore a job, and every change is recorded under the bot's name. To cut a bot off, revoke its key in Settings > Agents and its next request is refused.

## If something goes wrong

- **401 Unauthorized:** the key is wrong or revoked, or the header is missing the word `Bearer`.
- **409 Conflict:** the install keeps its data in GitHub. Bots need the Supabase backend.
- **429 Too Many Requests:** the bot went over its rate limit (120 requests a minute by default). Wait a minute.
- **Claude says it has no Deckhand tools:** in Claude Code, run `claude mcp list`. In Claude on the web or desktop, check that the connector is turned on for the chat.

Still stuck? [Open a setup issue](https://github.com/creativereason/deckhandAI/issues/new?template=setup-feedback.yml) and say where you got stuck.

The REST API behind these tools is documented in [agent-api.md](agent-api.md).
