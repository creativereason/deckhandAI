-- Slice 40: bots share one work list and can ask Deckhand to score. Three small tables
-- (claims, scoring attempts, refused adds) and the functions that must not race.

-- One row per job and kind of work, so there is only ever one live claim on it. `claimers`
-- remembers every bot that claimed it and hasn't saved or released it.
create table public.agent_claims (
  job_id      uuid not null references public.jobs (id),
  kind        text not null check (kind in ('summary', 'score')),
  agent_id    uuid not null references public.agents (id),
  claimed_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  claimers    uuid[] not null,
  primary key (job_id, kind)
);
create index agent_claims_expires_at_idx on public.agent_claims (expires_at);

-- Every time a bot asked for a score, counted before the AI call: the daily limit.
create table public.agent_score_attempts (
  id          uuid primary key default gen_random_uuid(),
  agent_id    uuid not null references public.agents (id),
  job_id      uuid not null references public.jobs (id),
  created_at  timestamptz not null default now()
);
create index agent_score_attempts_agent_idx on public.agent_score_attempts (agent_id, created_at);
create index agent_score_attempts_job_idx on public.agent_score_attempts (job_id, created_at);

-- Adds refused as repeats. Counts only: no job names or links.
create table public.agent_refused_adds (
  id          uuid primary key default gen_random_uuid(),
  agent_id    uuid not null references public.agents (id),
  created_at  timestamptz not null default now(),
  count       integer not null default 1 check (count > 0)
);
create index agent_refused_adds_agent_idx on public.agent_refused_adds (agent_id, created_at);

-- For "what has this bot added lately".
create index job_events_actor_created_idx on public.job_events (actor, created_at) where action = 'create';

-- Same stance as jobs: RLS on, no policies, server key only.
alter table public.agent_claims enable row level security;
alter table public.agent_score_attempts enable row level security;
alter table public.agent_refused_adds enable row level security;
revoke all on public.agent_claims, public.agent_score_attempts, public.agent_refused_adds from anon, authenticated;

-- Attempts and refusals are append-only, so a limit can't be reset. Claims are never deleted.
revoke all on public.agent_claims, public.agent_score_attempts, public.agent_refused_adds from service_role;
grant select, insert, update on public.agent_claims to service_role;
grant select, insert on public.agent_score_attempts to service_role;
grant select, insert on public.agent_refused_adds to service_role;
-- agent_activity reads the history; newer Supabase projects don't grant that by themselves.
grant select on public.job_events to service_role;

-- Claims atomically: one statement, so two bots can't both win. Returns the expiry, or
-- null when another bot's claim is still live.
create function public.claim_agent_work(p_job uuid, p_kind text, p_agent uuid, p_minutes integer)
returns timestamptz
language sql
set search_path = ''
as $$
  insert into public.agent_claims as c (job_id, kind, agent_id, expires_at, claimers)
  values (p_job, p_kind, p_agent, now() + make_interval(mins => p_minutes), array[p_agent])
  on conflict (job_id, kind) do update
    set agent_id   = excluded.agent_id,
        claimed_at = now(),
        expires_at = excluded.expires_at,
        claimers   = array_append(array_remove(c.claimers, excluded.agent_id), excluded.agent_id)
    where c.expires_at <= now() or c.agent_id = excluded.agent_id
  returning c.expires_at;
$$;

create function public.release_agent_work(p_job uuid, p_kind text, p_agent uuid)
returns void
language sql
set search_path = ''
as $$
  update public.agent_claims
  set expires_at = case when agent_id = p_agent then now() else expires_at end,
      claimers   = array_remove(claimers, p_agent)
  where job_id = p_job and kind = p_kind;
$$;

-- Counts a scoring attempt, or says why not. The locks make the count and the insert one
-- step across every server instance. Always job first, then bot, so two calls can't deadlock.
create function public.reserve_agent_score(p_agent uuid, p_job uuid, p_limit integer)
returns text
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('score-job:' || p_job::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('score-agent:' || p_agent::text, 0));
  if exists (select 1 from public.agent_claims
             where job_id = p_job and kind = 'score' and agent_id <> p_agent and expires_at > now()) then
    return 'claimed';
  end if;
  -- An AI call still running: don't pay for the same job twice.
  if exists (select 1 from public.agent_score_attempts
             where job_id = p_job and created_at > now() - interval '2 minutes') then
    return 'busy';
  end if;
  if (select count(*) from public.agent_score_attempts
      where agent_id = p_agent and created_at > now() - interval '24 hours') >= p_limit then
    return 'limit';
  end if;
  insert into public.agent_score_attempts (agent_id, job_id) values (p_agent, p_job);
  return 'ok';
end;
$$;

-- Per-bot numbers since a time, counted here so the app never loads the history.
-- Kept: moved out of the inbox to anything but passed.
create function public.agent_activity(p_since timestamptz)
returns table (agent_id uuid, added bigint, kept bigint, scored bigint, refused bigint)
language sql
stable
set search_path = ''
as $$
  select a.id, j.added, j.kept, j.scored, r.refused
  from public.agents a
  cross join lateral (
    select
      count(*) as added,
      count(*) filter (where exists (
        select 1 from public.job_events m
        where m.job_id = e.job_id and m.action = 'move'
          and m.before ->> 'section' = 'pending' and m.after ->> 'section' <> 'passed'
      )) as kept,
      count(*) filter (where exists (
        select 1 from public.jobs s
        where s.id = e.job_id and (coalesce(s.fit, '') <> '' or coalesce(s.score_rationale, '') <> '')
      )) as scored
    from public.job_events e
    where e.actor = a.name and e.action = 'create' and e.created_at >= p_since
  ) j
  cross join lateral (
    select coalesce(sum(f.count), 0)::bigint as refused
    from public.agent_refused_adds f
    where f.agent_id = a.id and f.created_at >= p_since
  ) r;
$$;

revoke execute on function
  public.claim_agent_work(uuid, text, uuid, integer),
  public.release_agent_work(uuid, text, uuid),
  public.reserve_agent_score(uuid, uuid, integer),
  public.agent_activity(timestamptz)
from public, anon, authenticated;

grant execute on function
  public.claim_agent_work(uuid, text, uuid, integer),
  public.release_agent_work(uuid, text, uuid),
  public.reserve_agent_score(uuid, uuid, integer),
  public.agent_activity(timestamptz)
to service_role;
