import { abilitiesOf, type Fact, type Face } from "./abilities";
import { TYPES, learnSubtypes, subtype, type Who } from "./noun";

/**
 * Whether one card does something another can use, by what their rules text says. This is a second
 * opinion on the links that come from marks: the two go wrong in different places, so a link both
 * find is far likelier to be real. A link only the marks find still counts, because this misses many.
 */

export type WordedCard = { id: string; name: string; cmc: number; faces: Face[] };

type Read = { types: string[]; subs: string[]; legendary: boolean; changeling: boolean; cmc: number; gives: Fact[]; wants: Fact[] };

const some = (a: string[] | undefined, b: string[] | undefined) => Boolean(a?.some((item) => b?.includes(item)));

/** What can give a card what it wants, where that is not only the same thing. */
const GIVEN_BY: Record<string, string[]> = {
  enters: ["enters", "blink"],
  dies: ["sacrificed", "dies"],
  leaves: ["sacrificed", "dies", "blink", "bounce"],
  hits: ["evasive", "double-strike", "combat"],
  attacks: ["combat"],
  deals: ["damage", "double-strike", "combat"],
  lifegain: ["lifegain", "lifelink"],
  plus: ["plus", "proliferate"],
  minus: ["minus", "proliferate"],
  counter: ["counter", "proliferate"],
  loyalty: ["proliferate"],
  power: ["power", "plus"],
  "minus-removed": ["minus"],
  combat: ["combat", "turn"],
};
/** Things that happen to you or to a player, so there is no card to compare. */
const TO_PLAYERS = new Set(["lifegain", "opponent-loses", "draw", "opponent-draws", "discard", "opponent-discards", "surveil", "scry", "energy", "proliferate", "cycled", "turn", "combat"]);
/** Things that happen to a card, so "this creature" needs one that can be done to it. */
const TO_CARDS = new Set(["enters", "dies", "leaves", "untapped", "hits", "attacks", "plus", "minus", "counter", "power", "blink", "sacrificed", "deals", "tapped", "hurt", "minus-removed", "haste", "evasive"]);
const HANDED = new Set(["evasive", "double-strike", "haste", "power"]);

function read(card: WordedCard): Read {
  const type = card.faces.map((face) => face.type).join(" // ");
  learnSubtypes(type);
  const gives: Fact[] = [];
  const wants: Fact[] = [];
  for (const ability of abilitiesOf(card.name, card.faces)) {
    // An ability given to other creatures is about them, not about the card that gives it.
    const given = ([event, it]: Fact): Fact =>
      ability.granted && it.self ? [event, { ...it, self: undefined, types: ["creature"], host: true, ...(event === "dies" || event === "leaves" ? { side: "you" as const } : {}) }] : [event, it];
    gives.push(...ability.makes.map(given));
    wants.push(...[...ability.when, ...ability.uses].filter(([event]) => event !== "mana").map(given));
    if (ability.makes.some(([event, it]) => (event === "reanimate" || event === "regrow") && !it.self)) wants.push(["gy", { side: "you" }]);
    for (const [event, it] of ability.when) gives.push([`has:${event}`, it], ["has:trigger", it]);
    if (ability.kind === "activated") {
      const uses = (event: string) => ability.uses.some(([used]) => used === event);
      if (uses("mana")) gives.push(["has:mana", {}]);
      if (uses("untapped") && !ability.makes.some(([event]) => event === "mana")) gives.push(["has:tap", {}]);
    }
  }
  const line = type.toLowerCase();
  const types = TYPES.filter((item) => line.includes(item));
  // A spell can be copied.
  if (types.includes("instant") || types.includes("sorcery")) wants.push(["copied", { spell: true }]);
  return {
    types, gives, wants,
    subs: (line.match(/[a-z]+/g) ?? []).filter((word) => subtype(word) === word),
    legendary: line.includes("legendary"),
    changeling: card.faces.some((face) => /changeling/i.test(face.text)),
    cmc: card.cmc,
  };
}

/** Whether something aimed at `it` can be aimed at this card. */
function reaches(it: Who, card: Read): boolean {
  if (it.self || it.side === "opponent" || (it.token && !it.copy)) return false;
  if (it.types?.length && !some(it.types, card.types)) return false;
  if (some(it.not, card.types)) return false;
  if (it.subs?.length && !card.changeling && !some(it.subs, card.subs)) return false;
  if ((it.nonlegendary && card.legendary) || (it.legendary && !card.legendary)) return false;
  if (it.most !== undefined && card.cmc > it.most) return false;
  if (!(it.types?.length || it.subs?.length || it.host || it.all || it.token)) return false;
  const spell = (types: string[] | undefined) => some(types, ["instant", "sorcery"]);
  return !spell(card.types) || spell(it.types);
}

/** Whether what one card gives is what another watches for. */
function fits(wanted: Who, given: Who, giver: Read): boolean {
  let it = given;
  if (it.self) it = { ...it, types: giver.types, subs: giver.changeling ? wanted.subs : giver.subs };
  else if (it.host && !it.types?.length) it = { ...it, types: ["creature"], subs: [] };
  if (wanted.types?.length && (it.types?.length ? !some(wanted.types, it.types) : !it.more)) return false;
  if (some(wanted.not, it.types)) return false;
  if (wanted.subs?.length && !some(wanted.subs, it.subs)) return false;
  if ((wanted.nontoken && it.token) || (wanted.token && !it.token)) return false;
  if (wanted.side && it.side && wanted.side !== it.side) return false;
  if (wanted.side === "opponent" && it.side !== "opponent") return false;
  if (wanted.legendary && !it.legendary && !it.self) return false;
  return !(wanted.colors && it.colors && !some(wanted.colors, it.colors));
}

function meets([want, wanted]: Fact, [give, given]: Fact, giver: Read, taker: Read): boolean {
  if (wanted.spell) return give === "copied" && !given.ability && !given.self && (!given.types?.length || some(given.types, taker.types));
  if (want === "fodder" || want === "having") {
    if (!(wanted.types?.length || wanted.subs?.length || wanted.token) || wanted.self) return false;
    if (give !== "enters" || given.side === "opponent" || given.more || !(given.token || given.again)) return false;
    return !(given.self && want === "having") && fits({ ...wanted, side: "you" }, { ...given, side: "you" }, giver);
  }
  if (!(GIVEN_BY[want] ?? [want]).includes(give)) return false;
  if (want === "gy") {
    if (wanted.own) return false;
    if (given.maybe) return true;
  }
  // One thing sacrificing itself, or a removal spell on your own creature, is no plan.
  if (give === "sacrificed" && given.self) return false;
  if (want === "draw" && wanted.cost) return false;
  if (TO_PLAYERS.has(give)) return true;
  if (want === "deals") return Boolean(wanted.host || wanted.types?.length || !wanted.self) || (give !== "damage" && reaches(given, taker));
  if (give === "dies" && (wanted.self || wanted.side === "you" || (want === "leaves" && wanted.side !== "opponent"))) return false;
  if (TO_CARDS.has(want) && wanted.self) return !(want === "enters" && give === "enters" && !given.copy && !given.again) && reaches(given, taker);
  if (wanted.host) {
    if ((HANDED.has(give) || give === "lifelink") && !given.self) return Boolean(given.types?.length);
    return give !== "enters" && fits({ types: ["creature"] }, given, giver);
  }
  if (HANDED.has(give) && given.self) return false;
  // You choose what it is aimed at: your own card to bring back, another player's to destroy.
  const aimed = given.side ?? (give === "blink" && want === "enters" ? "you" : give === "dies" && wanted.side === "opponent" ? "opponent" : undefined);
  return fits(wanted, { ...given, side: aimed }, giver);
}

/** Being an Elf is a help to a card that counts Elves. */
const isKind = ([want, wanted]: Fact, giver: Read) => want === "having" && !wanted.token && Boolean(wanted.subs?.length) && (giver.changeling || some(wanted.subs, giver.subs));

/** Answers, for two cards of these by id, whether the first helps the second. Each is worked out once. */
export function wordingOf(cards: WordedCard[]): (from: string, to: string) => boolean {
  const known = new Map<string, Read>();
  cards.forEach((card) => card.faces.forEach((face) => learnSubtypes(face.type)));
  for (const card of cards) known.set(card.id.toLowerCase(), read(card));
  const said = new Map<string, boolean>();
  return (from, to) => {
    const key = `${from}>${to}`;
    let helps = said.get(key);
    if (helps === undefined) {
      const [giver, taker] = [known.get(from), known.get(to)];
      helps = Boolean(giver && taker?.wants.some((want) => isKind(want, giver) || giver.gives.some((give) => meets(want, give, giver, taker))));
      said.set(key, helps);
    }
    return helps;
  };
}
