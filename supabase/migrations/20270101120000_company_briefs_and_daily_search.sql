-- Slice 34: one researched brief per company, shared by every job there.
create table public.company_briefs (
  company_key    text primary key check (char_length(company_key) between 1 and 200),
  -- The website the brief is about, which is how the person says "not that company". Empty: not known.
  site           text not null default '' check (char_length(site) <= 253),
  brief          jsonb not null check (jsonb_typeof(brief) = 'object' and pg_column_size(brief) <= 65536),
  researched_at  timestamptz not null default now()
);

-- Slice 37: one row per day the daily search ran. Inserting the day is what claims it, so a run
-- that is delivered twice searches (and is paid for) once.
create table public.daily_searches (
  day          date primary key,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  -- Which search to start with next time, when there wasn't time for all of them.
  next_index   integer not null default 0 check (next_index >= 0),
  ran          integer not null default 0 check (ran >= 0),
  total        integer not null default 0 check (total >= 0),
  added        integer not null default 0 check (added >= 0),
  error        text not null default '' check (char_length(error) <= 500)
);

-- Same stance as jobs: RLS on, no policies, server key only.
alter table public.company_briefs enable row level security;
alter table public.daily_searches enable row level security;
revoke all on public.company_briefs, public.daily_searches from anon, authenticated;
revoke delete, truncate on public.company_briefs, public.daily_searches from anon, authenticated, service_role;

-- Newer Supabase projects don't give the server key access to new tables, so say it here.
grant select, insert, update on public.company_briefs, public.daily_searches to service_role;

-- Company briefs are their own AI feature with their own switch. Widens the check only, so existing
-- rows stay valid. The daily search is recorded as find-jobs.
alter table public.ai_usage drop constraint if exists ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check
  check (feature in ('score', 'summary', 'find-jobs', 'chat', 'tailor-resume', 'cover-letter', 'evaluate-link', 'resume-import', 'contact-message', 'find-people', 'company-brief', 'key-check'));
