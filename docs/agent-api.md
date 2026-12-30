# Agent API

For Grokbot, Muse, Duet and scripts. Base path: `/api/agent/v1`. Needs `DATA_BACKEND=supabase`.

## Authentication

Create an agent in the app under **AI & bots > Bots** (pick its scopes there; the page also builds the `claude mcp add` command for you), or with `POST /api/agents` while signed in. The response includes the key **once**: `dk_...`. Send it on every request:

```
Authorization: Bearer dk_...
```

Each agent has scopes. A key without the scope an operation needs gets `403`. A bad, unknown or revoked key gets `401` (the same answer for all three).

## Scopes and operations

New keys get `jobs:read` and `jobs:add_pending`. `profile:read_targets` is never added for you. Tick **Read your target titles, pay floor and location** when you create the key, or change the key's permissions later. A Supabase database needs the migration `20261230130000_agent_targets_scope.sql` first. Until then, granting it returns `409`.

| Operation | Request | Scope |
|-----------|---------|-------|
| List jobs | `GET /jobs?section=&limit=&offset=` (limit 1 to 500, default 100) | `jobs:read` |
| Get a job | `GET /jobs/{id}` | `jobs:read` |
| Check for duplicates | `POST /jobs/check` | `jobs:read` |
| Read what to search for | `GET /targets` | `profile:read_targets` |
| Add to the inbox | `POST /jobs` | `jobs:add_pending` |
| Edit `url`, `notes`, `aiSummary`, `scoreRationale`, `fit` | `PATCH /jobs/{id}` | `jobs:edit` |
| Move between sections | `POST /jobs/{id}/move` with `{ "to": "prospect" }` | `jobs:triage` |
| Archive (soft delete) | `POST /jobs/{id}/archive` | `jobs:archive` |

There is no hard delete and no restore. Restoring stays with the signed-in user.

### Adding a job

```
POST /api/agent/v1/jobs
{ "company": "Acme", "role": "Designer", "url": "https://example.com/jobs/1", "notes": "..." }
```

Optional: `salary`, `aiSummary`, `scrapeGroup` (`remote` | `local`). Jobs always land in `pending`. The URL must be `http(s)` or empty. Unknown fields are rejected.

Tracking codes are removed from the URL before it is compared and saved.

A job that is already tracked returns `409` with `{ "existing": { "id", "section", "deleted" } }`. Nothing is added. This covers every section, **including archived jobs**.

The same company and role under another link also returns `409`, because it is usually one job seen on two sites. The response adds `possibleDuplicate` with `id`, `section`, `archived`, `company`, `role` and `url`. To add it anyway, send `"differentOpening": true`. Only do that after confirming from the two postings that they are separate openings. It never overrides the same link, and it is not saved on the job.

A role with the same words in another order is added. The `201` response includes `possibleDuplicate`, so tell the user about it.

Links can be up to 8192 characters as sent and 2048 once tracking codes are removed.

### How matching works

| Result | When |
|--------|------|
| Same | The links match after tracking codes are removed. Or the tidied company and role match and one side has no link |
| Possible | The tidied company and role match but the links differ. Or the role has the same words in another order |
| Different | Anything else |

Tidying ignores capital letters, punctuation and dash styles. It treats `Sr` as `Senior`, `Jr` as `Junior` and `&` as `and`. It ignores `of` and `the`, and a trailing `Inc`, `LLC`, `Ltd` or `Corp` on company names.

LinkedIn email links become the plain job link. Short or redirect links, such as `to.indeed.com` or `t.ladders.co`, are left alone because they hide the real address.

### Checking before adding

```
POST /api/agent/v1/jobs/check
{ "listings": [ { "company": "Acme", "role": "Sr. Designer", "url": "https://example.com/jobs/1" } ] }
```

Send 1 to 100 listings. `url` is optional. Unknown fields are rejected. Nothing is written and no AI is used.

Each entry in `results` has `index`, `company`, `role`, `url` (cleaned) and a `status`:

| Status | `match` |
|--------|---------|
| `tracked` | `id`, `section`, `archived` |
| `possible` | `id`, `section`, `archived`, `company`, `role`, `url` |
| `new` | none |

Every `match` has a `reason`: `url` (same link), `names` (same company and role) or `word-order`. A `possible` match with `names` is refused on add unless you send `differentOpening`.

A listing that repeats an earlier one in the same request also has `repeatOf`, with the earlier `index` and whether it is the `same` or `possible`, plus the `reason`. A long link never fails the check; anything past 8192 characters is ignored.

### What to search for

`GET /api/agent/v1/targets` returns:

```
{ "targets": {
    "titles": ["Head of Design"],
    "salary": { "minFte": 175000, "minContractHourly": 85 },
    "location": { "remote": true, "hybrid": true, "hubCity": "Austin", "hubState": "TX", "radiusMiles": 30 },
    "openToContract": true,
    "companies": ["Acme"]
} }
```

Settings you haven't filled in are left out, and lists are empty. It never returns your name, contact details, resume, work history or keys.

## Errors

| Status | Meaning |
|--------|---------|
| 400 | Invalid body or query. `issues` lists each field path |
| 401 | Missing, unknown or revoked key |
| 403 | Valid key, missing scope |
| 404 | Unknown, malformed or archived job id |
| 409 | Duplicate job, or the backend is not Supabase |
| 429 | Over the per-agent limit; see `Retry-After` |

## Limits

120 requests per minute per agent (`AGENT_RATE_LIMIT` to change). The window is held in memory per server instance, so it stops a runaway agent but is not a billing quota.

## Audit

Every change an agent makes is recorded in `job_events` under the agent's name.

## MCP server

`POST /api/mcp` is a Model Context Protocol endpoint (Streamable HTTP, JSON responses, stateless; no GET or streaming). It uses the same `Authorization: Bearer dk_...` key and the same operations as the HTTP API, so the rules are identical.

| Tool | Scope | Does |
|------|-------|------|
| `list_jobs` | `jobs:read` | list jobs (`section`, `limit`, `offset`) |
| `get_job` | `jobs:read` | one job by `id` |
| `check_duplicates` | `jobs:read` | check 1 to 100 `listings` |
| `get_targets` | `profile:read_targets` | what to search for |
| `add_pending_job` | `jobs:add_pending` | add to the inbox only |
| `update_job` | `jobs:edit` | `url`, `notes`, `aiSummary`, `scoreRationale`, `fit` |
| `move_job` | `jobs:triage` | move to another section |
| `archive_job` | `jobs:archive` | soft delete |

A tool your key's scopes don't cover is not listed, and calling it by name answers "Unknown tool". Failures such as validation errors or duplicates come back as tool results with `isError: true` and the same `error` text as the HTTP API. There is no delete or restore tool. Text read from a job is untrusted data; the server tells the model so and never acts on instructions found in it.

Example client config (Claude Code):

```
claude mcp add --transport http deckhand https://YOUR-HOST/api/mcp --header "Authorization: Bearer dk_..."
```
