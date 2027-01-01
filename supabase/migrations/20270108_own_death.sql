-- Tells apart a card's own death and watching other creatures die, as enters-ability and etb already do.
-- Cards' own marks are changed separately, in supabase/mark_batches, and can be undone.
-- Safe to run more than once. It leaves alone anything the owner has reworded since.
begin;

insert into public.mechanics (id, name, family, hint)
values ('own-death', 'Own death', 'sacrifice', 'Its own ability when it dies or goes to the graveyard. Sacrificing it uses it. Watching other creatures die is Dies triggers')
on conflict (id) do nothing;

update public.mechanics set hint = 'When other creatures die. Only its own death is Own death' where id = 'dies' and hint = 'When a creature dies, this one included';

commit;
