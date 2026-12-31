-- Checks 20270101_mark_list.sql on a throwaway local database, never the live one:
--   createdb marklist && psql -v ON_ERROR_STOP=1 -d marklist -f supabase/tests/mark_list.sql
-- Run from the repository root. Prints "mark list: all checks passed".
\set ON_ERROR_STOP 1
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;
create table public.mechanic_families (id text primary key, label text not null, sort int not null);
insert into public.mechanic_families select f, f, 0 from unnest(array['battlefield', 'combat', 'costs', 'keywords']) f;
create table public.mechanics (
  id text primary key, name text not null, family text not null references public.mechanic_families (id), hint text not null default '',
  retired boolean not null default false, fed_by text[] not null default '{}', card_type text
);
insert into public.mechanics values
  ('etb', 'ETB', 'battlefield', 'Enters the battlefield'),
  ('bite', 'Bite', 'combat', 'My own words'),
  ('flicker', 'Flicker', 'battlefield', 'Exile and return'),
  ('heroic', 'Heroic', 'keywords', 'When you cast a spell that targets this creature');
create table public.card_mechanic_marks (
  id uuid primary key default gen_random_uuid(), oracle_id text not null, mechanic_id text not null,
  relation text not null default 'both', status text not null default 'proposed', source text not null default 'community',
  endorse_count int not null default 0, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index on public.card_mechanic_marks (oracle_id, mechanic_id) where source = 'bot';

\ir ../migrations/20270101_mark_list.sql
\ir ../migrations/20270101_mark_list.sql

insert into public.card_mechanic_marks (oracle_id, mechanic_id, relation, status, source, endorse_count) values
  ('a', 'heroic', 'cause', 'locked', 'bot', 2), ('b', 'fight', 'cause', 'locked', 'bot', 1),
  ('c', 'fight', 'cause', 'proposed', 'community', 0), ('d', 'pump', 'both', 'proposed', 'community', 0);
create table before as select * from public.card_mechanic_marks;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason) values
  ('t', 'a', 'heroic', 'change', 'benefit', 'x'), ('t', 'b', 'fight', 'remove', null, 'x'), ('t', 'b', 'bite', 'add', 'cause', 'x'),
  ('t', 'c', 'fight', 'remove', null, 'x'), ('t', 'd', 'pump', 'add', 'cause', 'x');

do $$ begin
  assert (select hint from public.mechanics where id = 'etb') like 'When another%', 'the old description is replaced';
  assert (select hint from public.mechanics where id = 'bite') = 'My own words', 'the owner''s words stay';
  assert (select retired from public.mechanics where id = 'flicker'), 'flicker is off the list';
  assert (select count(*) from public.mechanics) = 10, 'six new marks';
  assert (select sum(done) from public.apply_mark_batch('t')) = 3, 'three changes apply, and people''s marks stay';
  assert (select coalesce(sum(done), 0) from public.apply_mark_batch('t')) = 0, 'a second run does nothing';
  assert (select relation from public.card_mechanic_marks where oracle_id = 'a') = 'benefit', 'changed';
  assert not exists (select 1 from public.card_mechanic_marks where oracle_id = 'b' and mechanic_id = 'fight'), 'removed';
  assert exists (select 1 from public.card_mechanic_marks where oracle_id = 'b' and mechanic_id = 'bite' and status = 'locked'), 'added';
  assert (select count(*) from public.card_mechanic_marks where source = 'community') = 2, 'people''s marks are as they were';
  assert public.undo_mark_batch('t') = 3, 'undone';
  assert not exists (
    (select id, oracle_id, mechanic_id, relation, status, source, endorse_count, created_at from public.card_mechanic_marks
     except select id, oracle_id, mechanic_id, relation, status, source, endorse_count, created_at from before)
    union all
    (select id, oracle_id, mechanic_id, relation, status, source, endorse_count, created_at from before
     except select id, oracle_id, mechanic_id, relation, status, source, endorse_count, created_at from public.card_mechanic_marks)
  ), 'undo puts every mark back';
  assert not has_table_privilege('authenticated', 'public.mark_changes', 'select'), 'the record is private';
  assert not has_function_privilege('authenticated', 'public.undo_mark_batch(text)', 'execute'), 'nobody runs it from the app';
  raise notice 'mark list: all checks passed';
end $$;
