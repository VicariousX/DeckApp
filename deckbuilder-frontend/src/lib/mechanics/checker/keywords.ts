/**
 * The marks each printed keyword stands for, taken from the marks cards already had (2026-12-31).
 * "flying :c" gives the mark with the keyword's own id, as a cause. b is benefit and x is both.
 */
const TABLE = `
actualize :c; adamant :c; adapt :c; addendum :c; affinity :c; afflict :c; afterlife :c creature-tokens:c spirits:c; aftermath :c; airbend :c; alliance :b; allies :c;
amass :c creature-tokens:c; amplify :c plus1:c; annihilator :c; ascend :c; assemble :c contraptions:c; assimilate :c; assist :c; augment :c; aura swap :c; awaken :c
elementals:c land-animation:c plus1:c; backup :c plus1:c; banding :c; bargain :c; basic landcycling cycling:c tutor:c; battalion :b combat-trigger:c; battle cry :c;
battlefront :c; beam me up :c; behold :c; bestow :c aura:c; blight :c; blitz :c; bloodrush :c pump:c; bloodthirst :c plus1:c; boast :c; bolster :c plus1:c; bushido :c;
buyback :c; cascade :c; casualty :c; celebration :b; champion :c; changeling :c; channel :c; choose a background backgrounds:c; chroma :b; cipher :c; clash :c; cleave :c;
cloak :c; cohort :c allies:x; collect evidence :c; companion :c; compleated :c phyrexian-mana:c; conjure :c; connive :c; conspire :c; constellation :b; converge :c;
convert transform:c vehicles:c; convoke :c; corrupted :b; council's dilemma voting:c will-of-the-council:c; coven :b; covercast :c; craft :c transform:c; crew vehicles:c;
cumulative upkeep age:c; cycling :c; dash :c; daybound daynight:c transform:c; deathtouch :c; decayed :c; defender :c; delirium :b; delve :c; demonstrate :c; descend :b;
detain :c; dethrone :c; devoid :c; devour :c plus1:c sacrifice:c; disappear :b; discover :c; disguise :c morph:c; disturb :c transform:c; doctor's companion companion:c;
domain :b; double agenda :c; double strike :c; double team :c; draft from a spellbook spellbook:c; dredge :c mill:c; earthbend :c; echo :c; eerie :b; embalm :c; emerge
:c; eminence :c; empower jace empower:c; enchant aura:c; encore :c; endure :c; enlist :c; enrage :b; entwine :c modal:c; epic :c; equip equipment:c; escalate :c modal:c;
escape :c; eternalize :c; evoke :c; evolve :c plus1:c; exalted :c; exert :c; exhaust :c; exploit :c sacrifice:c; explore :c; extort :c; fabricate :c creature-tokens:c
servos:c; face a dilemma :b; fading :c; fateful hour :b; fateseal :c; fear :c; federation :c; ferocious :b; fight :c; firebending :c; first strike :c; flanking :c; flash
:c; flashback :c; flurry :b; flying :c; food :c; for mirrodin! :c equipment:c; forage :c; forecast :c; forestcycling cycling:c tutor:c; forestwalk landwalk:c; foretell
:c; formidable :b; fortify :c; freerunning :c; frenzy :c; fuse :c; gift :c; goad :c; graft :c etb:b plus1:x; grandeur :c discard:c; gravestorm :c; harmonize :c; haste :c;
haunt :c; heal regenerate:c; heist :c; hellbent :b; heroic :b; hexproof :c; hexproof from hexproof:c; hidden agenda :c; hideaway :c free-spell:c; horsemanship :c;
impending :c; imprint :c; improvise :c; incorporate :c; increment :c plus1:c; incubate :c creature-tokens:c plus1:c; indestructible :c; infect :c poison:c; infusion :b
lifegain:b; ingest :c; inspired :b; intensity :c; intimidate :c; investigate clues:c; islandcycling cycling:c tutor:c; islandwalk landwalk:c; job select :c equipment:c;
join forces :c; jump-start :c; kicker :c; kinship :c; landcycling cycling:c tutor:c; landfall :b; landwalk :c; learn :c; level up :c; lieutenant :b; lifelink :c; living
metal transform:c vehicles:c; living weapon :c creature-tokens:c equipment:c; madness :c; magecraft :b spellslinger:b; manifest :c; manifest dread :c manifest:c; max
speed speed:b start-your-engines:c; mayhem :c; megamorph morph:c plus1:c; meld :c; melee :c; menace :c; mentor :c; metalcraft :b; mill :c; miracle :c; mobilize :c;
modular :c plus1:c; monstrosity :c plus1:c; morbid :b; more than meets the eye transform:c vehicles:c; morph :c; mountaincycling cycling:c tutor:c; mountainwalk
landwalk:c; multikicker kicker:c; mutate :x; myriad :c creature-tokens:c token-copy:c; nightbound daynight:c transform:c; ninjutsu :c; offering :c; offspring :c; open an
attraction attractions:c; opus :b; outlast :c plus1:c; overload :c; pack tactics :b combat-trigger:c; paradigm :c; paradox :b; parley :c draw:c group-hug:c; partner :c;
partner with partner:c; persist :c minus1:c; phasing :c; plainscycling cycling:c tutor:c; plainswalk landwalk:c; plot :c; populate :c creature-tokens:c token-copy:c;
power-up :c plus1:c; prepared prepare:c; proliferate :c; protection :c; prototype :c; provoke :c; prowess :b; prowl :c; radiance :c; raid :b; rally :b allies:x etb:b;
rampage :c; ravenous :c; reach :c; read ahead :c; rebound :c; reconfigure :c; recover :c; recruit :c; regenerate :c; reinforce :c plus1:c; renew :c; renown :c; repartee
:b; replicate :c; retrace :c; revolt :b; riot :c; ripple :c; role token aura:c roles:c; rulebreaker :c; saddle :c mounts:c; scavenge :c plus1:c; scry :c; secret council
:c voting:c; seek :c; seek out :b seek:c; shadow :c; shroud :c; skulk :c; sneak :c; solved :b; soulbond :c; soulshift :c spirits:b; specialize :c; spectacle :c; spell
mastery :b; splice :c; split second :c; spree :c modal:c; squad :c; start your engines! :c speed:b; station :c; storied :b historic:b; storm :c; strange new worlds :b;
strive :c; stun :c; sunburst :c; support :c plus1:c; surge :c; surveil :c; survival :b; suspect :c; suspend :c time-counters:c; swampcycling cycling:c tutor:c; swampwalk
landwalk:c; sweep :c; tax :c; teamwork :c; tempting offer :c; threshold :b; tiered :c; time travel :c; toxic :c; training :c; trample :c; transfigure :c;
transmute :c; treasure :c; tribute :c plus1:c; triple :c; typecycling cycling:c tutor:c; umbra armor :c aura:c; undaunted :c; undergrowth :b; undying :c; unearth :c;
unleash :c; valiant :b; vanishing :c time-counters:c; venture into the dungeon venture:c; vigilance :c; vivid :b; void :b; ward :c; warp :c; waterbend :c; web-slinging
:c; will of the council :c voting:c; will of the planeswalkers :c planechase:c; wither :c minus1:c
`;

export type KeywordMark = { mark: string; role: "cause" | "benefit" | "both" };

const ROLE = { c: "cause", b: "benefit", x: "both" } as const;

export const markIdFor = (keyword: string) => keyword.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export const KEYWORDS: ReadonlyMap<string, KeywordMark[]> = new Map(
  TABLE.replace(/\s+/g, " ")
    .split(";")
    .map((entry) => {
      const [, keyword, marks] = /^ ?(.*?) ((?:[a-z0-9-]*:[cbx] ?)+)$/.exec(entry)!;
      return [
        keyword,
        marks.trim().split(" ").map((item) => {
          const [mark, role] = item.split(":");
          return { mark: mark || markIdFor(keyword), role: ROLE[role as keyof typeof ROLE] };
        }),
      ];
    })
);
