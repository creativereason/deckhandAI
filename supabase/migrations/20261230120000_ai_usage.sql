-- Slice 32: what each AI and web search request used, so the app can show cost.
-- Counts and names only. No prompt text, answers, company names or job ids.
create table public.ai_usage (
  id                  uuid primary key default gen_random_uuid(),
  created_at          timestamptz not null default now(),
  -- Groups the requests one action made. Random; points at nothing.
  run_id              uuid not null,
  feature             text not null
                        check (feature in ('score', 'summary', 'find-jobs', 'chat', 'tailor-resume', 'cover-letter', 'evaluate-link', 'resume-import', 'key-check')),
  -- A Brave search has no provider, model or tokens.
  provider            text check (char_length(provider) <= 40),
  model               text check (char_length(model) <= 200),
  search_service      text check (search_service in ('anthropic', 'brave')),
  -- null means the provider didn't say.
  input_tokens        integer check (input_tokens >= 0),
  output_tokens       integer check (output_tokens >= 0),
  cached_input_tokens integer check (cached_input_tokens >= 0),
  cache_write_tokens  integer check (cache_write_tokens >= 0),
  web_searches        integer not null default 0 check (web_searches >= 0),
  check (model is not null or search_service is not null)
);

create index ai_usage_created_at_idx on public.ai_usage (created_at);

-- Same stance as jobs: RLS on, no policies, server key only.
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- Append-only: nobody can edit or erase it, including the server key.
revoke update, delete, truncate on public.ai_usage from anon, authenticated, service_role;

-- Newer Supabase projects don't give the server key access to new tables, so say it here.
grant select, insert on public.ai_usage to service_role;
