-- Checks 20261231_mark_catalog.sql on a throwaway local database, never the live one:
--   createdb catalog && psql -v ON_ERROR_STOP=1 -d catalog -f supabase/tests/mark_catalog.sql
-- Run from the repository root. Prints "mark catalog: all checks passed".
\set ON_ERROR_STOP 1

-- The parts of Supabase the catalog relies on.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
create table public.user_prefs (user_id uuid primary key references auth.users (id) on delete cascade);

\ir ../migrations/20260925_mechanic_marks.sql
-- As the live tables are: Supabase gives both roles every right on a new table, and row security holds them back.
create table public.mechanics (id text primary key, name text not null, family text not null, hint text not null default '');
create table public.mechanic_families (id text primary key, label text not null, sort int not null);
grant all on public.mechanics, public.mechanic_families to anon, authenticated;
alter table public.mechanics enable row level security;
alter table public.mechanic_families enable row level security;
create policy "mechanics readable" on public.mechanics for select to anon, authenticated using (true);
create policy "mechanic families readable" on public.mechanic_families for select to anon, authenticated using (true);
insert into public.mechanic_families values ('battlefield', 'Battlefield', 0);
insert into public.mechanics values ('etb', 'ETB', 'battlefield', 'Enters the battlefield');
create function public.is_vicariousx() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_prefs p where p.user_id = auth.uid() and p.is_admin);
$$;

\ir ../migrations/20261231_mark_catalog.sql
update public.mechanics set name = 'Artifacts entering' where id = 'artifact-etb';
\ir ../migrations/20261231_mark_catalog.sql

insert into auth.users select ('00000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 2) n;
insert into public.user_prefs (user_id, is_admin) select id, id::text like '%1' from auth.users;
insert into public.card_mechanic_marks (oracle_id, mechanic_id, status) values
  ('a', 'etb', 'locked'), ('b', 'etb', 'proposed'), ('c', 'etb', 'rejected');

create function pg_temp.be(n int) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || n, false) $$;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as
  $$ begin if ok is not true then raise exception 'FAILED: %', what; end if; end $$;
create function pg_temp.refused(statement text, what text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then return;
  end;
  raise exception 'FAILED: %', what;
end $$;

select pg_temp.check((select name = 'Artifacts entering' from public.mechanics where id = 'artifact-etb'), 'running it again keeps the owner''s changes');

-- Someone else, signed in: reads only.
select pg_temp.be(2);
set role authenticated;
select pg_temp.check((select count(*) = 2 from public.mechanics), 'others read the catalog');
select pg_temp.refused($$insert into public.mechanics (id, name, family) values ('mine', 'Mine', 'battlefield')$$, 'others cannot add a mark');
select pg_temp.refused($$insert into public.mechanic_families (id, label, sort) values ('mine', 'Mine', 9)$$, 'others cannot add a category');
update public.mechanics set name = 'Changed' where id = 'etb';
update public.mechanic_families set label = 'Changed';
reset role;
select pg_temp.check((select name = 'ETB' from public.mechanics where id = 'etb'), 'others cannot change a mark');
select pg_temp.check((select label = 'Battlefield' from public.mechanic_families), 'others cannot change a category');

-- A visitor.
set role anon;
select pg_temp.check((select count(*) = 2 from public.mechanics), 'visitors read the catalog');
select pg_temp.refused($$insert into public.mechanics (id, name, family) values ('mine', 'Mine', 'battlefield')$$, 'visitors cannot add a mark');
select pg_temp.refused($$select public.mechanic_card_counts()$$, 'visitors cannot run the counts');
reset role;

-- The owner.
select pg_temp.be(1);
set role authenticated;
insert into public.mechanic_families (id, label, sort) values ('entering', 'Entering', 1);
insert into public.mechanics (id, name, family, fed_by, card_type) values ('creature-etb', 'Creature ETB', 'entering', '{creature-tokens}', 'Creature');
update public.mechanics set name = 'Enters', retired = true where id = 'etb';
update public.mechanic_families set label = 'Enters play' where id = 'entering';
select pg_temp.check((select name = 'Enters' and retired from public.mechanics where id = 'etb'), 'the owner changes a mark');
select pg_temp.check((select label = 'Enters play' from public.mechanic_families where id = 'entering'), 'the owner changes a category');
select pg_temp.check(public.mechanic_card_counts() = '{"etb": 2}'::jsonb, 'counts leave out rejected marks');
select pg_temp.refused($$update public.mechanics set id = 'other' where id = 'etb'$$, 'an id never changes');
select pg_temp.refused($$delete from public.mechanics where id = 'etb'$$, 'nothing is deleted');
select pg_temp.refused($$insert into public.mechanics (id, name, family) values ('lost', 'Lost', 'nowhere')$$, 'a mark needs a real category');
select pg_temp.refused($$insert into public.mechanics (id, name, family) values ('Bad Id', 'Bad', 'entering')$$, 'ids are plain');
reset role;

\echo mark catalog: all checks passed
