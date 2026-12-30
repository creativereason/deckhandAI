-- Slice 38: when each watched company's public job board was last checked and what was found.
-- Kept apart from config, which other saves overwrite.
create table public.company_checks (
  -- The board, such as 'lever:acme'.
  board_key   text primary key check (char_length(board_key) <= 200),
  checked_at  timestamptz,
  open_roles  integer check (open_roles >= 0),
  matches     integer check (matches >= 0),
  error       text check (char_length(error) <= 40),
  -- Keys of matching roles already added or tracked, so none comes back after being removed.
  seen        jsonb not null default '[]'::jsonb
);

-- Same stance as jobs: RLS on, no policies, server key only.
alter table public.company_checks enable row level security;
revoke all on public.company_checks from anon, authenticated;
revoke delete, truncate on public.company_checks from anon, authenticated, service_role;

-- Newer Supabase projects don't give the server key access to new tables, so say it here.
grant select, insert, update on public.company_checks to service_role;
