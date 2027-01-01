-- Checks 20270109_deck_extras.sql on a throwaway local database, never the live one:
--   createdb decks && psql -v ON_ERROR_STOP=1 -d decks -f supabase/tests/deck_extras.sql
-- Run from the repository root. Prints "deck extras: all checks passed".
\set ON_ERROR_STOP 1

-- The parts of Supabase the deck tables rely on.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
create function public.set_updated_at() returns trigger language plpgsql as
  $$ begin new.updated_at = now(); return new; end $$;
-- What Supabase gives every new table, so that the migration has to take it back.
alter default privileges in schema public grant all on tables to anon, authenticated;

\ir ../migrations/20260911_decks.sql
\ir ../migrations/20270109_deck_extras.sql
\ir ../migrations/20270109_deck_extras.sql

-- Deck a is person 1's and public, b is person 1's branch of it, c is person 2's.
insert into auth.users values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');
insert into public.decks (id, user_id, name, is_public) values
  ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000001', 'a', true),
  ('b0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000001', 'b', false),
  ('c0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000002', 'c', false);

create function pg_temp.be(n int) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || n, false) $$;
create function pg_temp.expect(what text, got bigint, want bigint) returns void language plpgsql as
  $$ begin if got is distinct from want then raise exception '%: wanted %, got %', what, want, got; end if; end $$;
create function pg_temp.refused(what text, statement text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when insufficient_privilege or check_violation then return;
  end;
  raise exception '%: was allowed', what;
end $$;

set role authenticated;
select pg_temp.be(1);
insert into public.deck_extras (deck_id, parent_id) values ('b0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000');
insert into public.deck_extras (deck_id, tokens) values ('b0000000-0000-0000-0000-000000000000', '[{"id":"t"}]')
  on conflict (deck_id) do update set tokens = excluded.tokens;
select pg_temp.expect('tokens keep the link', (select count(*) from public.deck_extras where parent_id is not null and tokens is not null), 1);
insert into public.deck_history (deck_id, at, label, cards)
  select 'a0000000-0000-0000-0000-000000000000', timestamptz '2027-01-01' + n * interval '1 minute', n::text, '[]' from generate_series(1, 9) n;
insert into public.deck_history (deck_id, at, label, cards) values ('b0000000-0000-0000-0000-000000000000', '2026-01-01', 'b', '[]');
insert into public.deck_history (deck_id, at, label, cards)
  select 'a0000000-0000-0000-0000-000000000000', timestamptz '2027-01-01' + n * interval '1 minute', n::text, '[]' from generate_series(8, 15) n
  on conflict (deck_id, at) do update set label = excluded.label;
select pg_temp.expect('twelve versions', (select count(*) from public.deck_history where deck_id::text like 'a%'), 12);
select pg_temp.expect('the newest ones', (select min(label::int) from public.deck_history where deck_id::text like 'a%'), 4);
select pg_temp.expect('another deck is not trimmed', (select count(*) from public.deck_history where deck_id::text like 'b%'), 1);
select pg_temp.refused('a deck that is its own parent', $$ update public.deck_extras set parent_id = deck_id $$);
select pg_temp.refused('tokens that are not a list', $$ update public.deck_extras set tokens = '{}' $$);

select pg_temp.be(2);
select pg_temp.expect('others read no extras', (select count(*) from public.deck_extras), 0);
select pg_temp.expect('others read no history, even of a public deck', (select count(*) from public.deck_history), 0);
select pg_temp.refused('extras on someone else''s deck', $$ insert into public.deck_extras (deck_id) values ('a0000000-0000-0000-0000-000000000000') $$);
select pg_temp.refused('history on someone else''s deck', $$ insert into public.deck_history (deck_id, at, cards) values ('a0000000-0000-0000-0000-000000000000', now(), '[]') $$);

reset role;
set role anon;
select pg_temp.refused('signed-out reading', 'select * from public.deck_history');
select pg_temp.refused('signed-out reading of extras', 'select * from public.deck_extras');

reset role;
set role authenticated;
select pg_temp.be(1);
delete from public.decks where id = 'a0000000-0000-0000-0000-000000000000';
select pg_temp.expect('history goes with its deck', (select count(*) from public.deck_history), 1);
select pg_temp.expect('a branch outlives its parent', (select count(*) from public.deck_extras where parent_id is null), 1);
reset role;
\echo deck extras: all checks passed
