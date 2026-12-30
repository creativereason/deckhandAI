-- Slice 36: OpenAI and Grok web searches are billed apart from Anthropic's and Brave's.
-- Widens the check only, so existing rows stay valid.
alter table public.ai_usage drop constraint if exists ai_usage_search_service_check;
alter table public.ai_usage add constraint ai_usage_search_service_check
  check (search_service in ('anthropic', 'openai', 'grok', 'brave'));

-- Unchanged from the table's own migration; repeated so this file stands on its own.
grant select, insert on public.ai_usage to service_role;
