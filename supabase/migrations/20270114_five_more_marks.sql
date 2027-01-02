-- Five more detailed marks, for what many known combos share and no mark said.
-- Cards' own marks are changed separately, in supabase/mark_batches/2027-01-batch-16.sql, and can be undone.
-- Safe to run more than once. It leaves alone anything the owner has reworded since.
begin;

insert into public.mechanics (id, name, family, hint)
values
  ('big-hit', 'Big damage to a creature', 'damage', 'A lot of damage, or any amount, to a creature you choose'),
  ('damage-proof', 'Takes no damage', 'damage', 'Prevents damage to itself or to your creatures'),
  ('deadly-cost', 'Could lose you the game', 'wincons', 'Loses you the game later, or can cost any amount of life'),
  ('counter-off', 'Takes counters off', 'battlefield', 'Removes counters from other permanents, or stops them'),
  ('bad-counters', 'Better without its counters', 'battlefield', 'Its counters make it leave or hold it back, such as cumulative upkeep')
on conflict (id) do nothing;

commit;
