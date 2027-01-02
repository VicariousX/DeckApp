-- Checks 20270110_suggestion_feedback.sql on a throwaway local database, never the live one:
--   createdb feedback && psql -v ON_ERROR_STOP=1 -d feedback -f supabase/tests/suggestion_feedback.sql
-- Run from the repository root. Prints "suggestion feedback: all checks passed".
\set ON_ERROR_STOP 1
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;

\ir ../migrations/20270110_suggestion_feedback.sql
\ir ../migrations/20270110_suggestion_feedback.sql

insert into auth.users values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into public.suggestion_feedback (theme, oracle_id, side, beside) values ('sacrificed', 'whim', 'cause', '{furnace}');
insert into public.suggestion_feedback (theme, oracle_id, side) values ('sacrificed', 'whim', 'cause')
  on conflict (user_id, theme, oracle_id) do update set side = excluded.side;
do $$ begin
  insert into public.suggestion_feedback (user_id, theme, oracle_id, side) values ('00000000-0000-0000-0000-000000000002', 'x', 'y', 'cause');
  raise exception 'wrote for somebody else';
exception when insufficient_privilege then null; end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ declare n int; begin
  if (select count(*) from public.suggestion_feedback) <> 0 then raise exception 'read somebody else''s'; end if;
  delete from public.suggestion_feedback; get diagnostics n = row_count;
  if n <> 0 then raise exception 'deleted somebody else''s'; end if;
end $$;

set role anon;
do $$ begin
  perform 1 from public.suggestion_feedback;
  raise exception 'a visitor can read it';
exception when insufficient_privilege then null; end $$;
reset role;
do $$ begin
  if (select count(*) from public.suggestion_feedback) <> 1 then raise exception 'the row is gone'; end if;
end $$;
\echo suggestion feedback: all checks passed
