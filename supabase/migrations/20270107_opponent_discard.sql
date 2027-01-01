-- Tells apart you discarding and an opponent discarding, as draw and opponent-draws already do.
-- Cards' own marks are changed separately, in supabase/mark_batches, and can be undone.
-- Safe to run more than once. It leaves alone anything the owner has reworded since.
begin;

insert into public.mechanics (id, name, family, hint, fed_by)
values ('opponent-discard', 'Opponents discarding', 'cardflow', 'Makes an opponent discard, or cares when one does. Your own discards are Discard', '{wheels}')
on conflict (id) do nothing;

update public.mechanics set hint = 'You discard a card, as a cost or an effect. An opponent discarding has its own mark' where id = 'discard' and hint = 'Discard as cost or effect';

commit;
