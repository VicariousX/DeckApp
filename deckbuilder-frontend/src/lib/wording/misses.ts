import type { Fact } from "./abilities";
import { subtype, who, type Who } from "./noun";

/**
 * Links that the cards' own words rule out. A mark says what a payoff is about, not its conditions:
 * "whenever an opponent casts a spell" and "whenever you cast a Dragon spell" are both about casting.
 * Every rule here looks at all the lines that could be the payoff, and rules the pair out only when
 * it understands each of them and the other card meets none. A line it can't read keeps the pair.
 */

/** What the rules look at on a card. Text is in small letters, with ~ for the card itself. */
export type Seen = {
  lines: string[];
  /** All of it, with the reminder text. */
  full: string;
  types: string[];
  subs: string[];
  /** What it is when it enters: the back of a card can't be copied or returned. */
  front: string[];
  legendary: boolean;
  changeling: boolean;
  cmc: number;
  /** White, blue and so on, or none of them. Unknown where the card data doesn't say. */
  colors?: string[];
  /** Unknown for * and where the card data doesn't say. */
  power?: number;
  gives: readonly (readonly [...Fact, ...unknown[]])[];
};

const shares = (a: string[] | undefined, b: string[]) => Boolean(a?.some((item) => b.includes(item)));
const isPermanent = ({ types }: Seen) => types.some((type) => type !== "instant" && type !== "sorcery");
/** Whether some of the lines are about it, and the card meets what none of them ask for. */
const allFail = (lines: string[], about: RegExp, fails: (line: string) => boolean) => {
  const payoffs = lines.filter((line) => about.test(line));
  return payoffs.length > 0 && payoffs.every(fails);
};
/** Everything a pattern with one group finds in a line. */
const phrases = (line: string, pattern: RegExp) => [...line.matchAll(pattern)].map((found) => found[1] ?? found[2]);

/** Whether a card is none of what a phrase names. What a phrase says that isn't known here counts as met. */
function isNone(phrase: string, card: { types: string[]; subs: string[]; legendary: boolean; changeling: boolean; cmc: number; colors?: string[] }): boolean {
  // "Phyrexian creature or artifact creature" names two kinds.
  const kinds = phrase.match(/^([a-z]+ creature) or ([a-z]+ creature\b.*)$/);
  if (kinds) return isNone(kinds[1], card) && isNone(kinds[2], card);
  const it = who(phrase);
  if (it.colors && card.colors && !it.colors.some((color) => (color === "colorless" ? !card.colors!.length : color === "multicolored" ? card.colors!.length > 1 : card.colors!.includes(color))) && !(it.subs && / or /.test(phrase))) return true;
  // An "artifact creature" is both.
  const both = / or |,|and\/or/.test(phrase) ? undefined : phrase.match(/\b(artifact|enchantment|land) creatures?\b/)?.[1];
  const wrongType = Boolean(it.types) && (!shares(it.types, card.types) || Boolean(both && !card.types.includes(both)));
  const wrongKind = Boolean(it.subs) && !card.changeling && !shares(it.subs, card.subs);
  // "Artifact or Dragon" is met by either, "Dragon creature" only by both.
  const either = / or (?!less|greater|more|fewer)|, |and\/or/.test(phrase) && it.types && it.subs;
  if (either ? wrongType && wrongKind : wrongType || wrongKind && !(it.not && / or /.test(phrase))) return true;
  // "Noncreature or Dragon" too.
  if (it.not && !(it.subs && / or /.test(phrase) && !wrongKind) && card.types.every((type) => it.not!.includes(type))) return true;
  return (Boolean(it.legendary) && !card.legendary) || (Boolean(it.nonlegendary) && card.legendary) || (it.most !== undefined && card.cmc > it.most);
}

// Casting.

const CASTS = /\bcasts?\b|\bspells?\b|prowess|magecraft|storm|extort|cascade|heroic/;
/** Lines about the card itself, or about what its mana is for. */
const OWN_SPELL = /^(~ (costs?|can't be countered)|when you cast ~|as an additional cost|(if|as long as) [^,]*, you may cast ~|you may cast ~)|spend this mana only|^kicker/;
const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const ELSEWHERE: [asks: RegExp, has: RegExp][] = [
  [/^ from exile/, /exile|foretell|plot|suspend|adventure|omen|cascade|discover|warp|airbend|hideaway|rebound/],
  [/^ from (your|a) graveyard/, /graveyard|flashback|escape|disturb|retrace|aftermath|jump-start|mayhem|unearth/],
];

/** Whether a power is known and not what "power 4 or greater" asks for. */
const outOfRange = (power: number | undefined, asked: number, way = "") =>
  power !== undefined && (way.includes("greater") ? power < asked : way.includes("less") ? power > asked : way ? power < asked : power !== asked);

function isOtherSpell(line: string, giver: Seen): boolean {
  const yours = /\byou cast\b|\byou (may )?cast\b|spells you/.test(line);
  if (!yours && /\bopponents?( [a-z]+)? casts?\b|spells? (your )?opponents cast/.test(line)) return true;
  if (/a player casts[^.]*?, (if it's not their turn, )?(that player (discards|flips|sacrifices|loses|exiles|mills)|(~|this creature) deals [^.]* to (them|that player)|counter)/.test(line)) return true;
  const asked = [
    ...line.matchAll(/\b(?:you|player) (?:may )?casts? (?:your (?:first|second|third|next) |an? |another |one or more )([a-z ,/'-]*?)\bspells?\b([^.]*)/g),
    ...line.matchAll(/(?:^|, |and |the next |the first |each )((?:[a-z/-]+,? ){1,7})spells? you cast\b([^,.]*)/g),
  ];
  if (/^(noncreature|nonartifact|each|all)?\b[^.]*\bspells? [^.]*costs? \{\d+\} more/.test(line)) return true;
  const spent = line.match(/at least (\w+) mana was spent/);
  if (spent && !/\bx\b/.test(giver.full) && giver.cmc < NUMBERS.indexOf(spent[1])) return true;
  if (/during (each|an) opponent's turn|you cast a spell while ~ is attacking/.test(line) && !giver.types.includes("instant") && !/\bflash\b|madness/.test(giver.full)) return true;
  if (/spells? (with one or more targets|that targets)/.test(line) && !/\btarget|\benchant /.test(giver.full)) return true;
  // Made for spells on your own creature: one that targets a player or a spell is none.
  if (/targets (only )?(~|an? (single )?(other )?creature|a creature you control)/.test(line) && !isPermanent(giver) && !/\btargets? [^.]*(creature|permanent)|any (other )?target|\benchant creature|(creature|permanent)s? (or|and)[^.]* target/.test(giver.full)) return true;
  // Something else a spell does for it, next to the line that counts them.
  if (/ability of an? [a-z]+ spell you control/.test(line)) return true;
  if (/^as you cascade/.test(line)) return !/cascade/.test(giver.full);
  // Any card can be paid for with Treasure, and only one that makes it helps.
  if (/mana from a treasure was spent/.test(line)) return !/treasure/.test(giver.full);
  // The type that was chosen is a creature type.
  if (/spells? of the chosen type/.test(line) && !giver.types.includes("creature") && !giver.changeling && !giver.subs.length) return true;
  const firsts = phrases(line, /the first (\w+) spell/g);
  if (firsts.length > 1 && firsts.every((kind) => isNone(`${kind} spell`, giver))) return true;
  if (/copy target creature spell/.test(line)) return !giver.types.includes("creature");
  // With a card that lets you cast others, those are the ones that count.
  if (!asked.length || giver.gives.some(([event]) => event === "cast") || /arcane|lesson|adventure|omen|modal|historic|outlaw|party/.test(line)) return false;
  // One that finds or brings back an instant stands for that instant.
  if (/(search|return|reveal|put)[^.]*\b(instant|sorcery|noncreature)\b/.test(giver.full) && /instant|sorcery|noncreature/.test(line)) return false;
  return asked.every(([, kind, rest]) => {
    if (isNone(kind, giver)) return true;
    if (/you don't own/.test(rest)) return true;
    const size = rest.match(/power (\d+)( or greater|, \d+| or less)?/);
    if (size && outOfRange(giver.power, Number(size[1]), size[2])) return true;
    const value = rest.match(/mana value (\d+) or (greater|less)/);
    if (value && !/\bx\b/.test(giver.full) && (value[2] === "greater" ? giver.cmc < Number(value[1]) : giver.cmc > Number(value[1]))) return true;
    return !/you may cast/.test(line) && ELSEWHERE.some(([asks, has]) => asks.test(rest) && !has.test(giver.full));
  });
}
const cannotCast = (giver: Seen, taker: Seen) => allFail(taker.lines.filter((line) => !OWN_SPELL.test(line)), CASTS, (line) => isOtherSpell(line, giver));

const COPIES_ITSELF = /\bcop(y|ies) (~|this spell\b)/;
/** "That player may copy this spell" is about no other spell. */
const copiesOnlyItself = ({ lines }: Seen) => allFail(lines, /\bcop(y|ies)\b/, (line) => COPIES_ITSELF.test(line.replace(/may choose [^.]*/g, "")) && !/whenever|\bspell you/.test(line));

/** It holds a cheap instant, and the other card is none. */
const cannotHold = (giver: Seen, taker: Seen) => {
  const held = taker.lines.flatMap((line) => phrases(line, /exile an? ([^.]*?card with mana value \d+ or less) from your hand/g));
  return held.length > 0 && held.every((card) => isNone(card, giver));
};

/** It only finds instants, say, and the other card is none. */
const findsOthers = (giver: Seen, taker: Seen) =>
  allFail(taker.lines, /\b(instants?|sorcery|sorceries)\b|\bspells?\b/, (line) => {
    const found = phrases(line, /search your library for an? ([^,]*?\b(?:instant|sorcery)\b[^,]*? card)\b/g);
    return found.length > 0 && found.every((card) => isNone(card, giver));
  });

/** Copying spells is for instants and sorceries, and for cards that count copies. */
function cannotCopy(giver: Seen, taker: Seen): boolean {
  if (/(cast or copy|copies) |magecraft/.test(taker.full)) return false;
  return allFail(giver.lines, /\bcop(y|ies)\b/, (line) => {
    if (!/\bspells?\b/.test(line) || /permanent spell|creature spell|\bability\b|token/.test(line)) return false;
    if (!/\byou (may )?cast\b|you control/.test(line) && /whenever an opponent casts/.test(line)) return true;
    return isNone(line.match(/(instant|sorcery|artifact|enchantment)/)?.[1] === "artifact" ? "artifact spell" : "instant or sorcery spell", taker);
  });
}

// Entering again: copies, blinks and things that come back.

const AGAIN = /\bcop(y|ies)\b|\bpopulate\b|\breturns?\b|onto the battlefield|entering|additional time|owner's hand|phase/;
const NOUN = /(?:up to \w+ |(?:two|three|four|five|six|seven|eight|nine|ten) (?:or more )?|any number of |target |another |other |all |each |one or more |an? |the |x )*/.source;
const AGAIN_WHAT = [
  new RegExp(`\\bcop(?:y|ies) of ${NOUN}([^.,"]+)`, "g"),
  new RegExp(`\\bexiles? ${NOUN}([^.,]+?)(?=,|\\.| then | until |$)`, "g"),
  new RegExp(`\\breturns? ${NOUN}([^.]+?) (?:from|to) `, "g"),
  new RegExp(`\\bputs? ${NOUN}([^.]+?)(?: cards?)?(?: from [^.]*?)? onto the battlefield`, "g"),
  new RegExp(`\\bsearch your library for ${NOUN}([^.,]+?)(?:,| and | that )`, "g"),
  /\bchooses? an? ([^.,]+?) cards? in your graveyard/g,
  new RegExp(`\\bif ${NOUN}([^.,]+?) entering`, "g"),
];
/** What it sacrifices. */
const WORTH = new RegExp(`\\bsacrifices? ${NOUN}([^.,:]+?)(?= unless |[.,:]|$)`, "g");
const POINTS_BACK = /^(~|(it|both|that|those|them|they|cards?|this)\b)/;

/** Whether all a card copies, blinks or returns is of another kind than this one. */
function cannotReturn(giver: Seen, taker: Seen): boolean {
  const it = { ...taker, types: taker.front };
  const own = giver.lines.map((line) => line.replace(/^when(ever)? ~ enters[^,]*, /, "")).filter((line) => !/^~ enters tapped/.test(line));
  return allFail(own, AGAIN, (line) => {
    // Turning into a copy is not entering.
    // A spell that copies itself as you cast it.
    if (/^when you cast ~, copy (it|~)/.test(line)) return true;
    if (/becomes? a copy of/.test(line) && !/enters?\b|\breturns?\b|onto the battlefield|copies of/.test(line)) return true;
    const named = AGAIN_WHAT.flatMap((what) => phrases(line, what)).flatMap((noun) => {
      // "The exiled card" is what another line exiled.
      const put = /^exiled cards?$/.test(noun) ? phrases(giver.lines.join("\n"), /\bexile (?:an?|target) ([^.]*?) cards? from/g) : [];
      return put.length ? put : [noun];
    });
    // It copies creature tokens, or only itself.
    if (named.length ? named.every((noun) => /^~/.test(noun)) && !line.includes('"') : /\bpopulate\b/.test(line) && !/\bcop(y|ies)\b|return/.test(line)) return true;
    const trigger = phrases(named.some((noun) => /^cards? exiled with ~/.test(noun)) ? giver.lines.join("\n") : line, /(?:(?:^|— )when(?:ever)? (?:another |an? |one or more |enchanted |equipped )(.+?) (?:enters?|dies|die|attacks?|deals?)|\bfor each (token .+?) that entered)\b/gm);
    // "A land enters, copy that creature" is about the creature.
    const meant = named.some((noun) => /^that creature\b/.test(noun)) && trigger.every((noun) => !/creature/.test(noun) && !who(noun).subs) ? ["creature"] : trigger;
    const nouns = [...named.filter((noun) => !POINTS_BACK.test(noun)), ...(named.some((noun) => POINTS_BACK.test(noun)) ? meant : [])];
    if (!nouns.length) return false;
    return nouns.every((noun) => {
      const { side, token, types, subs, not } = who(noun);
      if (!types && !subs && !not && !token) return false;
      return side === "opponent" || (token && !/nontoken/.test(noun)) || isNone(noun, it);
    });
  });
}
/** "When this enters, if you cast it" is no use to a copy. */
const wantsCast = (giver: Seen, taker: Seen) =>
  !/\bcast\b/.test(giver.full) && !giver.lines.some((line) => /returns? (?!~|it\b)[^.]*owner's hand/.test(line)) && allFail(taker.lines, /^when(ever)? ~ enters/, (line) => /\bif (you cast (it|~)|(~|it|he|she|they) (was|were) cast)/.test(line));

// Something entering.

const ENTERS_WHAT = /(?:when|whenever|if) (?:one or more |another |other |an? |~ (?:or|and) (?:another|an?) )(.+?) (?:enters?|entering|would enter)\b([^,.]*)/g;
/** The numbers of the tokens it makes. */
const tokenPower = (giver: Seen) => Math.max(...giver.lines.flatMap((line) => (/create/.test(line) ? phrases(line, /\b(\d+|x)\/(?:\d+|x)\b/g) : [])).map((power) => (power === "x" ? Infinity : Number(power))));

const SAID: [wanted: RegExp, said: RegExp][] = [
  [/face-down/, /face[- ]down|manifest|cloak|morph|disguise/],
  [/(?<!non)\btokens?\b/, /token|\bcop(y|ies)\b|investigate|fabricate|amass|populate|afterlife|living weapon|for mirrodin|job select|incubate|embalm|eternalize|encore|myriad|squad|offspring|mobilize|\bmap\b|treasure|\bfood\b|\bclue|blood|lander/],
  [/\bshrines?\b/, /shrine|permanent|enchantment/],
  [/\bequipment\b/, /equipment|permanent|artifact|for mirrodin|living weapon|job select/],
  [/\bauras?\b/, /\baura|permanent|enchantment|\brole\b/],
  [/\bvehicles?\b/, /vehicle|permanent|artifact/],
];
/** It waits for one sort of thing, and the other card is none and never speaks of it. */
const saysNothingOf = (noun: string, { full, types, subs }: Seen) =>
  !/ or |,|and\/or/.test(noun) && SAID.some(([wanted, said]) => wanted.test(noun) && !said.test(full) && !wanted.test([...types, ...subs].join(" ")));

/** It is about creature tokens, and the other card makes none. */
const makesNoToken = (giver: Seen, taker: Seen) =>
  !/token|populate|fabricate|amass|afterlife|embalm|eternalize|encore|myriad|squad|offspring|mobilize|living weapon|incubate|for mirrodin|job select|\bcop(y|ies)\b/.test(giver.full) && allFail(taker.lines, /\bcreatures?\b/, (line) => /(?<!non)tokens?\b/.test(line) && !/nontoken|create/.test(line));

/** It waits for creatures that fly, and the other card neither does nor speaks of it. */
const isNotSo = (giver: Seen, taker: Seen) =>
  !/flying|changeling|onto the battlefield|return [^.]* to the battlefield/.test(giver.full) && allFail(taker.lines.filter((line) => !/^when(ever)? ~ enters\b|^~ enters/.test(line)), /(when|whenever|if) [^,]*\benters?\b/, (line) => /creatures? you control with flying enters?/.test(line));

function cannotEnter(giver: Seen, taker: Seen): boolean {
  const comes = giver.gives.filter(([event]) => event === "enters").map(([, it]) => it);
  const text = giver.lines.join("\n");
  if (isNotSo(giver, taker)) return true;
  const waits = taker.lines.filter((line) => /(when|whenever|if) [^,]*\benter/.test(line) && !/^when(ever)? ~ enters\b/.test(line));
  // Face down, a token, a Shrine: the giver has to say so somewhere.
  if (waits.length && waits.every((line) => [...line.matchAll(ENTERS_WHAT)].length > 0 && [...line.matchAll(ENTERS_WHAT)].every(([, noun, rest]) => saysNothingOf(`${noun} ${rest}`, giver)))) return true;
  // It brings in something, and nobody read what: "put it onto the battlefield".
  if (/\b(puts?|returns?) (it|that card|those cards|them|one|one of them)\b[^.]* (on)?to the battlefield|permanent cards?\b[^.]*onto the battlefield|(undying|persist)\b/.test(text)) return false;
  if (!comes.some((it) => !it.self) && /to the battlefield|\bcreates?\b|manifest|cloak|incubate|amass|investigate|populate|fabricate|afterlife|living weapon|for mirrodin|job select|\bcop(y|ies)\b/.test(text)) return false;
  // What comes back or is copied may be anything of the sort.
  const copies = comes.some((it) => it.copy && !it.self);
  if (comes.some((it) => !it.self && !(it.copy && it.token) && (it.copy || it.more || !(it.types?.length || it.subs?.length)))) return false;
  const lines = taker.lines.filter((line) => !/^when(ever)? ~ enters\b|^~ enters/.test(line));
  return allFail(lines, /\benters?\b|\bentering\b/, (line) => {
    const asked = [...line.matchAll(ENTERS_WHAT)];
    return asked.length > 0 && asked.every(([, noun, rest]) => {
      const wanted = who(noun);
      if (/entered (or (was|were) cast )?from a graveyard|from (a|your) graveyard/.test(line) && !/graveyard|undying|persist|eternalize|embalm/.test(giver.full)) return true;
      if (copies && !wanted.nontoken) return false;
      if (/\btapped\b/.test(rest)) return !/\btapped\b/.test(giver.full);
      if (wanted.side === "opponent" || /opponent/.test(rest)) return comes.every(({ side }) => side !== "opponent");
      const size = `${noun}${rest}`.match(/power (\d+) or greater/);
      if (isPermanent(giver) && !wanted.token && !isNone(noun, giver) && !(size && giver.power !== undefined && giver.power < Number(size[1]))) return false;
      return comes.every((it) => {
        if (it.self) return wanted.token || isNone(noun, giver) || Boolean(size && giver.power !== undefined && giver.power < Number(size[1]) && !/\bx\b|\+1\/\+1 counter/.test(giver.full));
        if (wanted.types && it.types?.length && !shares(wanted.types, it.types)) return true;
        if (wanted.subs && !(it.subs && shares(wanted.subs, it.subs)) && (it.token || it.subs)) return true;
        if (wanted.legendary && it.token && !/legendary/.test(giver.full)) return true;
        if (wanted.colors && it.token && it.colors && !shares(wanted.colors, it.colors)) return true;
        if (!it.token) return Boolean(wanted.token);
        return Boolean(wanted.nontoken) || Boolean(size && tokenPower(giver) < Number(size[1]));
      });
    });
  });
}

// The graveyard.

const BACK_ITSELF = /if ~ was cast from (a|your) graveyard|when ~ is put into (a|your) graveyard from the battlefield[^.]*return it|(return|cast|exile|play) ~ from your graveyard|^(flashback|escape|embalm|eternalize|encore|unearth|disturb|jump-start|retrace|aftermath|scavenge|renew)\b|when ~ dies[^.]*return it/;
const DIED = /when ~ (dies|is put into (a|your) graveyard from the battlefield)/;
/** Brings back what just died. */
const DIED_BACK = /when(ever)? [^,]*\b(dies|is put into your graveyard from the battlefield)\b[^.]*,(?:[^.]*\. if you do,)?[^.]*\b(return|put) (it|that card|~|her|him)\b/;
/** Fills it with cards of any kind. */
const ANY_BURIED = /\bmills?\b|rad counters?|discards?\b|surveil|connive|explore|dredge|learn\b|blood token|put [^.]* into your graveyard|\bdies\b|destroy (all|each)|\bevoke|descend/;

const NOT_CREATURES = ["food", "clue", "treasure", "blood", "map", "gold", "powerstone", "equipment", "vehicle", "aura", "swamp", "forest", "island", "mountain", "plains", "desert", "gate", "town", "cave", "locus", "sphere", "shrine", "saga", "spacecraft", "class", "room"];

function cannotBury(giver: Seen, taker: Seen): boolean {
  const buried = giver.lines.filter((line) => /\bmills?\b|rad counters?|discard|surveil|sacrific|graveyard|cycling|connive|explore|dredge|learn|blood|\bdies\b|destroy|evoke|descend/.test(line));
  const theirs = /^[^.]*(each|target|an|that) opponents?\b[^.]*(discards?|mills?)[^.]*\.?$|^exile [^.]*graveyard/;
  const anything = buried.some((line) => ANY_BURIED.test(line) && !theirs.test(line));
  const nouns = buried.flatMap((line) => phrases(line, WORTH));
  const itself = nouns.some((noun) => /^(~|it\b)/.test(noun)) || !isPermanent(giver) || giver.subs.includes("saga") || buried.some((line) => /cycling/.test(line));
  const named = nouns.filter((noun) => !/^(~|it\b)/.test(noun)).map(who).map((it) => (!it.types && it.subs && !shares(it.subs, NOT_CREATURES) ? { ...it, types: ["creature"] } : it));
  if (named.some((it) => !it.types && !it.subs) || (!named.length && !itself && !anything)) return false;
  // "Mill four cards, then take one of them" uses no other card in the graveyard.
  if (/\bmills?\b/.test(taker.full) && !/graveyard|delirium|threshold|descend|delve|undergrowth/.test(taker.lines.map((line) => line.replace(/put [^.]* into your graveyard/g, "")).join("\n")) && !/graveyard/.test(taker.full.replace(/put [^.]* into (your|their) graveyard/g, ""))) return true;
  return allFail(taker.lines, /graveyard|^(flashback|escape|embalm|eternalize|encore|unearth|disturb|jump-start|retrace|aftermath|scavenge|renew|delve|threshold|delirium|dredge|descend)\b|when ~ dies[^.]*return it|when(ever)? [^,]*\b(dies|from the battlefield)\b[^.]*,([^.]*\. if you do,)?[^.]*\b(return|put) (it|that card|~|her|him)\b/, (line) => {
    if (DIED_BACK.test(line) && !/when ~ dies/.test(line)) return !buried.some((one) => /sacrific|destroy|evoke|exploit|damage/.test(one)) || (/(opponent|you don't) controls?/.test(line.split(",")[0]) && !/destroy|damage|(player|opponent)s?\b[^.]* sacrifices?/.test(giver.full));
    if (/whenever an opponent (sacrifices|discards|mills)/.test(line)) return true;
    // It has to die, and nothing here kills: cards from the library don't help.
    if (DIED.test(line) && !/your graveyard/.test(line) && !buried.some((one) => /sacrific|destroy|evoke|exploit/.test(one))) return true;
    if (/(opponent's|that player's|target player's|defending player's) graveyard/.test(line) && !/your graveyard|each player\b/.test(line)) return !/(opponents?|player)\b[^.]* sacrifices?/.test(giver.full);
    if (/mills? [^.]*\b(from )?among (them|the milled)/.test(line) && !/your graveyard/.test(line)) return true;
    if (anything) return false;
    // A creature is given the way back.
    if (/when ~ dies/.test(line) && !taker.types.includes("creature") && !/^when ~/.test(line)) return !named.some((it) => !it.types || it.types.includes("creature"));
    if (BACK_ITSELF.test(line)) return !named.some((it) => shares(it.types, taker.types) || shares(it.subs, taker.subs));
    const wanted = [...phrases(line, new RegExp(`\\b(?:return|exile|cast|put|choose) ${NOUN}([^.]+?) cards? (?:[^.]*?)?(?:from|in) your graveyard`, "g")), ...phrases(line, /(?:for each|number of) ([^.]+?) cards? in your graveyard/g), ...phrases(line, /when(?:ever)? (?:one or more |another |an? )(.+?) (?:is|are) put into (?:a|your) graveyard from the battlefield/g)];
    return wanted.length > 0 && wanted.every((noun) => {
      const it = who(noun);
      if (!it.types && !it.subs) return false;
      // Nobody knows what kind of creature goes there when it sacrifices any.
      const other = named.some((given) => (it.types ? shares(it.types, given.types ?? []) : shares(given.types, ["creature"]) || shares(it.subs, given.subs ?? [])));
      return !other && !(itself && !isNone(noun, giver));
    });
  });
}

// What is given to a creature: a way through, haste, double strike.

const aboutItself = ({ types, lines }: Seen) =>
  (types.includes("creature") || lines.some((line) => /^crew\b/.test(line))) && !lines.some((line) => /you attack|equipped|enchanted|(creatures?|[a-z]+s) you control[^.]*(attack|deal|combat)|tokens? [^.]*(attack|deal)|whenever (another|an?|one or more) [^,]*(attack|deal|block)/.test(line));

const KEYWORD_LINE = /^(?:(?:flying|trample|menace|haste|vigilance|reach|deathtouch|lifelink|first strike|double strike|hexproof|indestructible|defender|flash|prowess|infect|shadow|fear|intimidate|skulk|horsemanship|ward[^,]*|toxic \d+|protection from [^,]*|\w+walk)(?:, |$))+$|^~ can't be blocked/;
const HANDS: Record<string, RegExp> = {
  evasive: /\b(flying|trample|menace|can't be blocked|shadow|fear|intimidate|horsemanship|skulk|\w+walk)\b/,
  haste: /\bhaste\b/,
  "double-strike": /\bdouble strike\b/,
  deathtouch: /\bdeathtouch\b/,
};

const cannotReceive = (events: string[]) => (giver: Seen, taker: Seen): boolean => {
  // Its own flying helps itself and payoffs for any creature, and no other card.
  const about = new RegExp(events.map((event) => HANDS[event].source).join("|"));
  const own = (line: string) => KEYWORD_LINE.test(line) || (aboutItself(taker) && !about.test(line.replace(/\b(creates?|tokens? that are cop)[^.]*?\btokens?\b[^.]*/g, "").replace(/\bit has [^.]*/g, "")) && !/\bcopy of\b/.test(line));
  if (allFail(giver.lines, about, own) && !/extra|additional combat|goad/.test(giver.full) && (events.join() === "haste" || events.join() === "double-strike" || aboutItself(taker))) return true;
  if (!aboutItself(taker)) return false;
  if (allFail(giver.lines, about, (line) => /\bthat creature\b/.test(line) && phrases(line, /^whenever an? (.+?) (?:attacks|enters)\b/g).some((noun) => isNone(noun, taker)))) return true;
  // One that has haste gains nothing from more of it.
  if (events.join() === "haste" && taker.lines.some((line) => KEYWORD_LINE.test(line) && /\bhaste\b/.test(line))) return true;
  const given = giver.gives.filter(([event, it]) => events.includes(event) && !it.self).map(([, it]) => it);
  const steals = /\bgains? control of\b/.test(giver.full);
  return given.length > 0 && given.every((it) => {
    if (it.side === "opponent" || (steals && it.side !== "you")) return true;
    if (!it.host && !it.subs && it.types && !shares(it.types, taker.types) && !(it.types.includes("creature") && taker.subs.includes("vehicle"))) return true;
    return !it.host && Boolean(it.subs) && !shares(it.types, taker.types) && !taker.changeling && !shares(it.subs, taker.subs);
  });
};

// Leaving, tapping, sacrificing, discarding.

/** It only waits for itself to leave, and the other card takes none of its kind off the battlefield. */
function cannotRemove(giver: Seen, taker: Seen): boolean {
  // "Its controller sacrifices it" is about another card.
  if (/(?<!~[^.]*)sacrifices? it\b/.test(giver.lines.join("\n"))) return false;
  const gone = giver.gives.filter(([event]) => ["sacrificed", "dies", "blink", "bounce"].includes(event)).map(([, it]) => it);
  if (!gone.length || gone.some((it: Who) => !it.self && it.side !== "opponent" && !(it.types && !shares(it.types, taker.types)))) return false;
  return allFail(taker.lines, /leaves? the battlefield|put into [^.]*graveyard from the battlefield/, (line) => /^when(ever)? ~ (enters or )?(leaves|is put)/.test(line) || (gone.every((it) => it.self) && phrases(line, /whenever (?:another |an? |one or more )(.+?) (?:leaves?|is put|are put)\b/g).some((noun) => isNone(noun, giver))));
}

/** Nothing on it taps, so there is nothing to untap it for. */
/** It untaps only what your opponents control. */
const untapsTheirs = (giver: Seen) => allFail(giver.lines, /\buntaps?\b/, (line) => /untap (up to \w+ )?(target|each|all) [^.]*(don't control|opponents? controls?)/.test(line));
const neverTaps = (_: Seen, { full }: Seen) => !/\{t\}|\{q\}|\btap|untap|\bcrew\b|convoke|improvise|vigilance|station|attack|exert|saddle/.test(full);

const TAPPED_FOR = /\btap(s|ped)? [^.]*for (mana|\{c\})/;

/** All it untaps is of another kind than this one. */
function cannotUntap(giver: Seen, taker: Seen): boolean {
  const freed = giver.gives.filter(([event]) => event === "untapped").map(([, it]) => it);
  if (TAPPED_FOR.test(taker.full)) return false;
  if (/\btap (up to|target|another|any)/.test(giver.full) && /tapped creature/.test(taker.full)) return false;
  return freed.length > 0 && !/extra turn|additional/.test(giver.full) && !/ (have|has) "/.test(taker.full) && aboutItself({ ...taker, types: ["creature"] }) && freed.every((it) => Boolean(it.self) || (!it.host && !it.that && Boolean(it.types?.length || it.subs?.length) && !(it.types?.length ? shares(it.types, taker.types) : shares(it.subs, taker.subs))));
}

/** "Sacrifice a Zombie" has no use for a Saproling. */
function cannotFeed(giver: Seen, taker: Seen): boolean {
  const comes = giver.gives.filter(([event, it]) => event === "enters" && !it.self).map(([, it]) => it);
  if (comes.some((it) => it.copy || it.more || !it.token || !(it.types?.length || it.subs?.length))) return false;
  if (!comes.length && /token|onto the battlefield|\bcop(y|ies)\b|amass|return/.test(giver.full)) return false;
  return allFail(taker.lines, /sacrific|\b(exploit|devour|casualty|emerge|bargain|offering)\b/, (line) => {
    if (/^devour (food|land)/.test(line)) return !(line.includes("food") ? /\bfoods?\b/ : /\blands?\b/).test(giver.full);
    const nouns = phrases(line.replace(/opponents? sacrifices? [^.]*/g, ""), WORTH).filter((noun) => !/^(~|it\b)/.test(noun));
    if (!nouns.length) return /sacrifice (~|it\b)/.test(line);
    return nouns.every((noun) => {
      const it = who(noun);
      if (it.nontoken && comes.length > 0) return true;
      return Boolean(it.types || it.subs) && !comes.some((given) => !isNone(noun, { types: given.types ?? [], subs: given.subs ?? [], legendary: false, changeling: false, cmc: 0, colors: given.colors })) && (Boolean(it.token) || isNone(noun, giver));
    });
  });
}

/** A card that only dies itself, and nothing here sacrifices its kind. */
const cannotKill = (giver: Seen, taker: Seen) =>
  isPermanent(taker) && allFail(giver.lines, /sacrific|destroy (all|each)|damage to each|\bdies\b|exploit|devour|casualty|fight/, (line) => {
    const nouns = phrases(line, WORTH);
    return nouns.length > 0 && nouns.every((noun) => /^~/.test(noun) || (Boolean(who(noun).token) && !/nontoken/.test(noun)) || isNone(noun, taker));
  });

const SMALL_TOKENS = /treasure|\bfoods?\b|\bclues?\b|investigate|\bblood token|\bmap token/;
const BARE = (text: string) => text.replace(/\([^)]*\)/g, "");

function cannotSacrifice(giver: Seen, taker: Seen): boolean {
  const nouns = giver.lines.flatMap((line) => phrases(line, WORTH));
  const watches = taker.lines.filter((line) => /(when|whenever) [^,]*sacrifices?\b/.test(line)).map((line) => line.split(",")[0]);
  if (watches.length && watches.every((line) => /opponent sacrifices/.test(line))) return !/annihilator|(players?|opponents?|controller|they)\b[^.]* sacrifices?/.test(giver.full);
  // Treasure and Food are tokens.
  if (watches.length && watches.every((line) => /nontoken/.test(line)) && SMALL_TOKENS.test(giver.full) && !/sacrifice/.test(BARE(giver.full).replace(/"[^"]*"/g, "").replace(/sacrifices? [^.,:]*(treasure|food|clue|blood|map|token)s?/g, ""))) return true;
  // A Food is no Clue.
  const waits = taker.lines.filter((line) => /(when|whenever) [^,]*sacrifice/.test(line)).flatMap((line) => phrases(line, new RegExp(`(?:you|player) (?:create or )?sacrifices? ${NOUN}([^,.]+)`, "g")));
  const goods = waits.map((noun) => NOT_CREATURES.find((kind) => new RegExp(`\\b${kind}s?\\b`).test(noun)));
  if (goods.length && goods.every((kind) => kind && !new RegExp(`\\b${kind}s?\\b`).test(giver.full)) && nouns.every((noun) => noun.startsWith("~") || Boolean(who(noun).subs)) && !/\bcop(y|ies)\b|would create/.test(giver.full)) return true;
  // Only a card that sacrifices itself is surely nothing else. What it makes can be sacrificed too.
  if (!nouns.length || !nouns.every((noun) => noun.startsWith("~")) || /\bcreate|token/.test(giver.full)) return false;
  // What it sacrifices itself to pay for something waits for nothing.
  const when = taker.lines.filter((line) => /when(ever)? [^,]*sacrifice/.test(line));
  return allFail(when.length ? when : taker.lines, /sacrifice/, (line) => {
    const asked = phrases(line, new RegExp(`(?:you|player) (?:create or )?sacrifices? ${NOUN}([^,.]+)`, "g"));
    return asked.length > 0 ? asked.every((noun) => Boolean(who(noun).token) || isNone(noun, giver)) : /sacrifice ~|^when(ever)? [^,]*, [^.]*sacrifice/.test(line);
  });
}

/** "When you cycle this" waits for nobody else's discarding. */
const cyclesItself = (_: Seen, taker: Seen) => allFail(taker.lines, /discard|mayhem|madness|cycl/, (line) => /when(ever)? you cycle ~|^(\w+ ?)?cycling/.test(line));

/** Nothing on it discards: shuffling a hand away is something else. */
const neverDiscards = (giver: Seen) => !/discard|connive|\bcycl|cycling|blood|learn|rummage|mayhem|channel|bloodrush|reinforce|forecast|transmute|hellbent|\bloot/.test(giver.full);

/** Mayhem and madness want their own card discarded, and cycling only discards the card that has it. */
const discardsOnlyItself = (giver: Seen, taker: Seen) =>
  !giver.lines.some((line) => /discard|connive|draw/.test(line)) && giver.lines.some((line) => /cycling/.test(line)) && allFail(taker.lines, /discard|mayhem|madness/, (line) => /^(mayhem|madness)\b/.test(line));

// Cards in hand.

/** Putting a card into your hand is not drawing it. */
const neverDraws = (giver: Seen, taker: Seen) =>
  !/\bdraws?\b|investigate|\bclues?\b|connive|cycling|monarch|initiative|venture|dungeon|learn|\bmap\b|additional (beginning|draw)|ability triggers an additional/.test(giver.full) && allFail(taker.lines, /\bdraws?\b/, (line) => /whenever you draw|would draw|(second|third|first) card/.test(line));

/** It fills an empty hand, so cards already drawn are in the way. */
const wantsFewCards = (_: Seen, taker: Seen) =>
  allFail(taker.lines.filter((line) => !/^discard a card/.test(line)), /\bdraws?\b|cards? in (your )?hand/, (line) => /fewer than [^,.]* cards in hand|no cards in hand|more cards in hand than you/.test(line));

/** It compares your library's size with something, and one card more or less is no help. */
const countsLibrary = (_: Seen, { full }: Seen) => /number of cards in your library/.test(full) && !/\bdraws?\b/.test(full);

/** It wants you to have much life, not to pay it. */
const wantsMuchLife = (_: Seen, taker: Seen) => allFail(taker.lines.filter((line) => !/you gain life|lifelink/.test(line)), /\blife\b/, (line) => /\d+ or more life|life more than your starting/.test(line));

/** The life goes to another player: "its controller gains life". */
const givesLifeAway = (giver: Seen) => allFail(giver.lines, /\bgains? [^.]*\blife\b|lifelink|\bfoods?\b|extort/, (line) => /(controller|owner|opponents?) gains? /.test(line) && !/^when/.test(line) && !/you gain|lifelink|\bfoods?\b/.test(line));

/** Only an opponent ever pays life for it. */
const onlyWardLife = (_: Seen, taker: Seen) => !/gain(s|ed)? [^.]*life|life total/.test(taker.full) && allFail(taker.lines, /\bpays? [^.]*\blife\b/, (line) => /^ward/.test(line));

// Counting a kind of card.

const WORDS: Record<string, { itself: RegExp; found: RegExp; kinds: string[] }> = {
  enchantments: { itself: /enchantments?\b|constellation|historic|permanents?\b|eerie|storied/, found: /(search|return|reveal|put|copy|cast|whenever|untap)[^.]*(enchantment|permanent|historic)/, kinds: ["shrine", "aura", "saga", "role", "class", "case", "room", "curse", "cartouche", "rune", "background"] },
  artifacts: { itself: /artifacts?\b|metalcraft|historic|permanents?\b|improvise|modular|storied|tokens?\b|colorless|waterbend/, found: /\bartifacts?\b|historic|\btokens?\b/, kinds: ["equipment", "vehicle", "treasure", "food", "clue", "spacecraft", "gold", "map", "blood", "powerstone", "thopter", "servo", "golem", "myr", "construct", "robot"] },
};

/** It finds or returns an artifact card, and the other card only makes tokens. */
const findsNoToken = (giver: Seen, taker: Seen) =>
  !giver.types.includes("artifact") && /token|treasure|investigate|\bfoods?\b|\bclues?\b/.test(giver.full) && !/artifact (card|spell)/.test(giver.full) &&
  allFail(taker.lines, /\bartifacts?\b/, (line) => /(search[^.]*|return[^.]*|reveal[^.]*|put[^.]*|cast[^.]*|choose[^.]*|among[^.]*)\bartifact\b[^.:]* (cards?|spells?)\b/.test(line) && !/artifacts? (you control|tokens?)|sacrifices? [^.]*artifact|for each|number of|whenever|affinity|another|target artifact (?!card)/.test(line));

const countsOther = (name: keyof typeof WORDS) => (giver: Seen, taker: Seen): boolean => {
  const { itself, found, kinds } = WORDS[name];
  const words = taker.lines.join("\n").replace(/non(artifact|enchantment)/g, "");
  // Affinity for Auras is a mark for affinity, and not for artifacts.
  const other = name === "artifacts" && /affinity for (?!artifacts)/.test(words) && !/artifact/.test(words);
  if (!other && itself.test(words)) return false;
  // "Destroy all nonartifact creatures" spares this one.
  if (new RegExp(`(all|each|other) [^.]*\\bnon-?${name.slice(0, -1)}`).test(taker.full)) return false;
  const named = kinds.filter((kind) => new RegExp(`\\b${kind}s?\\b`).test(words));
  if (named.some((kind) => giver.subs.includes(kind) || new RegExp(`\\b${kind}s?\\b`).test(giver.full))) return false;
  // A card that finds or rewards every one of them still helps with this one.
  return !found.test(giver.lines.join("\n").replace(/destroy [^.]*/g, ""));
};

/** Waits for artifact creatures, and the other card is or makes none. */
function noArtifactCreature(giver: Seen, taker: Seen): boolean {
  if (["artifact", "creature"].every((type) => giver.types.includes(type)) || /artifact creature|becomes? (a|an) [^.]*creature|living weapon|fabricate|\bcop(y|ies)\b/.test(giver.full)) return false;
  if (giver.gives.some(([event, it]) => event === "enters" && !it.self && (!it.types || (it.types.includes("artifact") && it.types.includes("creature"))))) return false;
  const words = taker.full.replace(/non-?artifact/g, "").replace(/creates? [^.]*?\btokens?\b/g, "").replace(/artifacts? [^.,]*(opponents? control|you don't control)/g, "");
  return /\bartifact creatures?\b/.test(words) && !/\bartifacts?\b(?! creatures?\b)|metalcraft|improvise|historic|modular|equipment|vehicle|treasure/.test(words);
}

/** It copies or counts artifacts once, and waits for none to come in. */
const noArtifactEntering = (giver: Seen, { lines }: Seen) => {
  const words = lines.join("\n");
  if (giver.types.includes("artifact") && /artifact spells?|historic (lands|spells)/.test(words)) return false;
  return !/when(ever)? [^,]*(artifact|historic|permanent|token|treasure|clue|food|equipment|vehicle)|improvise|affinity|metalcraft|for each|number of|sacrifice|artifacts you control|or more artifacts|would (be created|create)/.test(words) && !/"/.test(words);
};

const withoutMaking = (text: string) => text.replace(/\bcreates? [^.]*?\btokens?\b[^.]*/g, "");

/** Only wants artifacts cast, and the other card makes tokens. */
function noArtifactSpell(giver: Seen, taker: Seen): boolean {
  if (giver.types.includes("artifact") || /nonartifact|improvise/.test(taker.full) || /\bartifacts?\b/.test(withoutMaking(giver.lines.join("\n")))) return false;
  const words = withoutMaking(taker.lines.join("\n"));
  return /artifact[^.]*\bspells?\b/.test(words) && !/\bartifact/.test(words.replace(/\bartifacts?\b(?= (creature )?(spells?|cards?)|[a-z, /]{0,40}\bspells?\b)/g, ""));
}

/** Waits for tokens of one kind, and the other card makes none of those. */
function noSuchToken(giver: Seen, taker: Seen): boolean {
  const made = giver.gives.filter(([event, it]) => event === "enters" && it.token).map(([, it]) => it);
  if (!made.length || made.some((it) => it.copy || it.more || it.self || !(it.types?.length || it.subs?.length))) return false;
  const text = taker.lines.join("\n");
  if (/would create (one or more|a|any number of) tokens?\b/.test(text)) return false;
  const words = withoutMaking(text.replace(/would create/g, "would make").replace(/create a token that's a copy of/g, "copy")).replace(/plus an additional [^.]*|that many [^.]*/g, "");
  const named = [...phrases(words, /((?:[a-z]+ )?[a-z]+) tokens?\b/g).map((noun) => noun.replace(/^((this|that|those|these|the|a|an|each|other|more|of|are|control|create|make|target|nontoken|untapped|tapped|additional)\b ?)+/, "")).filter(Boolean), ...(/populate/.test(words) ? ["creature"] : [])];
  return named.length > 0 && named.every((noun) => {
    const it = who(noun);
    return Boolean(it.types || it.subs) && made.every((given) => isNone(noun, { types: given.types ?? [], subs: given.subs ?? [], legendary: false, changeling: false, cmc: 0 }));
  });
}
/** Tapping artifact tokens for mana says nothing of other mana rocks. */
const onlyTokens = (giver: Seen, taker: Seen) => {
  const words = withoutMaking(taker.lines.join("\n"));
  return !/token/.test(giver.full) && !/\bartifacts?\b(?! tokens?\b)/.test(words) && /token/.test(taker.full);
};

/** Waits for tokens of this kind of creature, and the other card is a card. */
function onlyKindTokens(kind: string, giver: Seen, taker: Seen): boolean {
  if (new RegExp(`${kind}[^.]*token|token[^.]*copy|mobilize|amass|embalm|eternalize|populate`).test(giver.full)) return false;
  const words = withoutMaking(taker.lines.join("\n"));
  const named = phrases(words, new RegExp(`\\b${kind}s?\\b( tokens?)?`, "g"));
  return named.length > 0 && named.every(Boolean);
}

/** Counts Towns, and nothing says that the lands the other card brings are. */
function noSuchLand(giver: Seen, taker: Seen): boolean {
  // "Each land is a Swamp" is for cards that speak of Swamps, or of land types.
  const made = giver.lines.map((line) => line.match(/^each land is an? (\w+) in addition/)?.[1]).find(Boolean);
  if (made) return !new RegExp(`\\b${made}s?\\b|${made}walk|basic land types?|domain|land types?|nonbasic`).test(taker.full);
  const words = taker.lines.join("\n");
  if (/\blands?\b|landfall|domain/.test(words)) return false;
  const named = [...new Set(phrases(words, /\b(cave|town|desert|gate|locus)s?\b/g))];
  return named.length > 0 && !/search|basic/.test(giver.full) && named.every((kind) => !giver.subs.includes(kind) && !giver.full.includes(kind));
}

/** A legendary sorcery needs a legendary creature or planeswalker, and nothing else legendary will do. */
const castsNoLegend = (giver: Seen, taker: Seen) => taker.legendary && taker.types.includes("sorcery") && !giver.types.some((type) => type === "creature" || type === "planeswalker") && !/legendary/.test(taker.full);

/** Waits for legendary creatures, and the other card is a legendary something else. */
function noLegendaryCreature(giver: Seen, taker: Seen): boolean {
  if (giver.types.includes("creature") || (giver.types.includes("planeswalker") && /planeswalker/.test(taker.full)) || /legend|becomes? (a|an) [^.]*creature/.test(giver.full)) return false;
  const words = taker.full.replace(/~[^.]* is legendary/g, "");
  const named = phrases(words, /legendary ([a-z]+)/g);
  return !/historic|storied|legend rule/.test(words) && (named.length > 0 || /creature is legendary/.test(words)) && named.every((word) => /^creatures?$/.test(word));
}

/** It is cheaper itself, and no other card is. */
const cheapensItself = (giver: Seen) => allFail(giver.lines, /\bcosts? [^.]*less\b/, (line) => /^(~|this spell) costs?\b|, (~|this spell) costs?\b/.test(line.replace(/^\w+ — /, "")));

/** An Aura for a land or a player, and the other card wants one on a creature. */
const enchantsNoCreature = (giver: Seen, taker: Seen) =>
  giver.lines.some((line) => /^enchant (land|player|opponent|artifact|planeswalker)\b/.test(line)) && !/enchantments you control/.test(taker.full) && allFail(taker.lines, /\baura|enchanted|attached/, (line) => /auras? [^.]*attached to (~|it|a creature|an? [^.]*creature)|enchanted creature|attached to equipped creature/.test(line));

// Many creatures, and which ones.

const ANY_CROWD = /(^|[^a-z] ?)(?:(?:other|untapped|attacking|tapped|another|each|more|many|all|token|of|two|three|four|five|six|ten|the|for|a) )*creatures?( tokens?)?( you control)?(?! (with|that|of the|enchanted|card|spell|type))|whenever you attack|convoke|\bcrew\b|saddle|station|battalion|exalted|\btokens? you control|permanents? you control|conspire/;
const CROWDS: [asks: RegExp, meets: (giver: Seen) => boolean][] = [
  [/modified creatures?/, ({ full }) => /counter|equipment|aura|\brole\b|equip/.test(full)],
  [/creatures? (you control )?with a mana ability/, ({ full }) => /add (\{|one|an amount)/.test(full)],
  [/creatures? (you control )?with (a )?\+1\/\+1 counters?/, ({ full }) => /counter|enters with|mentor|train|support|bolster|adapt|outlast/.test(full)],
  [/creatures? (you control )?with flying/, ({ full }) => /flying/.test(full)],
  [/(equipped|enchanted) creatures? you control|creatures? [^.]*enchanted by/, ({ full, subs }) => subs.includes("equipment") || subs.includes("aura") || /equip|\baura|\brole\b|living weapon|for mirrodin|job select/.test(full)],
];
/** It counts only creatures of a kind or with something, and the other card brings none of those. */
function noSuchCrowd(giver: Seen, taker: Seen): boolean {
  const comes = giver.gives.filter(([event, it]) => event === "enters" && !it.self).map(([, it]) => it);
  if (taker.changeling || giver.changeling || /changeling|chosen type|creature type|\bcop(y|ies)\b/.test(`${giver.full} ${taker.full}`) || comes.some((it) => it.copy || it.more)) return false;
  let found = false;
  if (allFail(taker.lines, /\battacks?\b/, (line) => /^whenever (an?|one or more) vehicles? you control attacks?\b/.test(line)) && !/vehicle/.test(giver.full)) return true;
  for (const line of taker.lines) {
    // What it makes, and what it does as it attacks alone, waits for nobody.
    const words = line.replace(/\bcreates? [^.]*/g, "").replace(/target [^.]*?creatures?( you control)?/g, "").replace(/creatures? (an opponent|your opponents|defending player|that player|target player|you don't) controls?/g, "");
    const asked = CROWDS.filter(([asks]) => asks.test(words));
    const kinds = [...phrases(words, /\b([a-z]+?)(?: creatures?)?(?: tokens?)? you control\b/g), ...phrases(words, /creatures? you control that(?:'s| is| are) (?:an? )?([a-z]+)/g)].map(subtype).filter((kind): kind is string => Boolean(kind) && !NOT_CREATURES.includes(kind!));
    if (asked.some(([, meets]) => meets(giver)) || kinds.some((kind) => giver.subs.includes(kind) || giver.full.includes(kind))) return false;
    found ||= asked.length > 0 || kinds.length > 0;
    const others = asked.reduce((rest, [asks]) => rest.replace(new RegExp(asks, "g"), ""), kinds.length ? words.replace(/\b[a-z]+ (creatures? )?(tokens? )?you control\b/g, (named) => (subtype(named.split(" ")[0]) ? "" : named)) : words);
    if (ANY_CROWD.test(others)) return false;
  }
  return found;
}

// Power, mana, milling, damage and what goes to the graveyard.

/** It looks at the power once, as a creature enters, and the other card raises it later. */
const raisedTooLate = (giver: Seen, taker: Seen) =>
  allFail(taker.lines, /\bpower\b/, (line) => /^when(ever)? [^,]*\benters?\b[^,]*,/.test(line) && !/^[^,]* or attacks/.test(line)) && !/(creatures|tokens) [^.]*(enters? with|get \+)|\b(other|each) [^.]* (enters? with|gets? \+)/.test(giver.full);
/** +0/+3 raises no power. */
const onlyTougher = (giver: Seen) => /\+0\/\+/.test(giver.full) && !/\+([1-9x]\d*)\/|counter|power/.test(giver.full);

/** More mana from lands, and the other card untaps no land. */
function untapsNoLand(giver: Seen, taker: Seen): boolean {
  const doubled = taker.lines.filter((line) => TAPPED_FOR.test(line));
  if (!doubled.length || !/untap/.test(giver.full)) return false;
  const lands = doubled.every((line) => /\b(lands?|forest|island|swamp|mountain|plains)\b/.test(line) && !/nonland|permanent/.test(line));
  const other = doubled.every((line) => /nonland|(?<!land )creature/.test(line));
  const freed = [...phrases(giver.full, /untaps? ([^.,]*)/g)].filter((what) => !/^(~|it)\b/.test(what));
  if (!freed.length) return true;
  return freed.every((what) => (lands ? !/\bland|forest|island|swamp|mountain|plains|permanent|\bthem\b|\bthose\b/.test(what) : other && /\blands?\b|forest|island/.test(what) && !/permanent|creature|artifact|nonland/.test(what)));
}

/** It counts what opponents mill, and the other card only fills your own graveyard. Or the other way round. */
const millsSomeoneElse = (giver: Seen, taker: Seen) => {
  const theirs = /(player|opponent|they|controller|owner)s?( may)?( each)? mills?\b|rad counter|ingest|(player|opponent)'?s? [^.]*(library|graveyard)|(player|opponent)[^.]* (discards?|sacrifices?)/;
  return !theirs.test(giver.full) && /\b(mills?|put [^.]* graveyard)\b/.test(giver.full) && allFail(taker.lines, /\bmills?\b|graveyards?/, (line) => /opponent|that player|target player|their graveyard|enchanted player/.test(line) && !/your graveyard|(?<!put into )\ba graveyard|all graveyards/.test(line));
};

/** "Enchanted creature deals damage" waits for a creature that does it by itself. */
const nothingToEnchant = (giver: Seen, taker: Seen) =>
  allFail(taker.lines, /deals? (combat |noncombat )?damage to (an opponent|a player|one or more|that player)/, (line) => /(enchanted|equipped) creature|(has|have|gains?) "|creatures? you control/.test(line)) &&
  !(giver.types.includes("creature") && giver.lines.some((line) => /(~|it|he|she)[^.]* deals? [^.]*damage [^.]*(target|player|opponent)|\bping/.test(line) && !/^when(ever)? ~ (deals|enters)/.test(line)));

const THINGS = ["food", "clue", "treasure", "equipment", "vehicle", "golem", "servo", "construct", "scrap"];
/** It waits for artifacts that go to the graveyard, and the other card sends only something else there. */
function breaksNone(giver: Seen, taker: Seen): boolean {
  const waits = taker.lines.filter((line) => /(whenever|if) [^,]*(graveyard|dies?\b|leaves?\b)/.test(line)).map((line) => line.split(",")[0]);
  if (waits.length && waits.every((line) => /nontoken artifact/.test(line)) && /token|treasure|\bfood\b|investigate|\bclue/.test(giver.full) && !/sacrifices? (an?|another|x|two|any number of|one or more) (other )?(nonland |noncreature )?(artifact|permanent)/.test(giver.full) && !(giver.types.includes("artifact") && /sacrifice ~/.test(giver.full))) return true;
  const kinds = waits.map((line) => THINGS.find((kind) => new RegExp(`\\b${kind}\\b`).test(line) && !/artifact/.test(line)));
  if (kinds.length && kinds.every((kind) => kind && !new RegExp(`\\b${kind}`).test(`${giver.full} ${giver.subs.join(" ")}`))) return true;
  if (waits.length && waits.every((line) => /artifact creature/.test(line))) return !/artifact creature|sacrifices? (an?|another) (other )?(artifact|creature|permanent)/.test(giver.full);
  if (/treasure|\bfoods?\b|\bclues?\b|investigate|\bblood\b|\bmaps?\b|\bgold\b|\bjunk\b|lander/.test(giver.full)) return false;
  const nouns = giver.lines.flatMap((line) => phrases(line, WORTH));
  return nouns.length > 0 && nouns.every((noun) => (/^(~|it\b)/.test(noun) ? !giver.types.includes("artifact") : isNone(noun, { types: ["artifact"], subs: [], legendary: false, changeling: false, cmc: 0 })));
}

/** It doubles what attacking sets off, and the other card waits for something else in combat. */
const noAttackTrigger = (_: Seen, taker: Seen) => allFail(taker.lines, /\b(attacks?|attacking|combat|blocks?|blocked)\b/, (line) => !/when(ever)? [^,]*\battacks?\b/.test(line));

/** It only takes other players' things away. */
const returnsTheirs = (giver: Seen) =>
  !/you (own|control)\b(?! or)|exiles? [^.]*return|flicker|sacrific|evoke|ninjutsu|sneak/.test(giver.full) && allFail(giver.lines, /\breturns?\b|owner's (hand|library)|owners' hands/, (line) => /(you don't control|opponents? controls?|(target|that|each|defending) (player|opponent)( controls|'s)?|target (nonland )?permanent or spell|target spell|attacking|~ blocks a creature, return that)/.test(line) && !/each (creature|nonland|permanent)|all /.test(line));

/** What it redirects goes to itself or to a player. */
const takesItItself = (giver: Seen) =>
  allFail(giver.lines, /dealt (to|this turn)[^.]* instead|deals? that damage to you instead/, (line) => /dealt to (~|its controller|that source's controller)[^.]* instead|to you instead/.test(line)) && !/fight|deals? [^.]*damage [^.]*(creature|target)/.test(giver.full.replace(/would deal[^.]*/g, ""));

/** Haste for what it takes, makes or brings back itself: other cards on the battlefield get none. */
const hurriesItsOwn = (giver: Seen, taker: Seen) =>
  allFail(giver.lines.filter((line) => !KEYWORD_LINE.test(line)), /\bhaste\b/, (line) => {
    if (/(equipped|enchanted) creature|(?<!land |artifact |those )creatures (you control )?(have|gain)|target creature (you control )?gains|another target creature/.test(line) && !/gain control/.test(line)) return false;
    if (/gains? control of/.test(line)) return true;
    if (/\blands?\b[^.]*(becomes?|are|is) [^.]*creature|(artifact|enchantment)s?[^.]* (is|are) [^.]*creature/.test(line)) return true;
    if (!/\b(it|that (token|creature|card)|they|those (tokens|creatures|cards)|the (token|copy|creature))\b[^.]* (gains?|has|have)\b[^.]*haste|tokens? [^.]*haste/.test(line)) return false;
    return !taker.types.includes("creature") || (/\bcreates?\b/.test(line) && !/copy of/.test(line) && !/\breturn|\bputs?\b/.test(line));
  });

/** It waits for an opponent's creature to become tapped, and the other card only taps your own. */
const tapsYours = (giver: Seen, taker: Seen) =>
  !/\btaps? (?!an untapped|any number of (other )?untapped|another untapped|x untapped|two untapped)[^.]*(target|each|all|creature|permanent)/.test(giver.full) && allFail(taker.lines, /\btap(ped|s)?\b/, (line) => /opponents? controls?|^\{[^:]*:|enters tapped/.test(line));

/** It doubles what one creature or combat deals, and the other card's damage is neither. */
const doublesCombatOnly = (giver: Seen, taker: Seen) =>
  !taker.types.includes("creature") && allFail(giver.lines, /\b(double|twice|triple)\b/, (line) => /(?<!non)combat damage|(equipped|enchanted) creature/.test(line));

/** It waits for creatures to leave, and the other card only makes Treasure and such. */
const noCreatureLeaves = (giver: Seen, taker: Seen) =>
  /treasure|\bclues?\b|investigate|\bfoods?\b|\bblood token|\bmap token/.test(giver.full) && !/sacrifices? (?!~|it\b|this|(a|an|two|three|four|five|six|ten|x|any number of|one or more) (treasure|clue|food|blood|map|artifact|land))|exiles? [^.]*(you control|then return)|owner's hand|destroy (all|each)|damage to each|evoke|ninjutsu|warp|blitz|dash/.test(giver.full.replace(/\([^)]*\)/g, "")) &&
  allFail(taker.lines, /\bleaves?\b|\bleft\b/, (line) => /when(ever)? [^,]*(creature|~)[^,]* leaves?\b/.test(line) && !/permanent|artifact/.test(line.split(",")[0]));

/** Only your own hand is thrown away or filled. */
const onlyYourHand = (giver: Seen) => !/player|opponent|controller|owner|they\b/.test(giver.full);

/** It swaps an opponent's life, not yours. */
const swapsTheirs = (_: Seen, taker: Seen) => /exchange target opponent's life total with/.test(taker.full);

/** One payment of a little life is no reason to gain some. */
const paysLittle = (_: Seen, taker: Seen) => {
  const words = taker.full.replace(/ward[^.\n]*/g, "");
  if (/gain(s|ed)? [^.]*life|life total|life you|lose life|lifelink|\bhalf\b|(?:lose|pay) (x|that much) life|life equal|for each/.test(words)) return false;
  const paid = [...phrases(words, /(?:pay|lose) (\d+) life/g), ...phrases(words, /deals? (\d+) damage to you\b/g)].map(Number);
  if (!paid.length || Math.max(...paid) > 4) return false;
  return !isPermanent(taker) || allFail(taker.lines, /(?:pay|lose) \d+ life|damage to you\b/, (line) => /^when ~ (enters|dies)|^as an additional cost to cast ~|\{t\}[^:]*: add |^as ~ enters|becomes tapped|^whenever ~ [^.]*combat damage|^•/.test(line));
};

/** An activated ability somewhere on the card, also one it grants. */
const ACTIVATED = /(^|"|\n|\u2014 |\u2022 )([^.\n":]*(\{[^}]+\}|sacrifice|discard|pay|tap an|remove|put a|exile)[^.\n":]*):/;
/** Mana in a cost that could be less. */
const GENERIC_COST = /(^|"|\n|\u2014 |\u2022 )[^.\n":]*\{(\d+|x)\}[^.\n":]*:/;

/** More mana, cheaper abilities and copied abilities each help only some abilities. */
function noSuchAbility(giver: Seen, taker: Seen): boolean {
  const copied = giver.lines.filter((line) => /copy (that|target|it|them)/.test(line) && /abilit/.test(line));
  const cheaper = giver.lines.filter((line) => /abilit[^.]*costs? [^.]*less/.test(line));
  if (copied.length) {
    if (!copied.some((line) => /activate/.test(line)) || !ACTIVATED.test(taker.full)) return true;
    return copied.every((line) => /loyalty/.test(line) || (/enchantment source/.test(line) && !taker.types.includes("enchantment")) || (/equipped creature/.test(line) && !taker.types.includes("creature")) || (/\bartifacts?\b/.test(line) && !/creature/.test(line) && !taker.types.includes("artifact")));
  }
  if (cheaper.length) {
    if (!GENERIC_COST.test(taker.full)) return true;
    return cheaper.every((line) => {
      if (/graveyard/.test(line)) return true;
      const of = line.match(/abilities of ([^.]*?)(?: you control| in | cost|$)|ability of an? ([^.]*?) you/);
      const noun = (of?.[1] ?? of?.[2] ?? "").replace(/^(enchanted|equipped) /, "");
      return Boolean(noun) && isNone(noun.replace(/ tokens?$/, ""), taker);
    });
  }
  // More mana when it is tapped: only for what untaps itself and makes mana.
  return !/untap ~/.test(taker.lines.join(" ")) || !/\badd\b/.test(taker.full) || (/\blands?\b|swamp|forest|island|mountain|plains/.test(giver.full) && !/nonland|permanent|artifact|creature/.test(giver.full));
}

/** It only uses its own power, or power above what is printed: another big creature is no help. */
const usesOwnPower = (_: Seen, taker: Seen) =>
  allFail(taker.lines, /\bpower\b/, (line) => /greater than (that creature's|its) base power/.test(line) || (taker.types.includes("creature") && !/(target|another|other|each|sacrificed|equipped|enchanted|that|those|attacking|a|of) creatures?\b|greatest|total|creatures you control|\byou control\b/.test(line)));

/** What grows is only the card itself, and the other one counts only its own power. */
const eachItsOwn = (giver: Seen, taker: Seen) =>
  usesOwnPower(giver, taker) && allFail(giver.lines, /counters?\b|gets? \+|\bpower\b/, (line) => /^~ (enters|escapes) with/.test(line) || /counters? on ~|^[^.]*~ gets \+/.test(line) && !/(target|another|other|each|equipped|enchanted|attacking|that) [^.]*creature[^.]*(counter|\+)|counters? on (it|that|target|another|each|up to|a creature)/.test(line));

const NO_CREATURE = /^(?:[a-z-]+ )*?(foods?|clues?|treasures?|bloods?|maps?|gold|powerstones?|lands?|enchantments?|auras?|equipment|plains|islands?|swamps?|mountains?|forests?|deserts?|towns?|caves?|shrines?)$/;

/** It sacrifices only Food, lands and such, so no creature dies. */
const killsNoCreature = (giver: Seen) =>
  !/destroy|damage(?! to (an?|that) (player|opponent))|fights?\b|\bdies\b|exploit|devour|casualty|emerge|gets? -|-1\/-1/.test(giver.full) && allFail(giver.lines, /sacrific/, (line) => {
    const nouns = phrases(line, WORTH);
    return nouns.length > 0 && nouns.every((noun) => (/^(~|it)$/.test(noun) ? !giver.types.includes("creature") : NO_CREATURE.test(noun)));
  });

/** It makes spells of another kind cheaper. */
const cheapensOthers = (giver: Seen, taker: Seen) =>
  !isPermanent(taker) && allFail(giver.lines, /costs? [^.]*less|without paying/, (line) => {
    const nouns = [...phrases(line, /(?:^|, |and )((?:[a-z-]+,? ){1,6})spells? you cast\b[^.]*less/g), ...phrases(line, /^you may cast ((?:[a-z-]+,? ){1,3})spells without paying/g)];
    return nouns.length > 0 && nouns.every((noun) => isNone(`${noun}spell`, taker));
  });

/** It fights or bites only itself, and another big creature is no help. */
const fightsItself = (_: Seen, taker: Seen) =>
  allFail(taker.lines, /\bfights?\b|damage equal to (its|~'s) power/, (line) => /(~|\bit) (fights|deals damage equal)/.test(line) && !/target creature you control|another|each|creatures? you control|equipped|enchanted/.test(line)) && taker.types.includes("creature");

/** It keeps your opponents from losing, and not you. */
const savesOthers = (giver: Seen) => !/you (don't|can't) lose|would lose the game|life total can't change|(don't|can't) lose the game for|reduces? it to 1/.test(giver.full);

/** The other card takes the damage itself, and this one stops only its own. */
const shieldsItself = (giver: Seen, taker: Seen) =>
  allFail(taker.lines, /dealt (to|this turn)[^.]* instead/, (line) => /is dealt to ~ instead/.test(line)) && allFail(giver.lines, /prevent/, (line) => /dealt to ~/.test(line));

/** The wipe doesn't touch your side, or what is given doesn't stop it. */
function keepsNothing(giver: Seen, taker: Seen): boolean {
  const lines = taker.lines.filter((line) => /\b(all|each|every|creatures?)\b/.test(line) && /destroy|deals? [^.]*damage|exile|gets? -|sacrifices|owner/.test(line));
  const phases = /phase out/.test(giver.full);
  const stops = (line: string) => {
    if (/you don't control|opponents? controls?|opponents' |target (player|opponent) controls|each opponent\b/.test(line)) return false;
    if (!/(destroy|exile) (all|each|every|x|that)|damage to each|gets? -|owners?' hand/.test(line)) return false;
    if (!phases && !/destroy (all|each|every)|damage to each/.test(line)) return false;
    if (/damage to each/.test(line) && !/each (other )?(creature|nonblack|creature without)|creatures?/.test(line)) return false;
    const kept = giver.full.match(/(permanents|creatures|artifacts|enchantments|lands) you control( and [^.\n]*)? ((have|gain|get)[^.\n]*indestructible|phase out)/)?.[1];
    return !kept || kept === "permanents" || line.includes(kept.slice(0, -1)) || /permanent/.test(line);
  };
  return lines.length > 0 && !lines.some(stops);
}

/** It is only indestructible itself, or what it protects is of another kind. */
const protectsOther = (giver: Seen, taker: Seen) => {
  const given = giver.lines.flatMap((line) => phrases(line.replace(/^as long as [^,]*, /, ""), /([^.,]*?)\b(?:have|has|gains?|gets? [^.]*|becomes?|is|are)\b[^.]*\bindestructible/g)).map((noun) => noun.trim());
  return !given.some((noun) => {
    if (/^~|^as long as/.test(noun) && !/\band\b/.test(noun)) return false;
    return !noun || /\b(creatures?|permanents?|it|they)$|you control$/.test(noun) ? !(/^(other |all )?(\w+) you control$/.test(noun) && isNone(noun, taker)) : false;
  });
};

/** It gives away only cards of another kind. */
const givesOther = (giver: Seen, taker: Seen) => allFail(giver.lines, /(gains?|exchange) control of/, (line) => {
  const nouns = phrases(line, /(?:gains?|exchange) control of (?:another |any number of |up to one |two |an? )?(?:other )?target ([^.]*?)(?: you control|\.|,|$)/g);
  return nouns.length > 0 && nouns.every((noun) => isNone(noun, taker));
});

/** It waits for hits by one kind of creature, and neither card is of that kind. */
const hitsWithOthers = (giver: Seen, taker: Seen) =>
  allFail(taker.lines, /deals? (combat )?damage/, (line) => {
    const nouns = [...phrases(line, /when(?:ever)? (?:an? |one or more |another )(.+?) you control (?:deals?|deal)\b/g), ...phrases(line, /^((?:[a-z]+, (?:and )?|[a-z]+ and )*[a-z]+) you control have /g)];
    return nouns.length > 0 && nouns.every((noun) => {
      const { subs, types } = who(noun);
      if (!subs && !types?.some((type) => type !== "creature")) return false;
      const kind = subs ? noun : noun.replace(/ creatures?/, "");
      return isNone(kind, taker) && isNone(kind, giver) && !(subs ?? types!.filter((type) => type !== "creature")).some((name) => giver.full.includes(name) || new RegExp(`create[^.]*${name}`).test(taker.full));
    });
  });

/** The counters it asks for are on other players' creatures, and nobody puts +1/+1 counters there. */
const theirCounters = (giver: Seen, taker: Seen) =>
  !/-1\/-1|stun counter|bounty|target (creature|permanent)[^.]*(opponent|don't control)/.test(giver.full) && allFail(taker.lines, /\bcounters?\b/, (line) => /creatures? (an opponent controls|your opponents control) with (an? )?[^.]*counters?/.test(line));

/** It wants counters on creatures, and the other card only collects its own and is none. */
const countsOnItself = (giver: Seen, taker: Seen) =>
  !giver.types.includes("creature") && !giver.subs.includes("vehicle") &&
  allFail(giver.lines, /\bcounters?\b/, (line) => /counters? on (~|it)\b|^~ enters with|remove/.test(line) && !/(target|each|another|that) (creature|permanent)|creatures you control/.test(line)) &&
  allFail(taker.lines, /\bcounters?\b|modified/, (line) => /modified creature|creatures? [^.]*counters?/.test(line) && !/permanent|artifact/.test(line));

/** Equipment that adds no power, for a creature that only strikes twice. */
const addsNoPower = (giver: Seen, taker: Seen) =>
  giver.subs.includes("equipment") && !/\+[1-9x]\d*\/|\+1\/\+1|base power|power|can't be blocked|flying|trample|menace|shadow/.test(giver.full) && !/equip|attached|modified|artifact/.test(taker.full);

/** It waits for Humans, or for creatures with counters, and the other card only sacrifices itself and is none. */
const diesInVain = (giver: Seen, taker: Seen) =>
  !/destroy|damage|\bdies\b|counter/.test(giver.full) && allFail(giver.lines, /sacrific/, (line) => { const nouns = phrases(line, WORTH); return nouns.length > 0 && nouns.every((noun) => /^(~|it)$/.test(noun)); }) &&
  allFail(taker.lines, /\b(dies|die)\b/, (line) => {
    const nouns = phrases(line, /whenever (?:another |an? |one or more )(.+?) (?:dies|die)\b/g);
    return nouns.length > 0 && !/whenever ~ or/.test(line) && nouns.every((noun) => isNone(noun, giver) || /with [^,]*counter/.test(noun));
  });

/** It asks for a Jace, and the other planeswalker is another. */
const otherWalker = (giver: Seen, taker: Seen) =>
  allFail(taker.lines, /planeswalker/, (line) => {
    const names = phrases(line, /\b(?:an?|target|each) ([a-z]+) planeswalkers?\b/g).filter((name) => !/^(target|legendary|other|another|noncreature|nonland|artifact|or)$/.test(name));
    return names.length > 0 && names.every((name) => !giver.subs.includes(name) && !giver.full.includes(name));
  });

/** It raises attackers that fly, and the tokens don't. */
const cannotFly = (giver: Seen, taker: Seen) =>
  !/flying/.test(giver.full) && allFail(taker.lines, /\bcreatures\b|creatures? you control|tokens?/, (line) => /(attacking|blocking)? ?creatures( you control)? with flying (get|gain|have)/.test(line));

/** It triggers once however many attack, and each of these decks has one that does. */
const onceAnAttack = (_: Seen, taker: Seen) =>
  allFail(taker.lines, /\battack/, (line) => /^(\w+ — )?whenever you attack( a player)?,/.test(line) && !/for each|number of|other attacking|attacking creatures|up to that many|creatures? you control (gain|get)|greatest|sacrifice/.test(line));

/** Only its own entering sets it off. */
const entersAlone = (taker: Seen) => allFail(taker.lines.filter((line) => !/enters tapped/.test(line)), /\benters\b/, (line) => /^(\w+ — )?when(ever)? ~ enters\b(?! or )/.test(line));

/** It doubles what one kind of card sets off as it enters, and the other card is of another kind. */
const entersAsOther = (giver: Seen, taker: Seen) =>
  allFail(giver.lines, /entering [^.]*causes? a triggered ability/, (line) => {
    const nouns = phrases(line, /\bif (?:an? )?(.+?) entering\b/g);
    return nouns.length > 0 && nouns.every((noun) => {
      const any = /^permanent\b/.test(noun) || / or .*permanent/.test(noun);
      return !any && !noun.split(/ or (?:an? )?/).some((one) => !isNone(one, { ...taker, types: taker.front }));
    });
  }) && entersAlone(taker);

/** Haste for abilities only: nothing attacks any sooner. */
const hurriesAbilities = (giver: Seen) => allFail(giver.lines, /\bhaste\b/, (line) => /activate abilities of creatures [^.]* as though [^.]*haste/.test(line));

/** It waits for other players' creatures to die, and the other card only sacrifices your own. */
const dieElsewhere = (giver: Seen, taker: Seen) =>
  !/destroy|damage|fights?\b|-\d+\/-|-x\/-|(player|opponent)s?\b[^.]* sacrifices?/.test(giver.full) && allFail(taker.lines, /\bdies\b/, (line) => /when(ever)? [^,]*(an opponent controls|you don't control|your opponents control)[^,]* dies/.test(line) || (/^when ~ dies/.test(line) && !/\bsacrifices? (another|an?|one or more|two|x) (nontoken )?(creature|permanent)/.test(giver.full)));

type Rule = (giver: Seen, taker: Seen) => boolean;

// Targeting your own creatures.

const WHEN_TARGETED = /becomes? the target of|(spell|ability)[^.]* that targets? /;
const AT_CREATURE = /\btarget (?!opponent|player|spell|land|card|instant|sorcery)[^.]*?\b(creature|permanent)s?\b(?!( or [a-z]+)? (card|you don't|an? opponent|(your )?opponents|that player|defending))|any (other )?target/;

/** It waits for a spell aimed at a creature, say, and the other card is none or aims at something else. */
const aimsElsewhere = (giver: Seen, taker: Seen) =>
  allFail(taker.lines, WHEN_TARGETED, (line) => {
    const spell = giver.types.some((type) => type === "instant" || type === "sorcery");
    const aura = /\benchant [^.\n]*(creature|permanent|artifact)|bestow/.test(giver.full) && (giver.subs.includes("aura") || /bestow/.test(giver.full));
    const aims = giver.lines.some((text) => AT_CREATURE.test(text) && !/\bcounter target/.test(text));
    const able = aims && !spell || /\bequip\b/.test(giver.full);
    if (/aura spell/.test(line)) return !aura;
    if (/instant or sorcery spell/.test(line)) return !(spell && aims);
    if (/target of (an|a backup) (activated )?ability|activated ability/.test(line)) return !able;
    const cast = aura || spell && aims || /\bmutate\b/.test(giver.full);
    return /spell or ability/.test(line) ? !cast && !able : !cast;
  });

/** A creature that untaps itself only helps what gives it something to tap for. */
const givesNoTap = (_: Seen, { full }: Seen) => !/(creatures?|sliver|(equipped|enchanted) [a-z]+|[a-z]+s you control) [^"\n]*(has|have|gains?) [^\n]*"[^"]*\{t\}/.test(full);

/** It waits for exactly 1 damage, or for damage from one color. */
const damagesOtherwise = (giver: Seen, taker: Seen) =>
  allFail(taker.lines, /source you control deals|deals exactly/, (line) => {
    if (/deals exactly 1 damage/.test(line)) return !/\b(1|x) damage|\bping|damage equal to/.test(giver.full);
    const color = line.match(/\ban? (?:other )?(white|blue|black|red|green) source you control deals/)?.[1];
    return Boolean(color) && isNone(`${color} source`, giver);
  });

/** It turns opponents' life into something else, and the other card gives them none. */
const wantsTheirLife = (giver: Seen, taker: Seen) =>
  allFail(taker.lines, /\bgains? [^.]*life\b/, (line) => /\b(an opponent|opponents) (would )?gains? life/.test(line)) && !/(opponents?|players?|controller|owner|they)( who [^.,]*?)?( each| may)* gains? [^.]*life|player's life total/.test(giver.full);

/** It only finds an artifact of one size. */
const findsOtherSizes = (giver: Seen, taker: Seen) =>
  allFail(taker.lines, /\bartifacts?\b/, (line) => {
    const size = line.match(/search your library for an artifact card with mana value (\d+)( or (less|greater))?/);
    return Boolean(size) && !giver.full.includes("token") && outOfRange(giver.cmc, Number(size![1]), size![2]);
  });

const RULES: Record<string, Rule[]> = {
  targeted: [aimsElsewhere],
  aimed: [aimsElsewhere],
  "untaps-itself": [givesNoTap],
  "cast-any": [cannotCast],
  "cast-creature": [cannotCast],
  "cast-noncreature": [cannotCast],
  "cast-elsewhere": [cannotCast],
  "cast-again": [cannotCast, returnsTheirs],
  spells: [cannotCast, cannotHold, (_, taker) => copiesOnlyItself(taker), findsOthers],
  "is-copied": [cannotCopy, copiesOnlyItself],
  cheaper: [cheapensItself, cheapensOthers],
  aura: [enchantsNoCreature],
  "go-wide": [noSuchCrowd, onceAnAttack, cannotFly],
  attackers: [noSuchCrowd],
  attack: [(giver, taker) => !/additional combat/.test(giver.full) && !taker.lines.some((line) => /~ [^,]*attacks|you attack/.test(line)) && noSuchCrowd(giver, taker)],
  "enters-ability": [cannotReturn, wantsCast],
  etb: [cannotEnter, makesNoToken],
  "artifact-etb": [cannotEnter, noArtifactEntering, noArtifactSpell],
  graveyard: [cannotBury],
  connect: [cannotReceive(["evasive", "double-strike"]), hitsWithOthers],
  "extra-combat": [hitsWithOthers],
  plus1: [theirCounters],
  "counter-any": [theirCounters, countsOnItself],
  modified: [countsOnItself],
  gear: [addsNoPower],
  "etb-again": [entersAsOther, (giver, taker) => entersAlone(taker) && cannotReturn(giver, taker)],
  haste: [cannotReceive(["haste"]), hurriesItsOwn, hurriesAbilities],
  "double-strike": [cannotReceive(["double-strike"])],
  deathtouch: [cannotReceive(["deathtouch"])],
  leaves: [cannotRemove, returnsTheirs, noCreatureLeaves],
  "becomes-tapped": [tapsYours],
  "damage-more": [doublesCombatOnly],
  "tap-untap": [untapsTheirs, neverTaps, cannotUntap, untapsNoLand],
  power: [raisedTooLate, onlyTougher, eachItsOwn],
  mill: [millsSomeoneElse],
  "creature-damaged": [takesItItself],
  "noncombat-damage": [nothingToEnchant, damagesOtherwise],
  "artifact-dies": [breaksNone],
  "attack-again": [noAttackTrigger],
  fodder: [cannotFeed],
  "own-death": [cannotKill],
  lifegain: [wantsTheirLife, givesLifeAway, onlyWardLife, paysLittle],
  "pay-life": [wantsMuchLife, swapsTheirs],
  "opp-discard": [onlyYourHand],
  "opp-draw": [onlyYourHand],
  sturdy: [protectsOther],
  abilities: [noSuchAbility],
  death: [killsNoCreature, dieElsewhere, diesInVain],
  loyalty: [otherWalker],
  "no-loss": [savesOthers],
  proof: [shieldsItself],
  size: [usesOwnPower, fightsItself],
  "board-kept": [keepsNothing],
  "given-away": [givesOther],
  tokens: [noSuchToken],
  rocks: [onlyTokens],
  "lands-matter": [noSuchLand],
  sacrificed: [cannotSacrifice],
  discard: [neverDiscards, discardsOnlyItself, cyclesItself],
  draw: [neverDraws, wantsFewCards, countsLibrary],
  "hand-full": [wantsFewCards],
  artifacts: [findsOtherSizes, noArtifactCreature, noArtifactSpell, findsNoToken, countsOther("artifacts")],
  enchantments: [countsOther("enchantments")],
  shrines: [countsOther("enchantments")],
  legend: [noLegendaryCreature, castsNoLegend],
};

/** Whether what the second card waits for in this theme is something the first can't be or do. */
export const misses = (theme: string, giver: Seen, taker: Seen): boolean => {
  const kind = subtype(theme);
  return Boolean(RULES[theme]?.some((rule) => rule(giver, taker))) || Boolean(kind && onlyKindTokens(kind, giver, taker));
};
