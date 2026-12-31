-- Suggested marks wait for other people's votes, and enough votes settle them either way. How many is
-- a setting the owner can change, one to start with. Replaces the counting in 20261229_mark_votes.sql,
-- where only the owner could turn a mark down and it took three votes to accept one.
-- A suggestion is a mark somebody added, or a mark already on a card that somebody flagged. Whoever
-- raised it doesn't count as a vote for it. The owner's own answer (locked_by is set) stands.
-- Safe to run more than once.
begin;

create table if not exists public.mark_settings (
  only_row boolean primary key default true check (only_row),
  votes_needed integer not null default 1 check (votes_needed between 1 and 50)
);
insert into public.mark_settings default values on conflict do nothing;
alter table public.mark_settings enable row level security;
revoke all on public.mark_settings from anon, authenticated;
grant select on public.mark_settings to anon, authenticated;
drop policy if exists "mark settings readable" on public.mark_settings;
create policy "mark settings readable" on public.mark_settings for select to anon, authenticated using (true);

create or replace function public.tally_mark_votes(mark uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.card_mechanic_marks;
  needed integer := (select s.votes_needed from public.mark_settings s);
  endorsed integer;
  flagged integer;
  own text;
  lead integer;
  standing boolean;
begin
  -- Two people voting at once take turns, so the later count sees both votes.
  select * into m from public.card_mechanic_marks c where c.id = mark for no key update;
  if not found then return; end if;

  select count(*) filter (where v.kind = 'endorse'), count(*) filter (where v.kind = 'flag'),
         max(v.kind) filter (where v.user_id = m.proposed_by)
    into endorsed, flagged, own
    from public.card_mechanic_votes v
   where v.mark_id = mark;

  -- On the card before anyone questioned it: the catalog's own marks, and those the owner let through.
  standing := m.source = 'bot' or m.locked_by is not null;
  lead := case when standing then endorsed - greatest(flagged - 1, 0)
               else endorsed - flagged - case when own = 'endorse' then 1 else 0 end end;

  update public.card_mechanic_marks c
     set endorse_count = endorsed,
         flag_count = flagged,
         status = case
           when m.locked_by is not null and m.status in ('locked', 'rejected') then m.status
           when m.source <> 'bot' and m.status = 'locked' then m.status
           when standing and flagged = 0 or lead >= needed then
             case when m.source = 'bot' and m.locked_by is null then 'locked' else 'accepted' end
           when lead <= -needed then 'rejected'
           -- Whoever suggested it takes it back.
           when not standing and own = 'flag' and endorsed = 0 then 'rejected'
           when flagged > 0 then 'flagged'
           else 'proposed'
         end
   where c.id = mark;
end $$;
revoke all on function public.tally_mark_votes(uuid) from public, anon, authenticated;

-- An answer can be taken back.
drop policy if exists "votes delete own" on public.card_mechanic_votes;
create policy "votes delete own" on public.card_mechanic_votes
  for delete to authenticated using (user_id = auth.uid());
grant delete on public.card_mechanic_votes to authenticated;

-- Changes the number and settles what now has enough votes. What was settled before stays settled.
create or replace function public.set_votes_needed(votes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce(public.is_vicariousx(), false) then
    raise exception 'Only the owner can change this' using errcode = '42501';
  end if;
  update public.mark_settings set votes_needed = votes where only_row;
  perform public.tally_mark_votes(c.id)
     from public.card_mechanic_marks c
    where c.status in ('proposed', 'flagged') and c.endorse_count + c.flag_count > 0;
end $$;
revoke all on function public.set_votes_needed(integer) from public, anon;
grant execute on function public.set_votes_needed(integer) to authenticated;

-- The waiting list reads these few out of a hundred thousand.
create index if not exists card_mechanic_marks_waiting
  on public.card_mechanic_marks (created_at) where status in ('proposed', 'flagged');

-- Votes already saved. Before this, a flag on one of the catalog's own marks changed nothing.
select public.tally_mark_votes(v.mark_id)
  from (select distinct mark_id from public.card_mechanic_votes) v;

commit;
