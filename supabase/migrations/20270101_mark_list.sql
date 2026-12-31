-- Changes to the list of marks, from the accuracy check of 2026-12-30: six new marks, six taken off
-- the list, and descriptions that didn't match what the keyword does. Cards' own marks are changed
-- separately, in batches kept in mark_changes so that each can be undone.
-- Safe to run more than once. It leaves alone anything the owner has reworded since.
begin;

insert into public.mechanics (id, name, family, hint, fed_by)
values
  ('enters-ability', 'Enters ability', 'battlefield', 'Its own ability when it enters. Blinking or copying it uses it again. Watching other permanents enter is ETB', '{blink,copy-creature,token-copy}'),
  ('put-into-play', 'Put onto the battlefield', 'battlefield', 'Puts a card onto the battlefield without casting it, usually from hand or library. Not from a graveyard, and not lands', '{}'),
  ('pump', 'Pump', 'combat', 'Gives a creature +N/+N until end of turn', '{}'),
  ('team-pump', 'Team pump', 'combat', 'Gives your creatures +N/+N until end of turn. A lasting bonus is a Lord', '{}'),
  ('cant-block', 'Can''t block', 'combat', 'Stops creatures from blocking', '{}'),
  ('free-spell', 'Free spells', 'costs', 'Casts a spell without paying its mana cost', '{}')
on conflict (id) do nothing;

update public.mechanics set hint = 'When you cast a spell that wasn''t in your starting deck. Digital only' where id = 'actualize' and hint = 'A bonus for casting a spell from outside the starting deck';
update public.mechanics set hint = 'Put a creature onto the battlefield under your control as a Borg artifact creature' where id = 'assimilate' and hint = 'Absorb a permanent, card, or counters into this one';
update public.mechanics set hint = 'Attacking with several creatures, or a bonus for each other attacker' where id = 'battalion' and hint = 'Attacks with two others';
update public.mechanics set fed_by = '{creature-tokens}' where id = 'battalion' and fed_by = '{}';
update public.mechanics set hint = 'One creature deals damage equal to its power, and takes none back. Not a mutual fight' where id = 'bite' and hint = 'One creature deals damage equal to its power. Not a mutual fight';
update public.mechanics set hint = 'Put -1/-1 counters on a creature you control, often as a cost' where id = 'blight' and hint = 'Blight counters and sacrifice';
update public.mechanics set hint = 'Exile a permanent, then return it, at once or later' where id = 'blink' and hint = 'Exile and return immediately';
update public.mechanics set hint = 'Put +1/+1 counters on your creature with the least toughness' where id = 'bolster' and hint = 'Put counters on the creature with the least power';
update public.mechanics set hint = 'Until your next turn, a permanent can''t attack, block, or use its activated abilities' where id = 'detain' and hint = 'A permanent doesn''t untap and its abilities can''t be activated';
update public.mechanics set hint = 'When a creature dies, this one included' where id = 'dies' and hint = 'When a permanent dies';
update public.mechanics set hint = 'Once, when it attacks, add a copy of it to your hand. Digital only' where id = 'double-team' and hint = 'A tapped creature copies itself at the second main phase';
update public.mechanics set card_type = 'Enchantment' where id = 'eerie' and card_type is null;
update public.mechanics set fed_by = '{fight,ping}' where id = 'enrage' and fed_by = '{}';
update public.mechanics set hint = 'When another permanent enters, usually a creature. Its own enters ability is a separate mark' where id = 'etb' and hint = 'Enters the battlefield';
update public.mechanics set retired = true where id = 'flicker';
update public.mechanics set retired = true where id = 'harness';
update public.mechanics set hint = 'Look at three random cards of an opponent''s library and take one to cast. Digital only' where id = 'heist' and hint = 'Exile cards from a library until you hit a nonland, then you may cast it';
update public.mechanics set fed_by = '{pump}' where id = 'heroic' and fed_by = '{}';
update public.mechanics set retired = true where id = 'heros-reward';
update public.mechanics set hint = 'Adds mana to the cost of a card for good. Digital only' where id = 'incorporate' and hint = 'Add a card or spell to this permanent';
update public.mechanics set hint = 'Only the increment keyword: a +1/+1 counter when you spend more mana on a spell than its power or toughness' where id = 'increment' and hint = 'A value that increases over the course of the game';
update public.mechanics set fed_by = '{tap-untap}' where id = 'inspired' and fed_by = '{}';
update public.mechanics set retired = true where id = 'landship';
update public.mechanics set retired = true where id = 'mill-out';
update public.mechanics set hint = 'When you cast an instant or sorcery, with more if you spent five or more mana' where id = 'opus' and hint = 'A spell that grows as you cast other spells';
update public.mechanics set card_type = 'Instant|Sorcery' where id = 'opus' and card_type is null;
update public.mechanics set hint = 'Only the paradigm keyword: cast a free copy of it in each of your first main phases' where id = 'paradigm' and hint = 'A chosen mode or form that changes what the card does';
update public.mechanics set fed_by = '{impulse,flashback,foretell,plot,cascade}' where id = 'paradox' and fed_by = '{}';
update public.mechanics set retired = true where id = 'poison-win';
update public.mechanics set hint = 'Only the power-up keyword: an ability you can activate once, cheaper the turn the creature enters' where id = 'power-up' and hint = 'A bonus that builds as the creature deals damage or attacks';
update public.mechanics set hint = 'The prowess keyword, or a similar bonus when you cast a noncreature spell' where id = 'prowess' and hint = 'Cast trigger on spells';
update public.mechanics set name = 'Prowess' where id = 'prowess' and name = 'Prowess-like';
update public.mechanics set card_type = 'Instant|Sorcery' where id = 'prowess' and card_type is null;
update public.mechanics set card_type = 'Instant|Sorcery' where id = 'repartee' and card_type is null;
update public.mechanics set hint = 'Put a random card of a kind from your library into your hand, without searching. Digital only' where id = 'seek' and hint = 'Library search that can''t be stopped';
update public.mechanics set name = 'Second card drawn' where id = 'seek-out' and name = 'Seek out';
update public.mechanics set fed_by = '{draw,cantrip,loot}' where id = 'seek-out' and fed_by = '{}';
update public.mechanics set hint = 'Only the sneak keyword: cast it cheaply by returning an unblocked attacker to hand' where id = 'sneak' and hint = 'An alternate way to put it onto the battlefield';
update public.mechanics set hint = 'Pay any number of times to make copies as it enters' where id = 'squad' and hint = 'Pay to make attacking copies';
update public.mechanics set hint = 'Speed goes up on your turns when an opponent loses life, to a maximum of 4' where id = 'start-your-engines' and hint = 'Speed in a multiplayer game';
update public.mechanics set hint = 'Name, ability, power and toughness, and art stickers' where id = 'stickers' and hint = 'Stickers and attractions';
update public.mechanics set hint = 'Only the storied keyword: a lasting bonus once you control three artifacts, legendaries, or Sagas' where id = 'storied' and hint = 'A Saga or legend that cares about chapters or stories';
update public.mechanics set hint = 'Put a +1/+1 counter on each of up to N creatures' where id = 'support' and hint = 'Put +1/+1 counters on any number of creatures';
update public.mechanics set hint = 'Only the teamwork keyword: tap creatures with enough total power as you cast it for a bonus' where id = 'teamwork' and hint = 'A bonus for attacking with more than one creature';
update public.mechanics set fed_by = '{pump}' where id = 'valiant' and fed_by = '{}';
update public.mechanics set hint = 'Tap creatures and artifacts to help pay a cost' where id = 'waterbend' and hint = 'Tap creatures or artifacts to pay a blue cost';

-- What a batch did to each card's marks. Only the database's own role reads it.
create table if not exists public.mark_changes (
  batch text not null,
  oracle_id text not null,
  mechanic_id text not null,
  action text not null check (action in ('add', 'change', 'remove')),
  relation text check (relation in ('cause', 'benefit', 'both')),
  reason text not null,
  -- The mark as it was, for a change or a removal.
  before jsonb,
  applied_at timestamptz,
  primary key (batch, oracle_id, mechanic_id)
);
alter table public.mark_changes enable row level security;
revoke all on public.mark_changes from anon, authenticated;

-- Applies the rows of a batch that haven't been applied. Marks people made are never touched, and a
-- mark that changed since the batch was prepared is left as it is.
create or replace function public.apply_mark_batch(name text)
returns table (action text, done bigint)
language plpgsql
set search_path = ''
as $$
begin
  update public.mark_changes c set before = to_jsonb(m)
    from public.card_mechanic_marks m
   where c.batch = name and c.applied_at is null and c.action <> 'add'
     and m.oracle_id = c.oracle_id and m.mechanic_id = c.mechanic_id and m.source = 'bot';

  update public.card_mechanic_marks m set relation = c.relation, updated_at = now()
    from public.mark_changes c
   where c.batch = name and c.applied_at is null and c.action = 'change' and m.id = (c.before ->> 'id')::uuid;

  delete from public.card_mechanic_marks m using public.mark_changes c
   where c.batch = name and c.applied_at is null and c.action = 'remove' and m.id = (c.before ->> 'id')::uuid;

  with added as (
    insert into public.card_mechanic_marks (oracle_id, mechanic_id, relation, status, source)
    select c.oracle_id, c.mechanic_id, c.relation, 'locked', 'bot'
      from public.mark_changes c
     where c.batch = name and c.applied_at is null and c.action = 'add'
       and not exists (select 1 from public.card_mechanic_marks m
                        where m.oracle_id = c.oracle_id and m.mechanic_id = c.mechanic_id)
    returning oracle_id, mechanic_id, id
  )
  update public.mark_changes c set before = jsonb_build_object('added', a.id)
    from added a
   where c.batch = name and c.action = 'add' and c.oracle_id = a.oracle_id and c.mechanic_id = a.mechanic_id;

  return query
    with now_done as (
      update public.mark_changes c set applied_at = now()
       where c.batch = name and c.applied_at is null and c.before is not null
      returning c.action
    )
    select d.action, count(*) from now_done d group by d.action;
end $$;

-- Puts back what a batch changed. A mark someone has changed since stays as they left it.
create or replace function public.undo_mark_batch(name text)
returns bigint
language plpgsql
set search_path = ''
as $$
declare undone bigint;
begin
  delete from public.card_mechanic_marks m using public.mark_changes c
   where c.batch = name and c.applied_at is not null and c.action = 'add'
     and m.id = (c.before ->> 'added')::uuid and m.relation = c.relation;

  update public.card_mechanic_marks m set relation = c.before ->> 'relation', updated_at = now()
    from public.mark_changes c
   where c.batch = name and c.applied_at is not null and c.action = 'change'
     and m.id = (c.before ->> 'id')::uuid and m.relation = c.relation;

  insert into public.card_mechanic_marks
  select r.* from public.mark_changes c,
         lateral jsonb_populate_record(null::public.card_mechanic_marks, c.before) r
   where c.batch = name and c.applied_at is not null and c.action = 'remove'
     and not exists (select 1 from public.card_mechanic_marks m
                      where m.oracle_id = c.oracle_id and m.mechanic_id = c.mechanic_id);

  update public.mark_changes c set applied_at = null, before = null
   where c.batch = name and c.applied_at is not null;
  get diagnostics undone = row_count;
  return undone;
end $$;
revoke all on function public.apply_mark_batch(text), public.undo_mark_batch(text) from public, anon, authenticated;

commit;
