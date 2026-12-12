-- Secrets added in the app instead of the hosting environment, such as the AI
-- provider key a new user enters in the setup wizard. The app seals each value
-- (AES-256-GCM, lib/secret-box.ts) before it is written, so the table never holds
-- a key in readable form.
create table public.app_secrets (
  name        text primary key
                check (name in ('ai-api-key')),
  ciphertext  text not null,
  updated_at  timestamptz not null default now()
);

create trigger app_secrets_set_updated_at
  before update on public.app_secrets
  for each row execute function public.set_updated_at();

-- Only the server (service_role, which bypasses RLS) may touch it.
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;
