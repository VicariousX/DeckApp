-- Only VicariousX may change which mechanic or relation a mark uses.
-- The owner is the account marked is_admin. A name or an email is not proof.
create or replace function public.is_vicariousx()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_prefs prefs
    where prefs.user_id = auth.uid() and prefs.is_admin
  );
$$;

revoke all on function public.is_vicariousx() from public, anon;
grant execute on function public.is_vicariousx() to authenticated;

drop policy if exists "marks update vicarious" on public.card_mechanic_marks;
create policy "marks update vicarious" on public.card_mechanic_marks
  for update to authenticated
  using (public.is_vicariousx())
  with check (public.is_vicariousx());

-- This runs as whoever is making the change. App users are anon or authenticated.
-- The mechanic bot writes through bot_apply_marks, which runs as the database
-- owner, so it can still change the relation on a mark it made.
create or replace function public.guard_mark_edit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if new.mechanic_id is not distinct from old.mechanic_id
     and new.relation is not distinct from old.relation
     and new.oracle_id is not distinct from old.oracle_id then
    return new;
  end if;
  if public.is_vicariousx() then
    return new;
  end if;
  raise exception 'Only VicariousX can edit marks';
end $$;

drop trigger if exists guard_mark_edit on public.card_mechanic_marks;
create trigger guard_mark_edit
  before update on public.card_mechanic_marks
  for each row
  execute function public.guard_mark_edit();
