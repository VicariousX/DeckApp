-- The owner's mark check: saving what was approved, taking a check back, and remembering what was
-- decided so that the same suggestion doesn't return. Marks people made are never touched, which
-- apply_mark_batch (20270101_mark_list.sql) already sees to. Changes no marks by itself.
-- Safe to run more than once.
begin;

-- A card and a mark somebody looked at: it has it, or it hasn't, whatever the wording rules say.
create table if not exists public.mark_decisions (
  oracle_id text not null,
  mechanic_id text not null references public.mechanics (id) on update cascade on delete cascade,
  has boolean not null,
  decided_by uuid,
  decided_at timestamptz not null default now(),
  primary key (oracle_id, mechanic_id)
);
alter table public.mark_decisions enable row level security;
revoke all on public.mark_decisions from anon, authenticated;
grant select on public.mark_decisions to authenticated;
drop policy if exists "mark decisions readable" on public.mark_decisions;
create policy "mark decisions readable" on public.mark_decisions for select to authenticated using (true);

-- changes: [{card, mark, action, relation, now, reason}], where now is what the mark said when it was read.
-- A long check is sent in parts under one name. Returns how many marks changed.
create or replace function public.save_mark_check(check_name text, changes jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare saved bigint;
begin
  if not coalesce(public.is_vicariousx(), false) then
    raise exception 'Only the owner can save a check' using errcode = '42501';
  end if;
  if check_name is null or check_name !~ '^check-[0-9TZ:.-]{10,40}$' then
    raise exception 'Not the name of a check' using errcode = '22023';
  end if;
  if jsonb_array_length(changes) > 1000 then
    raise exception 'At most 1,000 marks at a time' using errcode = '22023';
  end if;

  insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
  select check_name, c.card, c.mark, c.action, case when c.action <> 'remove' then c.relation end, coalesce(c.reason, '')
    from jsonb_to_recordset(changes) as c (card text, mark text, action text, relation text, now text, reason text)
    join public.mechanics k on k.id = c.mark and not k.retired
   where (c.action = 'add' and c.relation is not null)
      or (c.action = 'remove' or c.action = 'change' and c.relation is not null) and exists (
           -- Someone may have changed it since it was read.
           select 1 from public.card_mechanic_marks m
            where m.oracle_id = c.card and m.mechanic_id = c.mark and m.source = 'bot' and m.relation = c.now)
  on conflict do nothing;

  select coalesce(sum(a.done), 0) into saved from public.apply_mark_batch(check_name) a;
  return saved;
end $$;

-- Takes a whole check back. Only checks, never the larger batches.
create or replace function public.undo_mark_check(check_name text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce(public.is_vicariousx(), false) then
    raise exception 'Only the owner can undo a check' using errcode = '42501';
  end if;
  if check_name is null or check_name !~ '^check-' then
    raise exception 'Not the name of a check' using errcode = '22023';
  end if;
  return public.undo_mark_batch(check_name);
end $$;

-- has null forgets the decision.
create or replace function public.decide_mark(card text, mark text, has boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce(public.is_vicariousx(), false) then
    raise exception 'Only the owner can decide this' using errcode = '42501';
  end if;
  if decide_mark.has is null then
    delete from public.mark_decisions d where d.oracle_id = card and d.mechanic_id = mark;
  else
    insert into public.mark_decisions as d (oracle_id, mechanic_id, has, decided_by)
    values (card, mark, decide_mark.has, auth.uid())
    on conflict (oracle_id, mechanic_id) do update set has = excluded.has, decided_by = excluded.decided_by, decided_at = now();
  end if;
end $$;

-- The checks that still stand, newest first.
create or replace function public.recent_mark_checks()
returns table (name text, marks bigint, saved_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.batch, count(*), max(c.applied_at)
    from public.mark_changes c
   where public.is_vicariousx() and c.batch like 'check-%' and c.applied_at is not null
   group by c.batch order by 3 desc limit 5;
$$;

revoke all on function public.save_mark_check(text, jsonb), public.undo_mark_check(text),
  public.decide_mark(text, text, boolean), public.recent_mark_checks() from public, anon;
grant execute on function public.save_mark_check(text, jsonb), public.undo_mark_check(text),
  public.decide_mark(text, text, boolean), public.recent_mark_checks() to authenticated;

commit;
