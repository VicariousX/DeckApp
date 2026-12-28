-- Votes on a card's mechanic marks now change the mark's totals, and only the
-- owner can lock a mark. Written against the live database as it was on
-- 2026-12-28. Safe to run twice. Existing marks keep their status.
begin;

-- ---------------------------------------------------------------------------
-- 1. The database counts the votes.
-- ---------------------------------------------------------------------------

-- The app used to count votes and write the totals itself, but row security only
-- lets a mark's author or the owner change a mark, so everyone else's totals were
-- dropped. This runs with the table owner's rights, so any vote is counted.
create or replace function public.tally_mark_votes(mark uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  endorsed integer;
  flagged integer;
begin
  -- Two people voting at once take turns, so the later count sees both votes.
  perform 1 from public.card_mechanic_marks m where m.id = mark for no key update;

  select count(*) filter (where v.kind = 'endorse'), count(*) filter (where v.kind = 'flag')
    into endorsed, flagged
    from public.card_mechanic_votes v
   where v.mark_id = mark;

  update public.card_mechanic_marks m
     set endorse_count = endorsed,
         flag_count = flagged,
         status = case
           -- The owner's decision stands. The totals still show what people think.
           when m.status in ('locked', 'rejected') then m.status
           when flagged > 0 then 'flagged'
           when endorsed >= 3 then 'accepted'
           -- An endorsement never lowers a mark the owner unlocked as accepted.
           when m.status = 'accepted' then 'accepted'
           else 'proposed'
         end
   where m.id = mark;
end $$;

create or replace function public.count_mark_votes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' then
    perform public.tally_mark_votes(old.mark_id);
  end if;
  if tg_op = 'INSERT' or (tg_op = 'UPDATE' and new.mark_id <> old.mark_id) then
    perform public.tally_mark_votes(new.mark_id);
  end if;
  return null;
end $$;

drop trigger if exists count_mark_votes on public.card_mechanic_votes;
create trigger count_mark_votes
  after insert or update or delete on public.card_mechanic_votes
  for each row execute function public.count_mark_votes();

-- ---------------------------------------------------------------------------
-- 2. Only the owner approves a mark.
-- ---------------------------------------------------------------------------

-- People still add marks and change their own. They cannot lock a mark, set its
-- totals, pass it off as the bot's, or change one the owner has locked.
-- Requests from the app run as anon or authenticated. Vote counting, the bot
-- functions and the SQL editor do not.
create or replace function public.guard_mark_approval()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') or public.is_vicariousx() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'proposed' or new.source <> 'community' or new.locked_by is not null
       or new.endorse_count <> 0 or new.flag_count <> 0 then
      raise exception 'New marks start as proposed' using errcode = '42501';
    end if;
    return new;
  end if;
  if old.status = 'locked' then
    raise exception 'This mark is locked' using errcode = '42501';
  end if;
  if (new.status, new.source, new.locked_by, new.endorse_count, new.flag_count)
     is distinct from (old.status, old.source, old.locked_by, old.endorse_count, old.flag_count) then
    raise exception 'Votes and the owner decide a mark''s status' using errcode = '42501';
  end if;
  if (new.oracle_id, new.mechanic_id, new.relation)
     is distinct from (old.oracle_id, old.mechanic_id, old.relation) then
    new.status := 'proposed';
  end if;
  return new;
end $$;

drop trigger if exists guard_mark_approval on public.card_mechanic_marks;
create trigger guard_mark_approval
  before insert or update on public.card_mechanic_marks
  for each row execute function public.guard_mark_approval();

-- Votes are about what the mark said. Once it says something else, they start over.
create or replace function public.clear_votes_on_mark_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.card_mechanic_votes where mark_id = new.id;
  return null;
end $$;

drop trigger if exists clear_votes_on_mark_change on public.card_mechanic_marks;
create trigger clear_votes_on_mark_change
  after update on public.card_mechanic_marks
  for each row
  when ((new.oracle_id, new.mechanic_id, new.relation)
        is distinct from (old.oracle_id, old.mechanic_id, old.relation))
  execute function public.clear_votes_on_mark_change();

-- Triggers call these. Nobody should call them directly.
revoke all on function public.tally_mark_votes(uuid) from public, anon, authenticated;
revoke all on function public.count_mark_votes() from public, anon, authenticated;
revoke all on function public.clear_votes_on_mark_change() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Count the votes already saved.
-- ---------------------------------------------------------------------------
select public.tally_mark_votes(v.mark_id)
  from (select distinct mark_id from public.card_mechanic_votes) v;

commit;
