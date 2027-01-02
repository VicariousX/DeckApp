-- More detailed marks: what a wider mark joined with the wrong cards now has its own.
-- Cards' own marks are changed separately, in supabase/mark_batches/2027-01-batch-14.sql, and can be undone.
-- Safe to run more than once. It leaves alone anything the owner has reworded since.
begin;

insert into public.mechanics (id, name, family, hint)
values
  ('artifact-dies', 'Artifacts to the graveyard', 'sacrifice', 'When artifacts go to the graveyard from the battlefield'),
  ('mana-doubler', 'Mana doubling', 'mana', 'Lands or other permanents make more mana when tapped'),
  ('attack-again', 'Doubles attack triggers', 'combat', 'Makes abilities that trigger on attacking trigger again'),
  ('hits-everyone', 'Damages every creature', 'damage', 'Damages all creatures, yours too'),
  ('low-life', 'Losing life matters', 'life', 'Better when you lose life or have little of it'),
  ('tap-ability', 'Tap ability', 'keywords', 'Has a {T} ability that does more than make mana, so untapping it helps'),
  ('opp-graveyard', 'Opponents'' graveyards', 'graveyard', 'Uses or counts cards in opponents'' graveyards'),
  ('top-set', 'Sets up the top card', 'library', 'Puts a card it picks on top of your library, or puts the top cards in order. Scry and Surveil are their own marks'),
  ('dig', 'Digs through the library', 'library', 'Looks at several top cards and takes some of them'),
  ('empty-library', 'Empties your library', 'wincons', 'Can exile, draw or mill your whole library at once'),
  ('big-power', 'Power matters', 'battlefield', 'Uses how much power your creatures have, such as drawing cards equal to it')
on conflict (id) do nothing;

update public.mechanics set hint = 'Better with a high life total. Wanting to lose life is its own mark' where id = 'lifelink-matter' and hint = 'Cares about life totals or losing life. Paying life is its own mark';
update public.mechanics set hint = 'Plays or reveals the top card. Choosing what is on top is Sets up the top card' where id = 'topdeck' and hint = 'Play or reveal the top card';
update public.mechanics set hint = 'When this creature is dealt damage, or any creature is' where id = 'enrage' and hint = 'When this creature is dealt damage';

commit;
