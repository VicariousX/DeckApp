-- More marks for what cards make and wait for, from going through the whole list on 2026-12-31: tokens
-- by card type, attackers, cards leaving the graveyard, and opponents drawing. Also descriptions that
-- blurred two marks together, and which marks set each other off. Cards' own marks are changed
-- separately, in a batch that can be undone.
-- Safe to run more than once. It leaves alone anything the owner has reworded since.
begin;

insert into public.mechanics (id, name, family, hint, fed_by)
values
  ('gy-leave', 'Leaves the graveyard', 'graveyard', 'When cards leave your graveyard, or if one left this turn. Returning a card is Recursion', '{gy-recur,reanimate,flashback,escape,unearth,disturb,embalm,eternalize,scavenge,delve,retrace,jump-start}'),
  ('opponent-draws', 'Opponents drawing', 'cardflow', 'When an opponent draws a card. Your own draws are Draw', '{wheels,group-hug}'),
  ('attackers', 'Attacking creatures', 'combat', 'When you attack or your creatures attack, or counts attackers. A trigger for only its own attack is Attack / combat triggers', '{creature-tokens,haste,extra-combat,myriad,mobilize}'),
  ('artifact-tokens', 'Artifact tokens', 'tokens', 'Make or care about artifact tokens of any kind: Treasure, Clue, Food, Thopter, and the rest', '{}'),
  ('enchantment-tokens', 'Enchantment tokens', 'tokens', 'Make or care about enchantment tokens, such as Roles, Shards, or enchantment creatures', '{}')
on conflict (id) do nothing;

update public.mechanics set hint = 'Place or care about -1/-1 counters' where id = 'minus1' and hint = 'Wither, infect style';
update public.mechanics set hint = 'When another creature or permanent enters. Artifacts, enchantments, and lands entering have their own marks, and so does its own enters ability' where id = 'etb' and hint = 'When another permanent enters, usually a creature. Its own enters ability is a separate mark';
update public.mechanics set fed_by = '{artifact-tokens,treasure,clues,food,blood,powerstone,gold,maps,junk,incubate,thopters,servos}' where id = 'artifact-etb' and fed_by = '{treasure,clues,food,blood,powerstone,gold,maps,junk,incubate,thopters,servos}';
update public.mechanics set fed_by = '{blink,treasure,clues,fetch}' where id = 'ltb' and fed_by = '{}';
update public.mechanics set name = 'Noncombat damage' where id = 'direct-damage' and name = 'Direct damage';
update public.mechanics set hint = 'Cares about noncombat damage. Dealing it is Burn or Ping' where id = 'direct-damage' and hint = 'Noncombat damage';
update public.mechanics set fed_by = '{burn,ping}' where id = 'direct-damage' and fed_by = '{}';
update public.mechanics set hint = 'Cares about life totals or losing life. Paying life is its own mark' where id = 'lifelink-matter' and hint = 'Pay life or care about totals';
update public.mechanics set hint = 'Cares about historic cards: legendaries, artifacts, and Sagas together' where id = 'historic' and hint = 'Legendary, artifact, saga';
update public.mechanics set card_type = 'Legendary|Artifact|Saga' where id = 'historic' and card_type is null;
update public.mechanics set hint = 'Make or care about creature tokens' where id = 'creature-tokens' and hint = 'Make creature tokens';
update public.mechanics set fed_by = '{creature-tokens,myriad,mobilize}' where id = 'battalion' and fed_by = '{creature-tokens}';
update public.mechanics set name = 'Enchantment ETB' where id = 'constellation' and name = 'Constellation';
update public.mechanics set hint = 'When an enchantment enters, tokens included. This is what constellation does' where id = 'constellation' and hint = 'Enchantment enters';
update public.mechanics set hint = 'Only the provoke keyword' where id = 'provoke' and hint = 'Force a creature to block it';
update public.mechanics set fed_by = '{enchantment-tokens,roles,rooms}' where id = 'eerie' and fed_by = '{}';
update public.mechanics set name = 'Legends matter' where id = 'legacy' and name = 'Legacy';
update public.mechanics set hint = 'Cares about legendary cards or permanents. The word historic has its own mark' where id = 'legacy' and hint = 'A bonus tied to a legendary permanent or a matching card';
update public.mechanics set card_type = 'Legendary' where id = 'legacy' and card_type is null;
update public.mechanics set fed_by = '{blink,treasure,clues,fetch}' where id = 'revolt' and fed_by = '{}';
update public.mechanics set fed_by = '{poison,infect,toxic}' where id = 'corrupted' and fed_by = '{}';
update public.mechanics set fed_by = '{creature-tokens,artifact-tokens,enchantment-tokens}' where id = 'celebration' and fed_by = '{}';
update public.mechanics set fed_by = '{blink,treasure,clues,fetch}' where id = 'disappear' and fed_by = '{}';
update public.mechanics set fed_by = '{lifegain,lifelink,drain,food}' where id = 'infusion' and fed_by = '{}';

commit;
