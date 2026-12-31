-- One more mark, from reading the most played cards: abilities that trigger when a creature spell is cast.
-- Safe to run more than once.
insert into public.mechanics (id, name, family, hint, card_type)
values ('creature-spell', 'Creature spells', 'spells', 'Whenever a creature spell is cast. Not every spell, and not a creature entering', 'Creature')
on conflict (id) do nothing;
