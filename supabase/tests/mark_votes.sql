-- Checks 20261229_mark_votes.sql on a throwaway local database, never the live one:
--   createdb marks && psql -v ON_ERROR_STOP=1 -d marks -f supabase/tests/mark_votes.sql
-- Pass -v skip_fix=1 to see the checks fail without the migration.
-- Run from the repository root. Prints "mark votes: all checks passed".
\set ON_ERROR_STOP 1

-- The parts of Supabase the marks tables rely on.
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
grant select on public.user_prefs to authenticated;

\ir ../migrations/20260925_mechanic_marks.sql
\ir ../migrations/20261118_mechanic_relation.sql
alter table public.card_mechanic_marks
  add column source text not null default 'community' check (source in ('community', 'bot'));
create function public.is_vicariousx() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_prefs p where p.user_id = auth.uid() and p.is_admin);
$$;

\if :{?skip_fix}
\else
\ir ../migrations/20261229_mark_votes.sql
\ir ../migrations/20261229_mark_votes.sql
\endif

-- 1 is the owner. 2 wrote the community mark. 3, 4 and 5 are other people.
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n;
insert into public.user_prefs (user_id, is_admin) select id, id::text like '%1' from auth.users;
insert into public.card_mechanic_marks (id, oracle_id, mechanic_id, status, source, proposed_by) values
  ('a0000000-0000-0000-0000-000000000000', 'card', 'draw', 'locked', 'bot', null),
  ('b0000000-0000-0000-0000-000000000000', 'card', 'ramp', 'proposed', 'community', '00000000-0000-0000-0000-000000000002');

create function pg_temp.be(n int) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || n, false) $$;
create function pg_temp.vote(n int, mark text, vote text) returns void language plpgsql as $$
begin
  perform pg_temp.be(n);
  insert into public.card_mechanic_votes (mark_id, user_id, kind)
  values ((mark || '0000000-0000-0000-0000-000000000000')::uuid, auth.uid(), vote)
  on conflict (mark_id, user_id) do update set kind = excluded.kind;
end $$;
create function pg_temp.expect(what text, mark text, want text) returns void language plpgsql as $$
declare got text;
begin
  select concat_ws(' ', status, endorse_count, flag_count) into got
    from public.card_mechanic_marks where id = (mark || '0000000-0000-0000-0000-000000000000')::uuid;
  if got is distinct from want then raise exception '%: wanted %, got %', what, want, got; end if;
end $$;
create function pg_temp.refused(what text, statement text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when insufficient_privilege then return;
  end;
  raise exception '% was allowed', what;
end $$;

set role authenticated;

select pg_temp.vote(3, 'b', 'endorse');
select pg_temp.expect('a vote on someone else''s mark counts', 'b', 'proposed 1 0');
select pg_temp.vote(3, 'b', 'endorse');
select pg_temp.expect('voting twice counts once', 'b', 'proposed 1 0');
select pg_temp.vote(4, 'b', 'endorse');
select pg_temp.vote(5, 'b', 'endorse');
select pg_temp.expect('three endorsements accept it', 'b', 'accepted 3 0');
select pg_temp.vote(5, 'b', 'flag');
select pg_temp.expect('changing a vote moves it', 'b', 'flagged 2 1');

select pg_temp.vote(3, 'a', 'flag');
select pg_temp.expect('a locked mark counts votes and stays locked', 'a', 'locked 0 1');

select pg_temp.be(2);
select pg_temp.refused('locking your own mark',
  $$update public.card_mechanic_marks set status = 'locked' where mechanic_id = 'ramp'$$);
select pg_temp.refused('setting your own totals',
  $$update public.card_mechanic_marks set endorse_count = 9 where mechanic_id = 'ramp'$$);
select pg_temp.refused('adding a locked mark',
  $$insert into public.card_mechanic_marks (oracle_id, mechanic_id, status, proposed_by) values ('card', 'x', 'locked', auth.uid())$$);
select pg_temp.refused('adding a mark as the bot',
  $$insert into public.card_mechanic_marks (oracle_id, mechanic_id, source, proposed_by) values ('card', 'x', 'bot', auth.uid())$$);
select pg_temp.refused('counting votes by hand',
  $$select public.tally_mark_votes('a0000000-0000-0000-0000-000000000000')$$);
insert into public.card_mechanic_marks (oracle_id, mechanic_id, status, proposed_by)
  values ('card', 'treasure', 'proposed', auth.uid());

update public.card_mechanic_marks set relation = 'cause' where mechanic_id = 'ramp';
select pg_temp.expect('changing your mark starts its votes over', 'b', 'proposed 0 0');

select pg_temp.be(1);
update public.card_mechanic_marks set status = 'locked', locked_by = auth.uid() where mechanic_id = 'ramp';
select pg_temp.expect('the owner can lock', 'b', 'locked 0 0');
select pg_temp.be(2);
select pg_temp.refused('changing your mark once it is locked',
  $$update public.card_mechanic_marks set relation = 'both' where mechanic_id = 'ramp'$$);
select pg_temp.be(1);
update public.card_mechanic_marks set status = 'accepted', locked_by = null where mechanic_id = 'ramp';
select pg_temp.vote(3, 'b', 'endorse');
select pg_temp.expect('an endorsement does not lower an accepted mark', 'b', 'accepted 1 0');

reset role;
delete from auth.users where id::text like '%3';
select pg_temp.expect('a deleted account''s votes are removed', 'b', 'accepted 0 0');
delete from public.card_mechanic_marks;
select 'mark votes: all checks passed' as result;
