-- Ramp is only for cards that make extra mana without a condition. Two new marks take the rest: extra
-- mana that needs something first, and mana of more than one color.
-- Safe to run more than once. It leaves Ramp's description alone if the owner has reworded it.
insert into public.mechanics (id, name, family, hint)
values
  ('conditional-ramp', 'Conditional ramp', 'mana', 'Makes extra mana, but only if a condition is met, or as much as the board allows'),
  ('mana-fixing', 'Mana fixing', 'mana', 'Gives or finds mana of more than one color. Not extra mana by itself')
on conflict (id) do nothing;

update public.mechanics set hint = 'Makes extra mana without a condition. A land that taps for one mana is not ramp'
where id = 'ramp' and hint = 'Accelerates mana';
