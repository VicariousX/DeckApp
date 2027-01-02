-- Ten more detailed marks, for what many known combos share and no mark said.
-- Cards' own marks are changed separately, in supabase/mark_batches/2027-01-batch-15.sql, and can be undone.
-- Safe to run more than once. It leaves alone anything the owner has reworded since.
begin;

insert into public.mechanics (id, name, family, hint)
values
  ('recall', 'Returns your own cards', 'battlefield', 'Returns permanents you control to your hand, so you can play them again'),
  ('huge', 'Huge creature', 'battlefield', 'Has power 7 or more, or can grow that big by itself'),
  ('keeps-board', 'Protects your board', 'battlefield', 'All your creatures or permanents survive a board wipe'),
  ('gives-away', 'Gives your cards away', 'battlefield', 'Another player gains control of a permanent of your choice'),
  ('drawback', 'Bad for its controller', 'battlefield', 'Hurts or limits whoever controls it, so giving it away is good'),
  ('self-untap', 'Untaps itself', 'keywords', 'Has an ability that untaps it, for a cost'),
  ('ability-cheaper', 'Cheaper abilities', 'keywords', 'Makes activated abilities cost less'),
  ('hits-again', 'Repeatable damage', 'damage', 'A permanent that can damage a chosen creature or any target again and again'),
  ('any-type', 'Changes creature types', 'tribes', 'Makes your creatures another creature type, or every type'),
  ('combat-start', 'Start of combat', 'combat', 'Does something at the beginning of combat on your turn, so extra combats help')
on conflict (id) do nothing;

commit;
