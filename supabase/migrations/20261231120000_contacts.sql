-- Slice 35a: people the person may write to, kept by company so they show on every job there.
create table public.contacts (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  company_key   text not null check (char_length(company_key) between 1 and 200),
  company       text not null check (char_length(company) between 1 and 200),
  name          text not null check (char_length(name) between 1 and 200),
  title         text not null default '' check (char_length(title) <= 200),
  link          text not null default '' check (char_length(link) <= 2000 and (link = '' or link ~* '^https?://')),
  note          text not null default '' check (char_length(note) <= 2000),
  -- Why they are listed, and where that was read.
  reason        text not null default '' check (char_length(reason) <= 300),
  source_url    text not null default '' check (char_length(source_url) <= 2000 and (source_url = '' or source_url ~* '^https?://')),
  source_label  text not null default '' check (char_length(source_label) <= 200),
  origin        text not null default 'you' check (origin in ('you', 'posting', 'search')),
  -- The job they were found through. No foreign key: nothing about a job may remove a contact.
  job_id        uuid,
  messaged_on   date,
  -- The name, title and link as the app compares them, so the index below can stop an exact repeat.
  name_key      text not null check (char_length(name_key) <= 1000),
  title_key     text not null default '' check (char_length(title_key) <= 1000),
  link_key      text not null default '' check (char_length(link_key) <= 2000)
);

-- Lists are read by company, which this index's first column serves. md5 keeps the entry
-- within a btree's size limit however long the link is.
create unique index contacts_identity_idx on public.contacts (company_key, name_key, title_key, md5(link_key));

-- Same stance as jobs: RLS on, no policies, server key only.
alter table public.contacts enable row level security;
revoke all on public.contacts from anon, authenticated;
revoke truncate on public.contacts from anon, authenticated, service_role;

-- Delete is allowed here on purpose: this is personal data about other people.
-- Newer Supabase projects don't give the server key access to new tables, so say it here.
grant select, insert, update, delete on public.contacts to service_role;

-- Which LinkedIn company each company is, as the person pasted it: LinkedIn's number for it or its
-- page name. Used only to build search links the person opens.
create table public.company_links (
  company_key  text primary key check (char_length(company_key) between 1 and 200),
  linkedin     text not null check (char_length(linkedin) between 1 and 100 and linkedin !~ '[/?#[:space:]]')
);

alter table public.company_links enable row level security;
revoke all on public.company_links from anon, authenticated;
revoke truncate on public.company_links from anon, authenticated, service_role;
grant select, insert, update, delete on public.company_links to service_role;

-- Drafting a message is its own AI feature. Widens the check only, so existing rows stay valid.
alter table public.ai_usage drop constraint if exists ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check
  check (feature in ('score', 'summary', 'find-jobs', 'chat', 'tailor-resume', 'cover-letter', 'evaluate-link', 'resume-import', 'contact-message', 'key-check'));
