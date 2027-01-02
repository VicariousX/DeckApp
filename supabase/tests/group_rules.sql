-- Checks 20270111_group_rules.sql on a throwaway local database, never the live one:
--   createdb groups && psql -v ON_ERROR_STOP=1 -d groups -f supabase/tests/group_rules.sql
-- Run from the repository root. Prints "group rules: all checks passed".
\set ON_ERROR_STOP 1

-- The parts of Supabase the group tables rely on.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select current_user::text $$;
grant usage on schema auth to anon, authenticated;
alter default privileges in schema public grant all on tables to authenticated;

\ir ../../deckbuilder-backend/sql/20261010_social.sql

-- What was added to the live database by hand, as read from it on 2027-01-02.
alter table public.play_groups add column is_public boolean not null default true;
alter table public.play_group_members drop constraint play_group_members_role_check;
alter table public.play_group_members add constraint play_group_members_role_check check (role in ('owner', 'admin', 'member', 'pending'));
alter table public.group_proposals
  add column kind text not null default 'rule',
  add column payload jsonb not null default '{}',
  add column status text not null default 'open';
create table public.group_formats (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.play_groups(id) on delete cascade,
  name text not null,
  rules jsonb not null default '{}',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.group_formats enable row level security;
create policy "groups listable" on public.play_groups for select using (auth.role() = 'authenticated');
create policy "group formats readable" on public.group_formats for select using (auth.role() = 'authenticated');
create policy "group formats write" on public.group_formats for insert with check (auth.role() = 'authenticated');
create policy "group formats update" on public.group_formats for update using (auth.role() = 'authenticated');
create policy "proposals status update" on public.group_proposals for update using (
  exists (select 1 from public.play_groups g where g.id = group_id and g.owner_id = auth.uid())
  or exists (select 1 from public.play_group_members m where m.group_id = m.group_id and m.user_id = auth.uid() and m.role in ('owner', 'admin'))
);
create policy "proposals staff delete" on public.group_proposals for delete using (
  exists (select 1 from public.play_groups g where g.id = group_id and g.owner_id = auth.uid())
  or exists (select 1 from public.play_group_members m where m.group_id = m.group_id and m.user_id = auth.uid() and m.role in ('owner', 'admin'))
);

-- Group a is public and group b is private. 1 owns a, 2 is its admin and 3 its member.
-- 4 owns b, 5 is its member and 6 has asked to join it. 7 is in neither.
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 7) n;
insert into public.profiles (id) select id from auth.users;
insert into public.play_groups (id, name, owner_id, is_public) values
  ('a0000000-0000-0000-0000-000000000000', 'a', '00000000-0000-0000-0000-000000000001', true),
  ('b0000000-0000-0000-0000-000000000000', 'b', '00000000-0000-0000-0000-000000000004', false);
insert into public.play_group_members (group_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000001', 'owner'),
  ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000002', 'admin'),
  ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000003', 'member'),
  ('b0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000004', 'owner'),
  ('b0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000005', 'member'),
  ('b0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000006', 'pending');
insert into public.group_proposals (id, group_id, author_id, title) values
  ('a1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000003', 'in a'),
  ('b1000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000005', 'in b');
insert into public.group_formats (group_id, name) values
  ('a0000000-0000-0000-0000-000000000000', 'format a'), ('b0000000-0000-0000-0000-000000000000', 'format b');
insert into public.group_votes values ('b1000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000005', 'yes');
insert into public.friendships (requester_id, addressee_id) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002');

create function pg_temp.be(n int) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || n, false) $$;
create function pg_temp.expect(what text, got bigint, want bigint) returns void language plpgsql as
  $$ begin if got is distinct from want then raise exception '%: wanted %, got %', what, want, got; end if; end $$;
-- How many rows a statement changed. A rule that hides a row changes none and says nothing.
create function pg_temp.changed(statement text) returns bigint language plpgsql as
  $$ declare n bigint; begin execute statement; get diagnostics n = row_count; return n; end $$;
create function pg_temp.refused(what text, statement text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when insufficient_privilege then return;
  end;
  raise exception '%: was allowed', what;
end $$;

-- The holes are really there before the change.
begin;
set local role authenticated;
select pg_temp.be(2);
select pg_temp.expect('before: an admin of a approves in b', pg_temp.changed($$ update public.group_proposals set status = 'approved' where title = 'in b' $$), 1);
select pg_temp.be(7);
select pg_temp.expect('before: an outsider rewrites a format', pg_temp.changed($$ update public.group_formats set name = 'x' where name = 'format b' $$), 1);
rollback;

\ir ../migrations/20270111_group_rules.sql
\ir ../migrations/20270111_group_rules.sql

set role authenticated;

-- Staff of one group have no say in another.
select pg_temp.be(2);
select pg_temp.expect('an admin of a cannot approve in b', pg_temp.changed($$ update public.group_proposals set status = 'approved' where title = 'in b' $$), 0);
select pg_temp.expect('or delete there', pg_temp.changed($$ delete from public.group_proposals where title = 'in b' $$), 0);
select pg_temp.expect('or rewrite its formats', pg_temp.changed($$ update public.group_formats set name = 'x' where name = 'format b' $$), 0);
select pg_temp.refused('adding a format to b', $$ insert into public.group_formats (group_id, name, created_by) values ('b0000000-0000-0000-0000-000000000000', 'x', auth.uid()) $$);
select pg_temp.refused('moving a proposal into b', $$ update public.group_proposals set group_id = 'b0000000-0000-0000-0000-000000000000' where title = 'in a' $$);

-- Members take part, and don't decide.
select pg_temp.be(3);
insert into public.group_proposals (group_id, author_id, title) values ('a0000000-0000-0000-0000-000000000000', auth.uid(), 'second in a');
insert into public.group_votes values ('a1000000-0000-0000-0000-000000000000', auth.uid(), 'yes')
  on conflict (proposal_id, user_id) do update set vote = excluded.vote;
insert into public.group_votes values ('a1000000-0000-0000-0000-000000000000', auth.uid(), 'no')
  on conflict (proposal_id, user_id) do update set vote = excluded.vote;
select pg_temp.expect('a member changes their vote', (select count(*) from public.group_votes where vote = 'no'), 1);
select pg_temp.expect('a member cannot approve', pg_temp.changed($$ update public.group_proposals set status = 'approved' $$), 0);
select pg_temp.refused('a member adding a format', $$ insert into public.group_formats (group_id, name, created_by) values ('a0000000-0000-0000-0000-000000000000', 'x', auth.uid()) $$);
select pg_temp.refused('a proposal that is approved already', $$ insert into public.group_proposals (group_id, author_id, title, status) values ('a0000000-0000-0000-0000-000000000000', auth.uid(), 'x', 'approved') $$);
select pg_temp.refused('a proposal in someone else''s name', $$ insert into public.group_proposals (group_id, author_id, title) values ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000001', 'x') $$);

-- The group's own staff can still do all of it: an admin, and an owner.
select pg_temp.be(2);
insert into public.group_formats (group_id, name, created_by) values ('a0000000-0000-0000-0000-000000000000', 'approved', auth.uid());
select pg_temp.expect('the admin approves', pg_temp.changed($$ update public.group_proposals set status = 'approved' where title = 'in a' $$), 1);
select pg_temp.be(1);
select pg_temp.expect('the owner edits a format', pg_temp.changed($$ update public.group_formats set name = 'renamed' where name = 'approved' $$), 1);
select pg_temp.expect('the owner removes a proposal', pg_temp.changed($$ delete from public.group_proposals where title = 'second in a' $$), 1);

-- Someone in neither group reads the public one only, and takes part in none.
select pg_temp.be(7);
select pg_temp.expect('outsiders read public proposals', (select count(*) from public.group_proposals), 1);
select pg_temp.expect('and public formats', (select count(*) from public.group_formats), 2);
select pg_temp.expect('and public votes', (select count(*) from public.group_votes), 1);
select pg_temp.refused('an outsider''s proposal', $$ insert into public.group_proposals (group_id, author_id, title) values ('a0000000-0000-0000-0000-000000000000', auth.uid(), 'x') $$);
select pg_temp.refused('an outsider''s vote', $$ insert into public.group_votes values ('a1000000-0000-0000-0000-000000000000', auth.uid(), 'yes') $$);

-- Asking to join a private group opens nothing. Being let in does.
select pg_temp.be(6);
select pg_temp.expect('a pending member reads only the public group', (select count(*) from public.group_formats where name = 'format b'), 0);
select pg_temp.refused('a pending member''s proposal', $$ insert into public.group_proposals (group_id, author_id, title) values ('b0000000-0000-0000-0000-000000000000', auth.uid(), 'x') $$);
select pg_temp.be(5);
select pg_temp.expect('a member reads the private group', (select count(*) from public.group_formats where name = 'format b'), 1);
select pg_temp.expect('with its votes', (select count(*) from public.group_votes where proposal_id::text like 'b%'), 1);

-- Only the person asked can accept a friend request.
select pg_temp.be(1);
select pg_temp.expect('accepting your own request', pg_temp.changed($$ update public.friendships set status = 'accepted' $$), 0);
select pg_temp.refused('a request that is accepted already', $$ insert into public.friendships (requester_id, addressee_id, status) values (auth.uid(), '00000000-0000-0000-0000-000000000003', 'accepted') $$);
insert into public.friendships (requester_id, addressee_id) values (auth.uid(), '00000000-0000-0000-0000-000000000004');
select pg_temp.be(2);
select pg_temp.refused('changing who asked', $$ update public.friendships set requester_id = '00000000-0000-0000-0000-000000000005' $$);
select pg_temp.expect('accepting a request you got', pg_temp.changed($$ update public.friendships set status = 'accepted' $$), 1);

reset role;
set role anon;
select pg_temp.refused('signed-out reading', 'select * from public.group_formats');
reset role;
select pg_temp.expect('no proposal was lost', (select count(*) from public.group_proposals), 2);

\echo 'group rules: all checks passed'
