# Connect bots

Chat agents and scripts can work your board through a narrow, audited door. They never hold your database or GitHub password. This needs the Supabase backend, which the one-click deploy sets up.

For a walkthrough with example prompts, see [Use Deckhand from Claude](../claude-quickstart.md).

## Create a key

Open **AI & bots > Bots** and add a bot. The page gives you the command to connect Claude Code, which looks like this:

```bash
claude mcp add --transport http deckhand https://YOUR-HOST/api/mcp --header "Authorization: Bearer dk_…"
```

Claude on the web or desktop can connect the same way if your account has the **Request headers** option. In Customize > Connectors, choose Add custom connector, enter `https://YOUR-HOST/api/mcp`, pick No sign-in, and under Request headers add `authorization` with the value `Bearer dk_…`. Anthropic is still rolling that option out, and Deckhand has no OAuth sign-in yet, so if you don't see it, use Claude Code. Any other MCP client that can send a request header works too.

## What protects your board

- **One key per bot.** The key is shown once and only a hash is stored. Revoke a bot and its next request is refused.
- **Scopes.** A new bot can read jobs and add to the Inbox. You grant anything more one at a time.
- **Hard limits.** Bots can't delete or restore anything. Everything they add lands in the Inbox, duplicates are refused, and only `http(s)` links are accepted.
- **Audit trail.** Every change is recorded under the bot's name, and each bot is rate limited (120 requests a minute by default, set with `AGENT_RATE_LIMIT`).

## Scopes

| Scope | Lets the bot |
|-------|--------------|
| `jobs:read` | list and read jobs |
| `jobs:add_pending` | add a job to the **Inbox (`pending`) only** |
| `jobs:edit` | change a small set of fields, and share the work list |
| `jobs:triage` | move a job between sections, including out of the Inbox |
| `jobs:archive` | archive (soft-delete) a job |
| `jobs:evaluate` | ask Deckhand's AI to score an Inbox job |
| `profile:read_targets` | read your target titles, pay floor and location |

Every tool and request is listed in [REST API and MCP server](../agent-api.md), along with [how to run it safely](../agent-api.md#running-it-safely).
