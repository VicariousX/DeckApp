update public.mechanics
set name = 'Convoke',
    hint = 'Tap creatures to help pay'
where id = 'convoke';

update public.mechanics
set name = 'Morph',
    hint = 'Turn a face-down creature face up, including megamorph'
where id = 'morph';

update public.mechanics
set name = 'Manifest',
    hint = 'Put the top card of a library onto the battlefield face down'
where id = 'manifest';

update public.mechanics
set name = 'Phase out',
    hint = 'Phase a permanent out, including the phasing keyword'
where id = 'phasing';

update public.mechanics
set hint = 'Devotion to a color, counting mana symbols. Includes the ability word and the God rule. Not devotion counters'
where id = 'devotion';

insert into public.mechanics (id, name, family, hint) values
  ('improvise', 'Improvise', 'costs', 'Tap artifacts to help pay'),
  ('disguise', 'Disguise', 'keywords', 'A face-down 2/2 with ward that turns face up'),
  ('crime', 'Crime', 'keywords', 'When a player commits a crime'),
  ('expend', 'Expend', 'keywords', 'When you have spent at least that much mana on spells this turn'),
  ('manifest-dread', 'Manifest dread', 'battlefield', 'Look at the top two, put one in the graveyard, and the other onto the battlefield face down'),
  ('party', 'Party', 'keywords', 'Cleric, Rogue, Warrior, and Wizard counted together'),
  ('trap', 'Trap', 'spells', 'An Instant — Trap with a cheaper alternative cost'),
  ('leyline', 'Leyline', 'keywords', 'May begin the game on the battlefield'),
  ('lander', 'Landers', 'tokens', 'Lander tokens that fetch a basic land'),
  ('bite', 'Bite', 'damage', 'One creature deals damage equal to its power. Not a mutual fight'),
  ('spore', 'Spore counters', 'counters', 'Spore counters, usually spent to make a Saproling'),
  ('pitch', 'Pitch', 'costs', 'Exile a card from your hand instead of paying the mana cost'),
  ('saprolings', 'Saprolings', 'tribes', 'Saproling tribal'),
  ('thopters', 'Thopters', 'tribes', 'Thopter tribal'),
  ('spiders', 'Spiders', 'tribes', 'Spider tribal'),
  ('bears', 'Bears', 'tribes', 'Bear tribal'),
  ('wurms', 'Wurms', 'tribes', 'Wurm tribal'),
  ('sea-creatures', 'Sea creatures', 'tribes', 'Kraken, Leviathan, Octopus, or Serpent'),
  ('dogs', 'Dogs', 'tribes', 'Dog tribal'),
  ('kithkin', 'Kithkin', 'tribes', 'Kithkin tribal'),
  ('dwarves', 'Dwarves', 'tribes', 'Dwarf tribal'),
  ('bats', 'Bats', 'tribes', 'Bat tribal'),
  ('devils', 'Devils', 'tribes', 'Devil tribal'),
  ('plants', 'Plants', 'tribes', 'Plant tribal'),
  ('elephants', 'Elephants', 'tribes', 'Elephant tribal'),
  ('monks', 'Monks', 'tribes', 'Monk tribal'),
  ('centaurs', 'Centaurs', 'tribes', 'Centaur tribal')
on conflict (id) do update set name = excluded.name, family = excluded.family, hint = excluded.hint;
