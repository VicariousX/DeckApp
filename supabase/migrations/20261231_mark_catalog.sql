-- The owner (user_prefs.is_admin) can add and change marks and categories from the
-- app, on /marks. Everyone still reads them. Nobody can delete one from the app: a
-- mark taken off the list is only flagged as retired, so cards that have it keep it.
-- Safe to run more than once: it never overwrites a mark that is already there.
--
-- From here on the database is where the catalog lives. Don't re-run the older
-- catalog migrations: they would put the old names and descriptions back.
begin;

alter table public.mechanics
  -- Taken off the list. Existing marks on cards stay.
  add column if not exists retired boolean not null default false,
  -- Other marks that set this one off, for synergies: making Treasure is an artifact entering.
  add column if not exists fed_by text[] not null default '{}',
  -- A card type that sets it off, by being what it is.
  add column if not exists card_type text;

alter table public.mechanics drop constraint if exists mechanics_id_check;
alter table public.mechanics add constraint mechanics_id_check check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(id) <= 60);
alter table public.mechanics drop constraint if exists mechanics_text_check;
alter table public.mechanics add constraint mechanics_text_check check (
  length(btrim(name)) between 1 and 40 and length(hint) <= 200 and length(card_type) <= 40 and cardinality(fed_by) <= 40
);
alter table public.mechanics drop constraint if exists mechanics_family_fkey;
alter table public.mechanics add constraint mechanics_family_fkey foreign key (family) references public.mechanic_families (id);

alter table public.mechanic_families drop constraint if exists mechanic_families_text_check;
alter table public.mechanic_families add constraint mechanic_families_text_check check (
  id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(btrim(label)) between 1 and 40
);

-- Ids stay as they are, because marks on cards are stored under them.
revoke insert, update, delete, truncate on public.mechanics, public.mechanic_families from anon, authenticated;
grant insert (id, name, family, hint, fed_by, card_type, retired), update (name, family, hint, fed_by, card_type, retired)
  on public.mechanics to authenticated;
grant insert (id, label, sort), update (label, sort) on public.mechanic_families to authenticated;

drop policy if exists "owner adds mechanics" on public.mechanics;
create policy "owner adds mechanics" on public.mechanics
  for insert to authenticated with check ((select public.is_vicariousx()));
drop policy if exists "owner changes mechanics" on public.mechanics;
create policy "owner changes mechanics" on public.mechanics
  for update to authenticated using ((select public.is_vicariousx())) with check ((select public.is_vicariousx()));
drop policy if exists "owner adds mechanic families" on public.mechanic_families;
create policy "owner adds mechanic families" on public.mechanic_families
  for insert to authenticated with check ((select public.is_vicariousx()));
drop policy if exists "owner changes mechanic families" on public.mechanic_families;
create policy "owner changes mechanic families" on public.mechanic_families
  for update to authenticated using ((select public.is_vicariousx())) with check ((select public.is_vicariousx()));

-- How many cards have each mark, as {"etb": 1234, ...}.
create or replace function public.mechanic_card_counts()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(c.mechanic_id, c.cards), '{}'::jsonb)
  from (
    select m.mechanic_id, count(distinct m.oracle_id) as cards
    from public.card_mechanic_marks m
    where m.status <> 'rejected'
    group by m.mechanic_id
  ) c;
$$;
revoke all on function public.mechanic_card_counts() from public, anon;
grant execute on function public.mechanic_card_counts() to authenticated;

insert into public.mechanics (id, name, family, hint, fed_by, card_type)
values ('artifact-etb', 'Artifact ETB', 'battlefield', 'When an artifact enters, tokens included',
  '{treasure,clues,food,blood,powerstone,gold,maps,junk,incubate,thopters,servos}', 'Artifact')
on conflict (id) do nothing;

commit;
