-- Keeps each play group's proposals, votes and formats to that group's own people.
-- Written against the live database as it was on 2027-01-02. Changes no saved rows. Safe to run twice.
begin;

-- These parts are live already, but were never written down here. A new database needs them.
alter table public.group_proposals
  add column if not exists kind text not null default 'rule',
  add column if not exists payload jsonb not null default '{}'::jsonb,
  add column if not exists status text not null default 'open';

create table if not exists public.group_formats (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.play_groups(id) on delete cascade,
  name text not null,
  rules jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.group_formats enable row level security;

alter table public.play_group_members drop constraint if exists play_group_members_role_check;
alter table public.play_group_members add constraint play_group_members_role_check
  check (role in ('owner', 'admin', 'member', 'pending'));

-- Each of these only answers a question about the person who is asking.
-- Someone who has asked to join, but was not let in yet, is not a member.
create or replace function public.is_group_member(play_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.play_groups g where g.id = play_group and g.owner_id = auth.uid()
  ) or exists (
    select 1 from public.play_group_members m
    where m.group_id = play_group and m.user_id = auth.uid() and m.role <> 'pending'
  );
$$;

create or replace function public.is_group_staff(play_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.play_groups g where g.id = play_group and g.owner_id = auth.uid()
  ) or exists (
    select 1 from public.play_group_members m
    where m.group_id = play_group and m.user_id = auth.uid() and m.role in ('owner', 'admin')
  );
$$;

create or replace function public.can_see_group(play_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_group_member(play_group) or exists (
    select 1 from public.play_groups g where g.id = play_group and g.is_public
  );
$$;

revoke all on function public.is_group_member(uuid) from public, anon;
revoke all on function public.is_group_staff(uuid) from public, anon;
revoke all on function public.can_see_group(uuid) from public, anon;
grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.is_group_staff(uuid) to authenticated;
grant execute on function public.can_see_group(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Proposals. The old staff rules compared m.group_id with itself, so an owner or
-- admin of any group passed for all of them.
-- ---------------------------------------------------------------------------
drop policy if exists "proposals readable" on public.group_proposals;
create policy "proposals readable" on public.group_proposals
  for select to authenticated
  using (public.can_see_group(group_id));

drop policy if exists "proposals create" on public.group_proposals;
create policy "proposals create" on public.group_proposals
  for insert to authenticated
  with check (auth.uid() = author_id and status = 'open' and public.is_group_member(group_id));

drop policy if exists "proposals status update" on public.group_proposals;
create policy "proposals status update" on public.group_proposals
  for update to authenticated
  using (public.is_group_staff(group_id))
  with check (public.is_group_staff(group_id));

drop policy if exists "proposals staff delete" on public.group_proposals;
create policy "proposals staff delete" on public.group_proposals
  for delete to authenticated
  using (public.is_group_staff(group_id));

-- ---------------------------------------------------------------------------
-- Votes. Looking up the proposal here follows the proposal's own reading rule.
-- ---------------------------------------------------------------------------
drop policy if exists "votes readable" on public.group_votes;
create policy "votes readable" on public.group_votes
  for select to authenticated
  using (exists (select 1 from public.group_proposals p where p.id = proposal_id));

drop policy if exists "votes write" on public.group_votes;
create policy "votes write" on public.group_votes
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.group_proposals p where p.id = proposal_id and public.is_group_member(p.group_id))
  );

-- ---------------------------------------------------------------------------
-- Formats. Anyone signed in could add or rewrite any group's formats.
-- ---------------------------------------------------------------------------
drop policy if exists "group formats readable" on public.group_formats;
create policy "group formats readable" on public.group_formats
  for select to authenticated
  using (public.can_see_group(group_id));

drop policy if exists "group formats write" on public.group_formats;
create policy "group formats write" on public.group_formats
  for insert to authenticated
  with check (created_by = auth.uid() and public.is_group_staff(group_id));

drop policy if exists "group formats update" on public.group_formats;
create policy "group formats update" on public.group_formats
  for update to authenticated
  using (public.is_group_staff(group_id))
  with check (public.is_group_staff(group_id));

-- ---------------------------------------------------------------------------
-- Friend requests. The person asking could accept their own request, or send one
-- that was accepted already. Now only the person asked can, and only the answer changes.
-- ---------------------------------------------------------------------------
drop policy if exists "friendships write" on public.friendships;
create policy "friendships write" on public.friendships
  for insert to authenticated
  with check (auth.uid() = requester_id and status = 'pending');

drop policy if exists "friendships update" on public.friendships;
create policy "friendships update" on public.friendships
  for update to authenticated
  using (auth.uid() = addressee_id)
  with check (auth.uid() = addressee_id);

revoke update on public.friendships from anon, authenticated;
grant update (status) on public.friendships to authenticated;

commit;
