/** Of 1,000 nonland cards, how many feed each theme and how many gain from it. The rest are rarer. */
export const USUAL: Record<string, number[]> = Object.fromEntries(
  `
  tokens:171,15 artifact-etb:221,42 artifacts:225,39 leaves:163,5 draw:194,12 lifegain:87,34 discard:45,5 cast-elsewhere:58,5 etb:194,40 plus1:106,36 landfall:45,18
  lands-matter:46,21 enchantments:154,12 modified:7,4 targeted:45,0 go-wide:117,43 fodder:119,35 attackers:4,21 enters-ability:75,110 attack:10,68 own-death:34,20
  graveyard:106,91 gy-leave:83,1 gear:34,20 aura:25,10 counter-more:12,15 counter-any:133,22 minus1:8,13 energy:1,1 poison:8,1 lore:7,4 time:0,3 loyalty:16,3
  opp-lifeloss:90,4 death:64,24 death-again:1,43 etb-again:11,141 haste:31,55 becomes-tapped:15,2 tap-untap:33,71 power:11,16 noncombat-damage:53,6 creature-damaged:9,3
  damage-more:5,53 hand-full:162,2 cast-any:7,17 spells:265,55 cast-noncreature:263,27 cast-creature:469,17 cast-again:33,3 is-copied:17,22 cheaper:51,4 free:27,3
  opp-draw:7,5 opp-discard:13,3 top-known:14,40 connect:63,51 double-strike:7,47 deathtouch:8,12 pump:21,14 extra-combat:12,96 pay-life:29,5 legend:221,16 toughness:6,2
  defender:6,0 ring:3,2 mill:25,0 sacrificed:122,5 treasure:35,5 clues:2,1 food:9,5 charge:17,2 proliferate:12,1 experience:13,1 oil:13,0 put-into-play:16,0 bounce:18,0
  exile:5,1 tutor:63,0 wheels:6,0 ramp:97,0 conditional-ramp:46,0 mana-fixing:69,0 ritual:21,0 rocks:34,2 dorks:30,1 cost-reduce:41,1 evasion:14,0 team-pump:10,0 goad:8,0
  vehicles:5,2 stax:26,0 counterspell:24,0 removal:78,0 wipe:31,0 theft:24,0 hate:6,0 convoke:4,1 transform:24,0 humans:99,2 elves:30,8 goblins:16,6 zombies:21,9
  vampires:15,4 soldiers:21,0 wizards:38,3 dragons:26,9 angels:18,3 demons:10,2 spirits:18,1 merfolk:6,1 pirates:5,1 dinosaurs:15,3 cats:12,1 knights:11,0 warriors:28,0
  clerics:21,1 rogues:18,1 shamans:18,1 druids:22,0 allies:5,0 slivers:1,1 eldrazi:15,0 phyrexian:24,0 monarch:3,2 politics:6,0 group-hug:16,0 token-copy:29,0
  keyword-counters:5,0 blink:13,0 loot:11,0 rummage:5,0 scry:11,0 bottom-library:16,0 extra-lands:9,0 first-strike:16,0 trample:50,1 menace:13,0 vigilance:26,0 fight:6,0
  drain:13,0 lifelink:26,0 shrines:154,0 cases:1,1 cantrip:8,0 copy-creature:7,0 copy-permanent:5,0 fog:5,0 tax:6,0 protection:12,0 hexproof:19,0 ward:14,0 gy-hate:12,0
  stack:9,0 flash:23,0 flying:103,0 reach:13,0 indestructible:36,0 beasts:10,0 elementals:19,1 faeries:7,1 hydras:6,0 horrors:12,0 insects:7,1 ninjas:4,1 rats:4,3
  skeletons:2,1 snakes:6,0 squirrels:5,3 birds:12,1 constructs:11,0 golems:6,0 myr:5,0 advisors:5,0 artificers:10,0 assassins:5,0 gods:11,0 alt-win:6,0 toxic:3,1
  solved:0,1 free-spell:16,0 mv-seven:0,1 devotion:0,6 additional-trigger:8,0 otters:2,1 crime:0,1 spiders:3,1 plants:6,0 uncounterable:10,0 damage-multiplier:5,0
  phyrexian-mana:7,0 base-pt:7,0 named-counters:11,0
`.trim().split(/\s+/).map((entry) => {
    const [id, rates] = entry.split(":");
    return [id, rates.split(",").map((rate) => Number(rate) / 1000)];
  })
);

/** How special it is for two cards to be joined by a theme. Nearly any two cards share the commonest ones. */
export const rarityOf = (theme: string) => {
  const [feeds, gains] = USUAL[theme] ?? [0, 0];
  return -Math.log10(2 * Math.max(feeds, 0.0005) * Math.max(gains, 0.0005));
};
