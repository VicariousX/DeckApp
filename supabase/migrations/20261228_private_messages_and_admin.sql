-- Closes two holes: reading other people's messages, and making yourself the admin.
-- Written against the live database as it was on 2026-12-28. Safe to run twice.
begin;

-- ---------------------------------------------------------------------------
-- 1. Messages belong to the people in the conversation.
-- ---------------------------------------------------------------------------

-- These two look past row security so the policies below can use them without
-- recursing. Each one only answers a question about the person who is asking.
create or replace function public.is_conversation_member(conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = conversation and cm.user_id = auth.uid()
  );
$$;

-- You can add yourself to the chat of a group you are in. A pending request does
-- not count. Nobody can add themselves to a direct message.
create or replace function public.can_join_conversation(conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversations c
    join public.play_group_members m on m.group_id = c.group_id
    where c.id = conversation
      and c.kind = 'group'
      and m.user_id = auth.uid()
      and m.role <> 'pending'
  );
$$;

revoke all on function public.is_conversation_member(uuid) from public, anon;
revoke all on function public.can_join_conversation(uuid) from public, anon;
grant execute on function public.is_conversation_member(uuid) to authenticated;
grant execute on function public.can_join_conversation(uuid) to authenticated;

-- The old rule compared cm.conversation_id with itself, so being in any
-- conversation opened all of them.
drop policy if exists "messages readable" on public.messages;
create policy "messages readable" on public.messages
  for select to authenticated
  using (public.is_conversation_member(conversation_id));

drop policy if exists "messages send" on public.messages;
create policy "messages send" on public.messages
  for insert to authenticated
  with check (auth.uid() = sender_id and public.is_conversation_member(conversation_id));

-- Without these, anyone could look up a conversation and add themselves to it.
drop policy if exists "conversation members readable" on public.conversation_members;
create policy "conversation members readable" on public.conversation_members
  for select to authenticated
  using (user_id = auth.uid() or public.is_conversation_member(conversation_id));

drop policy if exists "conversation members join" on public.conversation_members;
create policy "conversation members join" on public.conversation_members
  for insert to authenticated
  with check (user_id = auth.uid() and public.can_join_conversation(conversation_id));

-- Group chats are only as private as the group. People could add themselves to
-- any group in any role, including owner.
alter table public.play_groups
  add column if not exists is_public boolean not null default true;

drop policy if exists "members join" on public.play_group_members;
create policy "members join" on public.play_group_members
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and (
      play_group_members.role = 'pending'
      or exists (
        select 1 from public.play_groups g
        where g.id = play_group_members.group_id
          and (
            g.owner_id = auth.uid()
            or (play_group_members.role = 'member' and g.is_public)
          )
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 2. The admin is an account, not a name.
-- ---------------------------------------------------------------------------

-- user_prefs.is_admin already marks the owner's account. Stop here if anyone
-- else has set it, because locking it would make that permanent.
do $$
begin
  if (select count(*) from public.user_prefs where is_admin) > 1 then
    raise exception 'More than one account is marked is_admin. Clear the wrong ones, then run this again.';
  end if;
end $$;

-- Each person can write their own user_prefs row, which included is_admin.
-- Requests from the app run as anon or authenticated. The SQL editor does not.
create or replace function public.guard_admin_flag()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' and new.is_admin then
      raise exception 'is_admin cannot be set from the app' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and new.is_admin is distinct from old.is_admin then
      raise exception 'is_admin cannot be set from the app' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists guard_admin_flag on public.user_prefs;
create trigger guard_admin_flag
  before insert or update on public.user_prefs
  for each row execute function public.guard_admin_flag();

-- The sleeve limit also let through anyone whose name or email said vicariousx.
create or replace function public.enforce_sleeve_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing integer;
begin
  if exists (
    select 1 from public.user_prefs prefs
    where prefs.user_id = new.user_id and prefs.is_admin
  ) then
    return new;
  end if;
  select count(*) into existing
  from public.card_sleeves
  where user_id = new.user_id and id is distinct from new.id;
  if existing >= 5 then
    raise exception 'Sleeve limit is 5';
  end if;
  return new;
end $$;

commit;
