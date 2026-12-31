-- Finding people, starting with a company's LinkedIn page, is its own feature with its own switch.
-- Widens the check only, so existing rows stay valid.
alter table public.ai_usage drop constraint if exists ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check
  check (feature in ('score', 'summary', 'find-jobs', 'chat', 'tailor-resume', 'cover-letter', 'evaluate-link', 'resume-import', 'contact-message', 'find-people', 'key-check'));
