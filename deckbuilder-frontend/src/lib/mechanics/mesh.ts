/**
 * Cause and effect between mechanics, by way of what happens in a game: Treasure makes an artifact
 * enter, and that helps what waits for artifacts entering. A mechanic that isn't here, such as ward,
 * sets nothing off and is helped by nothing in particular.
 */

/** What can happen: an id, its name as a theme, and the card types that do it by being what they are. */
export const EVENTS: [id: string, name: string, type?: string][] = [
  ["tokens", "Making tokens"],
  ["artifact-etb", "Artifacts entering", "Artifact"],
  ["artifacts", "Artifacts", "Artifact"],
  ["mana", "Extra mana"],
  ["leaves", "Permanents leaving"],
  ["draw", "Drawing cards"],
  ["lifegain", "Gaining life"],
  ["discard", "Discarding"],
  ["cast-elsewhere", "Casting from outside your hand"],
  ["etb", "Creatures entering"],
  ["plus1", "+1/+1 counters"],
  ["landfall", "Lands entering"],
  ["lands-matter", "Lands you control"],
  ["enchantments", "Enchantments", "Enchantment"],
  ["modified", "Modified creatures"],
  ["targeted", "Targeting your creatures"],
  ["aimed", "Abilities that target your creatures"],
  ["go-wide", "Having many creatures"],
  ["fodder", "Tokens to sacrifice"],
  ["attackers", "Attacking with many creatures"],
  ["enters-ability", "Using enters abilities again"],
  ["attack", "Attacking"],
  ["own-death", "Own death"],
  ["graveyard", "Filling the graveyard"],
  ["gy-leave", "Cards leaving your graveyard"],
  ["gear", "Equipment"],
  ["aura", "Auras"],
  ["counter-more", "Multiplying counters"],
  ["counter-any", "Counters of any kind"],
  ["minus1", "-1/-1 counters"],
  ["energy", "Energy"],
  ["poison", "Poison counters"],
  ["lore", "Saga lore counters"],
  ["time", "Time counters"],
  ["loyalty", "Planeswalkers"],
  ["opp-lifeloss", "Opponents losing life"],
  ["death", "Creatures dying"],
  ["death-again", "Doubling death triggers"],
  ["etb-again", "Doubling enters triggers"],
  ["haste", "Haste"],
  ["becomes-tapped", "Tapping"],
  ["tap-untap", "Untapping"],
  ["untaps-itself", "Creatures that untap themselves"],
  ["power", "Raising power"],
  ["size", "Very big creatures"],
  ["board-kept", "Surviving your own board wipes"],
  ["sturdy", "Making creatures indestructible"],
  ["proof", "Taking no damage"],
  ["no-loss", "Not losing the game"],
  ["counters-gone", "Taking counters off"],
  ["abilities", "More from activated abilities"],
  ["given-away", "Giving your own cards away"],
  ["noncombat-damage", "Damage outside combat"],
  ["creature-damaged", "Damaging creatures"],
  ["damage-more", "Increasing damage"],
  ["hand-full", "A full hand"],
  ["cast-any", "Casting spells"],
  ["spells", "Casting instants and sorceries", "Instant|Sorcery"],
  ["cast-noncreature", "Casting noncreature spells", "Instant|Sorcery"],
  ["cast-creature", "Casting creatures", "Creature"],
  ["cast-again", "Casting a spell again"],
  ["is-copied", "Copying spells"],
  ["cheaper", "Cheaper spells"],
  ["free", "Free spells"],
  ["colors", "Mana of more colors"],
  ["opp-draw", "Opponents drawing"],
  ["opp-discard", "Opponents discarding"],
  ["top-known", "Setting up the top card"],
  ["shuffled", "Shuffling"],
  ["connect", "Hitting players"],
  ["double-strike", "Double strike"],
  ["deathtouch", "Deathtouch"],
  ["pump", "Boosting creatures"],
  ["extra-combat", "Extra combats"],
  ["pay-life", "Paying life"],
  ["legend", "Legendary cards", "Legendary"],
  ["commander", "Your commander"],
  ["toughness", "Toughness and defenders", "Wall"],
  ["defender", "Defenders"],
  ["face-down", "Face-down cards"],
  ["dice", "Rolling dice"],
  ["coin", "Flipping coins"],
  ["venture", "Venturing"],
  ["ring", "The Ring"],
  ["daynight", "Day and night"],
  ["mill", "Milling"],
  ["attack-again", "Doubling attack triggers"],
  ["artifact-dies", "Artifacts going to the graveyard"],
  ["library-empty", "Emptying your library"],
  ["sacrificed", "Sacrificing"],
];

/** Only helps another card if it is given to one: a creature with haste of its own gives none away. */
export const HANDED = new Set(["connect", "deathtouch", "double-strike", "enters-ability", "haste", "power", "pump", "sturdy", "tap-untap"]);

/**
 * A mechanic > what it makes happen, for a card that causes it
 * + what helps a card that benefits from it
 * $ what helps a card that causes it: something that sacrifices wants tokens.
 */
const MESH = `
flying > connect
draw > draw hand-full + draw
creature-tokens > etb go-wide fodder tokens + go-wide etb
plus1 > plus1 counter-any power + plus1
sacrifice > sacrificed leaves artifact-dies + sacrificed
combat-trigger >  + attack attack-again $ attack haste extra-combat attack-again
burn > noncombat-damage opp-lifeloss + noncombat-damage $ damage-more
mana-fixing > colors
trample > connect
lifegain > lifegain + lifegain
tap-untap > tap-untap aimed + tap-untap
haste > haste
aura > aura enchantments targeted + aura
gy-recur > gy-leave + graveyard $ graveyard
artifact-tokens > artifact-etb artifacts tokens + artifact-etb
ramp > mana
topdeck >  + top-known $ top-known
pump > pump power targeted
aristocrats > sacrificed death leaves own-death graveyard + death death-again $ fodder
bounce > leaves cast-again
x-spell >  + mana $ mana
equipment > gear artifacts aimed + gear
cost-reduce > cheaper
gy-fill > graveyard + graveyard
discard > discard graveyard + discard
lifelink > lifegain
mill > mill + mill
reanimate > etb gy-leave enters-ability + graveyard $ graveyard
evasion > connect
menace > connect
conditional-ramp > mana
lifeloss > opp-lifeloss + opp-lifeloss
deathtouch > deathtouch
opponent-discard > opp-discard + opp-discard
impulse > cast-elsewhere + cast-elsewhere
team-pump > pump power $ go-wide attackers
token-copy > tokens etb enters-ability
scry > top-known scry + scry
put-into-play > etb
named-counters > counter-any
dorks > mana $ tap-untap
rocks > mana artifacts artifact-etb $ tap-untap
treasure > artifact-etb artifacts tokens mana leaves sacrificed artifact-dies
cycling > draw discard graveyard + discard
pay-life > pay-life $ lifegain
landfall > landfall lands-matter + landfall
pw > loyalty + loyalty
exile > exile + exile
free-spell > free
cantrip > draw
defender > toughness defender + toughness defender
loot > draw discard graveyard
drain > lifegain opp-lifeloss
flashback > cast-elsewhere gy-leave cast-again + graveyard $ graveyard
double-strike > double-strike $ pump gear
copy-spell > is-copied + is-copied $ spells
ritual > mana
surveil > graveyard top-known surveil + surveil
kicker > kicker + kicker
sagas > lore enchantments + lore
food > artifact-etb artifacts tokens lifegain leaves sacrificed food artifact-dies
morph > face-down + face-down
vehicles > becomes-tapped artifacts $ go-wide
minus1 > minus1 counter-any + minus1
clues > artifact-etb artifacts tokens draw leaves sacrificed artifact-dies
ping > noncombat-damage opp-lifeloss creature-damaged $ tap-untap deathtouch damage-more
blink > enters-ability etb leaves aimed
landwalk > connect
rummage > draw discard graveyard
cant-block > connect
fight > creature-damaged targeted $ power deathtouch size
copy-creature > etb enters-ability aimed
dice > dice + dice
land-animation >  + lands-matter
adventure > spells cast-elsewhere adventure + adventure
tokens > tokens + tokens
time-counters > counter-any + time
keyword-counters > counter-any modified
charge > counter-any charge + charge counter-more $ counter-more
energy > energy + energy
bite > targeted $ power deathtouch size
must-block >  $ deathtouch
wheels > draw discard graveyard opp-draw opp-discard
lands-matter > lands-matter + lands-matter
convoke > becomes-tapped $ go-wide
proliferate > counter-more plus1 counter-any $ counter-any plus1 minus1
arcane > spells arcane + arcane
poison > poison + poison counter-more $ counter-more
artifacts-matter > artifacts + artifact-etb artifacts
suspend > cast-elsewhere free + time $ time
coin-flip > coin + coin
affinity > cheaper $ artifacts
shuffle > shuffled + shuffled
extra-lands > landfall lands-matter
move-counters > plus1 $ plus1 counter-any
damage-multiplier > damage-more $ noncombat-damage
enchantment-tokens > enchantments tokens
fear > connect
loyalty > loyalty counter-any + loyalty
lessons > lessons + lessons
phyrexian-mana > pay-life cheaper
amass > etb tokens plus1 fodder
hand-size >  + hand-full draw
station > counter-any becomes-tapped $ go-wide tap-untap
manifest > etb face-down + face-down
attractions > attractions + attractions dice
sneak > leaves $ connect
monarch > draw monarch + monarch
unearth > etb gy-leave enters-ability $ graveyard
madness > cast-elsewhere + discard $ discard
toxic > poison $ connect
etb > etb etb-again + etb etb-again
extra-turn > extra-combat tap-untap
backgrounds > enchantments
infect > poison minus1 $ connect pump double-strike
fetch > sacrificed landfall leaves shuffled graveyard
copy-permanent > enters-ability
foretell > cast-elsewhere foretell + foretell
spellslinger > spells + spells is-copied
cascade > cast-elsewhere free cast-any + cast-elsewhere
shadow > connect
command-zone > commander + commander
start-your-engines >  $ opp-lifeloss
extra-combat > extra-combat attack
oil > counter-any oil + oil counter-more
daynight > daynight + daynight
connive > draw discard graveyard
ring > ring + ring
disguise > face-down
curses > enchantments
blood > artifact-etb artifacts tokens discard leaves sacrificed artifact-dies
roles > enchantments tokens modified
storm > is-copied $ cast-any mana free cheaper
ninjutsu > leaves $ connect
exalted >  $ attack attack-again
bestow > enchantments modified targeted
finality > counter-any
plot > cast-elsewhere free plot + plot
venture > venture + venture
evoke > leaves death cast-any $ enters-ability
ltb > leaves + leaves
channel > discard graveyard
buyback > cast-again $ mana cheaper
rebound > cast-elsewhere cast-again
empower > loyalty
wither > minus1 counter-any
escape > cast-elsewhere gy-leave cast-again $ graveyard
warp > cast-elsewhere leaves etb
intimidate > connect
manifest-dread > etb graveyard face-down
saddle > becomes-tapped + becomes-tapped $ go-wide
powerstone > artifact-etb artifacts tokens mana
incubate > artifact-etb artifacts tokens etb plus1
monstrosity > plus1 counter-any
exert >  $ tap-untap attack
discover > cast-elsewhere free cast-any
earthbend > plus1 counter-any
horsemanship > connect
myriad > etb tokens attackers enters-ability $ attack attack-again
firebending > mana $ attack attack-again
mutate > mutate + mutate
classes > enchantments
delve > gy-leave cheaper $ graveyard
clash >  $ top-known
persist > minus1 etb fodder $ own-death plus1
blight > minus1 counter-any
rooms > enchantments + enchantments
shield > counter-any modified
ascend >  + tokens go-wide $ tokens
converge >  $ colors
encore > etb tokens enters-ability $ graveyard
level-up > counter-any
undying > plus1 etb fodder $ own-death
waterbend > becomes-tapped $ artifacts go-wide
backup > plus1 counter-any targeted
populate > etb go-wide fodder tokens $ tokens
devour > sacrificed death leaves plus1 own-death $ fodder go-wide
soulshift >  $ own-death
aftermath > cast-elsewhere gy-leave cast-again $ graveyard
improvise > becomes-tapped $ artifacts
pitch > free
soulbond >  $ etb
switch-pt >  $ toughness power
evolve > plus1 counter-any $ etb
modular > plus1 counter-any $ own-death
adapt > plus1 counter-any
disturb > cast-elsewhere gy-leave cast-again $ graveyard
collect-evidence > gy-leave + graveyard $ graveyard
replicate > is-copied $ mana
lander > artifact-etb artifacts tokens landfall leaves artifact-dies
bolster > plus1 counter-any
bloodthirst > plus1 counter-any $ noncombat-damage
exploit > sacrificed death leaves own-death graveyard $ fodder enters-ability
bargain > sacrificed leaves $ fodder tokens
annihilator >  $ attack attack-again
craft >  $ graveyard artifacts
miracle >  $ top-known draw
shrines > shrines + shrines enchantments
initiative > venture + venture
offspring > etb go-wide fodder tokens enters-ability
rad > opp-lifeloss graveyard + counter-more
lifelink-matter >  + lifegain
support > plus1 counter-any targeted
dash > haste leaves cast-any
living-weapon > etb tokens gear
renown > plus1 counter-any
mentor > plus1 counter-any $ attack attack-again
casualty > sacrificed death leaves is-copied $ fodder
blitz > death draw haste
retrace > cast-elsewhere gy-leave cast-again discard $ graveyard
strive > targeted
skulk > connect
reconfigure > gear artifacts
sunburst > counter-any $ colors
suspect > connect
trap > cheaper
job-select > etb tokens gear
decayed > fodder
spore >  + counter-more
dies > death + death death-again
specialize > discard graveyard
teamwork > becomes-tapped $ go-wide
boast >  + attack $ attack
umbra-armor > aura enchantments
mobilize > etb tokens attackers go-wide fodder $ attack attack-again
lore > lore + lore
scavenge > plus1 counter-any gy-leave $ graveyard
battle-cry > pump $ attackers attack-again
extort > lifegain opp-lifeloss $ cast-any
squad > etb go-wide fodder tokens enters-ability
embalm > etb tokens enters-ability gy-leave $ graveyard
mayhem > cast-elsewhere gy-leave $ discard
eminence > commander
junk > artifact-etb artifacts tokens cast-elsewhere leaves sacrificed artifact-dies
fabricate > plus1 etb artifact-etb
for-mirrodin > etb tokens gear
experience > experience + experience counter-more
emerge > sacrificed death leaves $ fodder
jump-start > cast-elsewhere gy-leave cast-again discard $ graveyard
dredge > graveyard gy-leave $ draw
melee >  $ attack attack-again
training > plus1 counter-any $ attack attack-again
unleash > plus1 counter-any
hideaway > cast-elsewhere free
awaken > plus1 counter-any
cipher > cast-elsewhere $ connect
enlist > becomes-tapped $ attack go-wide
maps > artifact-etb artifacts tokens leaves sacrificed artifact-dies
graft > plus1 counter-any $ etb
renew > gy-leave $ graveyard
transmute > discard graveyard
conspire > is-copied becomes-tapped $ go-wide
battlefront >  + attackers $ attackers
life-swap >  $ pay-life
cases > enchantments cases
eternalize > etb tokens enters-ability gy-leave $ graveyard
harmonize > cast-elsewhere gy-leave cast-again $ graveyard
bloodrush > discard graveyard targeted
heist > cast-elsewhere
airbend > leaves cast-elsewhere
demonstrate > is-copied
afflict > opp-lifeloss $ attack attack-again
afterlife > etb tokens fodder $ own-death
outlast > plus1 counter-any becomes-tapped $ tap-untap
ravenous > plus1 counter-any $ mana
endure > plus1 counter-any etb
champion >  $ go-wide
kinship >  $ top-known
spectacle >  $ opp-lifeloss
tribute > plus1 counter-any
reinforce > plus1 counter-any discard
increment > plus1 counter-any $ cast-any
haunt >  $ own-death
web-slinging > leaves
cloak > etb face-down
beam-me-up > cast-elsewhere gy-leave leaves $ graveyard
forage > gy-leave $ graveyard food
parley > draw opp-draw
surge >  $ cast-any
enchantress > enchantments + enchantments
read-ahead > lore
recruit > draw discard
dethrone > plus1 counter-any $ attack attack-again
opponent-draws > opp-draw + opp-draw
domain >  + lands-matter
time-travel > time $ time
paradox >  + cast-elsewhere
federation >  $ go-wide
amplify > plus1 counter-any
speed >  + opp-lifeloss
legacy > legend + legend
cohort > becomes-tapped $ go-wide tap-untap
enters-ability > etb-again + enters-ability etb-again
assimilate > etb
gold > artifact-etb artifacts tokens mana leaves sacrificed artifact-dies
recover >  $ death
grandeur > discard
noncreature-spell > cast-noncreature + cast-noncreature spells
compleated > pay-life
impending > counter-any
offering > sacrificed death leaves $ fodder
ripple > cast-elsewhere $ top-known
epic > is-copied
connect >  + connect extra-combat double-strike
paradigm > cast-elsewhere is-copied
battalion >  + attackers go-wide
historic >  + artifact-etb legend lore
own-death > death-again + own-death death-again
strange-new-worlds >  + lands-matter
sweep > leaves
labman >  + draw library-empty
gravestorm > is-copied $ leaves death
poisonous > poison
toughness >  + toughness
direct-damage >  + noncombat-damage
underdog >  + pay-life
shard > enchantments tokens
frenzy >  $ connect attack
transfigure > sacrificed leaves death
kinfall >  $ death
void >  + leaves
flicker > enters-ability etb leaves
commander-damage >  + connect pump double-strike gear
heroic >  + targeted
constellation >  + enchantments
landship >  $ landfall
poison-win >  $ poison
any-counters >  + counter-any plus1 counter-more
morbid >  + death
alliance >  + etb etb-again
rally >  + etb
artifact-etb >  + artifact-etb
revolt >  + leaves
disappear >  + leaves
celebration >  + tokens etb
becomes-tapped >  + becomes-tapped
inspired >  + tap-untap becomes-tapped
gy-leave >  + gy-leave
threshold >  + graveyard
delirium >  + graveyard
descend >  + graveyard
undergrowth >  + graveyard
spell-mastery >  + graveyard spells
gy-count >  + graveyard
seek-out >  + draw
discard-matters >  + discard
vivid >  + colors
expend >  + mana
ferocious >  + power
formidable >  + power go-wide
pack-tactics >  + attack power
magecraft >  + spells is-copied
prowess >  + cast-noncreature spells
opus >  + spells
repartee >  + spells targeted
creature-spell >  + cast-creature
cast-spell >  + cast-any spells cast-noncreature cast-creature
flurry >  + cast-any cast-again
attackers >  + attackers attack go-wide extra-combat attack-again
raid >  + attack
corrupted >  + poison
valiant >  + targeted aimed
modified >  + plus1 counter-any gear aura modified
survival >  + attack becomes-tapped
enrage >  + creature-damaged sturdy
infusion >  + lifegain
fateful-hour >  + pay-life
metalcraft >  + artifacts
eerie >  + enchantments
solved >  + cases
storied >  + legend artifacts enchantments
go-wide >  + go-wide
coven >  + go-wide
lieutenant >  + commander
mill-out >  + mill
top-set > top-known
big-power >  + power size
tap-ability >  + tap-untap abilities untaps-itself
mana-doubler > mana abilities $ tap-untap
attack-again > attack-again
empty-library > library-empty
low-life >  + pay-life
hits-everyone > creature-damaged $ board-kept
opp-graveyard >  + mill opp-discard
artifact-dies >  + artifact-dies
copy-ability > abilities
wipe >  $ board-kept
redirect > creature-damaged aimed $ sturdy proof
big-hit > creature-damaged noncombat-damage
cant-lose > no-loss
deadly-cost >  + no-loss
counter-off > counters-gone
bad-counters >  + counters-gone
damage-proof > proof
combat-start >  + extra-combat
indestructible > sturdy
any-type > any-type
huge > size
self-untap > untaps-itself + abilities
ability-cheaper > abilities
recall > leaves cast-again enters-ability
keeps-board > board-kept
gives-away > given-away
drawback >  + given-away
hits-again > creature-damaged noncombat-damage
`;

export type Part = { makes: string[]; benefits: string[]; wants: string[] };

export const PARTS: Map<string, Part> = new Map(
  MESH.trim().split("\n").map((line) => {
    const [, id, makes, benefits, wants] = /^(\S+) >([^+$]*)(?:\+([^$]*))?(?:\$(.*))?$/.exec(line)!;
    const list = (text = "") => text.split(" ").filter(Boolean);
    return [id, { makes: list(makes), benefits: list(benefits), wants: list(wants) }];
  })
);
