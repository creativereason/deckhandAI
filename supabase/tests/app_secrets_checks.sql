-- Behavior checks for the app_secrets table. Run in the Supabase SQL editor after migration
-- 20261212120000_app_secrets.sql is applied. A failing check raises an exception naming it; no
-- error means every check passed. Rolls back, so nothing persists.
begin;

do $$
begin
  -- only known secret names are accepted
  begin
    insert into public.app_secrets (name, ciphertext) values ('something-else', 'x');
    raise exception 'FAIL unknown secret name accepted';
  exception when check_violation then null; end;

  -- the server key can add, replace, read and remove the AI key
  set local role service_role;
  insert into public.app_secrets (name, ciphertext) values ('ai-api-key', 'v1.a.b.c');
  insert into public.app_secrets (name, ciphertext) values ('ai-api-key', 'v1.d.e.f')
    on conflict (name) do update set ciphertext = excluded.ciphertext;
  if (select ciphertext from public.app_secrets where name = 'ai-api-key') <> 'v1.d.e.f' then
    raise exception 'FAIL upsert did not replace the key';
  end if;
  delete from public.app_secrets where name = 'ai-api-key';
  reset role;

  -- the browser-facing roles get nothing
  set local role anon;
  begin
    perform 1 from public.app_secrets;
    raise exception 'FAIL anon could read app_secrets';
  exception when insufficient_privilege then null; end;
  reset role;
  set local role authenticated;
  begin
    perform 1 from public.app_secrets;
    raise exception 'FAIL authenticated could read app_secrets';
  exception when insufficient_privilege then null; end;
  reset role;
end $$;

rollback;
