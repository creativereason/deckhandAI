-- Slice 40: a read-only scope for a bot to read what to look for (target titles, pay floor
-- and location). Only the list of allowed values widens: existing agents keep the scopes
-- they have, and the column default is unchanged, so nothing gains it without a choice.
alter table public.agents drop constraint agents_scopes_check;

alter table public.agents add constraint agents_scopes_check check (
  cardinality(scopes) >= 1
  and scopes <@ array['jobs:read', 'jobs:add_pending', 'jobs:edit', 'jobs:triage',
                      'jobs:evaluate', 'jobs:check_url', 'jobs:archive', 'profile:read_targets']
);
