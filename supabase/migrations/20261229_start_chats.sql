-- Starting a chat always failed. The app added a conversation and read it back in
-- one step, but row security only shows a conversation to its members, and nobody
-- was a member yet. These functions create the chat and its members together.
-- Written against the live database as it was on 2026-12-29. Safe to run twice.
begin;

-- Opens the direct message between the person asking and one other player. Asking
-- again, from either side, returns the same chat.
create or replace function public.start_dm(other_user uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  chat uuid;
begin
  if me is null then
    raise exception 'Sign in to message a player.' using errcode = '42501';
  end if;
  if other_user is null or other_user = me then
    raise exception 'Pick another player to message.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = other_user) then
    raise exception 'That player was not found.' using errcode = 'P0002';
  end if;

  -- Two people messaging each other at the same moment take turns, so they share
  -- one chat instead of making two.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('dm:' || least(me, other_user)::text || greatest(me, other_user)::text, 0)
  );

  select c.id into chat
    from public.conversations c
    join public.conversation_members mine on mine.conversation_id = c.id and mine.user_id = me
    join public.conversation_members theirs on theirs.conversation_id = c.id and theirs.user_id = other_user
   where c.kind = 'dm'
   order by c.created_at
   limit 1;

  if chat is null then
    insert into public.conversations (kind) values ('dm') returning id into chat;
    insert into public.conversation_members (conversation_id, user_id)
      values (chat, me), (chat, other_user);
  end if;
  return chat;
end $$;

-- Opens a play group's chat and adds the person asking. A pending request to join
-- the group does not count as being in it.
create or replace function public.open_group_chat(play_group uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  chat uuid;
begin
  if me is null or not exists (
    select 1 from public.play_group_members m
    where m.group_id = play_group and m.user_id = me and m.role <> 'pending'
  ) then
    raise exception 'Join the group before opening its chat.' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('group:' || play_group::text, 0)
  );

  select c.id into chat
    from public.conversations c
   where c.kind = 'group' and c.group_id = play_group
   order by c.created_at
   limit 1;

  if chat is null then
    insert into public.conversations (kind, group_id, title)
      select 'group', g.id, g.name from public.play_groups g where g.id = play_group
      returning id into chat;
  end if;
  insert into public.conversation_members (conversation_id, user_id)
    values (chat, me)
    on conflict do nothing;
  return chat;
end $$;

revoke all on function public.start_dm(uuid) from public, anon;
revoke all on function public.open_group_chat(uuid) from public, anon;
grant execute on function public.start_dm(uuid) to authenticated;
grant execute on function public.open_group_chat(uuid) to authenticated;

-- Chats now only come from the functions above. The old rule let anyone signed in
-- add a chat to any group under any title.
drop policy if exists "conversations create" on public.conversations;

commit;
