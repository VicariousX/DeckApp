-- Checks 20270104_mark_checks.sql on a throwaway local database, never the live one:
--   createdb markchecks && psql -v ON_ERROR_STOP=1 -d markchecks -f supabase/tests/mark_checks.sql
-- Run from the repository root. Prints "mark checks: all checks passed".
\set ON_ERROR_STOP 1
\ir mark_list.sql

create schema auth;
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
create function public.is_vicariousx() returns boolean language sql stable security definer set search_path = '' as
  $$ select auth.uid() = '00000000-0000-0000-0000-000000000001' $$;

\ir ../migrations/20270104_mark_checks.sql
\ir ../migrations/20270104_mark_checks.sql

truncate public.card_mechanic_marks, public.mark_changes;
insert into public.card_mechanic_marks (oracle_id, mechanic_id, relation, status, source) values
  ('a', 'heroic', 'cause', 'locked', 'bot'), ('b', 'pump', 'cause', 'locked', 'bot'),
  ('c', 'pump', 'cause', 'proposed', 'community'), ('d', 'bite', 'benefit', 'locked', 'bot');
create table start as select oracle_id, mechanic_id, relation, status, source from public.card_mechanic_marks;
grant select on public.card_mechanic_marks, start to authenticated;

create function pg_temp.refused(command text) returns boolean language plpgsql as $$
begin
  execute command;
  return false;
exception when insufficient_privilege or invalid_parameter_value then return true;
end $$;

-- Somebody else.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
set role authenticated;
do $$ begin
  assert pg_temp.refused($q$ select public.save_mark_check('check-2027-01-04T00:00:00', '[]') $q$), 'others can''t save';
  assert pg_temp.refused($q$ select public.undo_mark_check('check-2027-01-04T00:00:00') $q$), 'others can''t undo';
  assert pg_temp.refused($q$ select public.decide_mark('a', 'heroic', true) $q$), 'others can''t decide';
  assert pg_temp.refused($q$ insert into public.mark_decisions values ('a', 'heroic', true) $q$), 'nor write one directly';
  assert (select count(*) from public.recent_mark_checks()) = 0, 'and see no checks';
end $$;

-- The owner.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$ begin
  assert public.save_mark_check('check-2027-01-04T00:00:00', '[
    {"card": "a", "mark": "heroic", "action": "change", "relation": "both", "now": "cause", "reason": "x"},
    {"card": "b", "mark": "pump", "action": "remove", "now": "cause", "reason": "x"},
    {"card": "c", "mark": "pump", "action": "remove", "now": "cause", "reason": "a person made it"},
    {"card": "d", "mark": "bite", "action": "remove", "now": "cause", "reason": "changed since it was read"},
    {"card": "e", "mark": "flicker", "action": "add", "relation": "cause", "reason": "off the list"}]') = 2, 'only what still fits is saved';
  assert public.save_mark_check('check-2027-01-04T00:00:00', '[
    {"card": "e", "mark": "bite", "action": "add", "relation": "cause", "reason": "x"}]') = 1, 'a second part joins it';
  assert (select marks from public.recent_mark_checks()) = 3, 'one check, three marks';
  assert exists (select 1 from public.card_mechanic_marks where oracle_id = 'c' and source = 'community'), 'people''s marks stay';
  assert (select count(*) from public.card_mechanic_marks where oracle_id in ('d', 'e')) = 2, 'one kept, one added';
  assert pg_temp.refused($q$ select public.undo_mark_check('2026-12-batch-1') $q$), 'the big batches can''t be undone from here';
  assert public.undo_mark_check('check-2027-01-04T00:00:00') = 3, 'undone';
  assert not exists (
    (select oracle_id, mechanic_id, relation, status, source from public.card_mechanic_marks except select * from start)
    union all (select * from start except select oracle_id, mechanic_id, relation, status, source from public.card_mechanic_marks)), 'back as it was';
  assert (select count(*) from public.recent_mark_checks()) = 0, 'and off the list';
  perform public.decide_mark('a', 'heroic', false);
  perform public.decide_mark('a', 'heroic', true);
  assert (select has from public.mark_decisions) , 'the last decision counts';
  perform public.decide_mark('a', 'heroic', null);
  assert not exists (select 1 from public.mark_decisions), 'and can be forgotten';
end $$;
reset role;
do $$ begin raise notice 'mark checks: all checks passed'; end $$;
