import { abilitiesOf, linesOf, type Fact, type Face } from "./abilities";
import { misses, type Seen } from "./misses";
import { inTheme, isKindTheme } from "./themes";
import { TYPES, learnSubtypes, subtype, type Who } from "./noun";

/**
 * Whether one card does something another can use, by what their rules text says. This is a second
 * opinion on the links that come from marks: the two go wrong in different places, so a link both
 * find is far likelier to be real. A link only the marks find still counts, because this misses many.
 */

export type WordedCard = { id: string; name: string; cmc: number; faces: Face[]; /** As printed, such as "3" or "1+*". */ power?: string; /** W, U, B, R and G. */ colors?: string[] };

/** "Artifacts, creatures, and/or lands" in one piece. */
const LISTED = TYPES.flatMap((name) => [name, `${name}s`]).join("|");
const asOnePhrase = (line: string) => line.replace(new RegExp(`\\b(${LISTED}), (?:and/or |and |or )?(?=(?:${LISTED})\\b)`, "g"), "$1 or ");

const COLORS: Record<string, string> = { W: "white", U: "blue", B: "black", R: "red", G: "green" };

/** A fact, and the words on the card that say so. */
type Told = readonly [event: string, who: Who, says: string];

type Read = Omit<Seen, "gives"> & { line: string; gives: Told[]; wants: Told[] };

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
  const gives: Told[] = [];
  const wants: Told[] = [];
  for (const ability of abilitiesOf(card.name, card.faces)) {
    const { says } = ability;
    // An ability given to other creatures is about them, not about the card that gives it.
    const given = ([event, it]: Fact): Told =>
      ability.granted && it.self ? [event, { ...it, self: undefined, types: ["creature"], host: true, ...(event === "dies" || event === "leaves" ? { side: "you" as const } : {}) }, says] : [event, it, says];
    gives.push(...ability.makes.map(given));
    wants.push(...[...ability.when, ...ability.uses].filter(([event]) => event !== "mana").map(given));
    if (ability.makes.some(([event, it]) => (event === "reanimate" || event === "regrow") && !it.self)) wants.push(["gy", { side: "you" }, says]);
    for (const [event, it] of ability.when) gives.push([`has:${event}`, it, says], ["has:trigger", it, says]);
    if (ability.kind === "activated") {
      const uses = (event: string) => ability.uses.some(([used]) => used === event);
      if (uses("mana")) gives.push(["has:mana", {}, says]);
      if (uses("untapped") && !ability.makes.some(([event]) => event === "mana")) gives.push(["has:tap", {}, says]);
    }
  }
  const line = type.toLowerCase();
  const types = TYPES.filter((item) => line.includes(item));
  // A spell can be copied.
  if (types.includes("instant") || types.includes("sorcery")) wants.push(["copied", { spell: true }, type]);
  const front = card.faces[0]?.type.toLowerCase() ?? "";
  return {
    types, gives, wants,
    lines: linesOf(card.name, card.faces).map(asOnePhrase),
    full: card.faces.map((face) => face.text).join("\n").toLowerCase(),
    power: /^\d+$/.test(card.power ?? "") ? Number(card.power) : undefined,
    front: TYPES.filter((item) => front.includes(item)),
    subs: (line.match(/[a-z]+/g) ?? []).filter((word) => subtype(word) === word),
    legendary: line.includes("legendary"),
    changeling: card.faces.some((face) => /changeling/i.test(face.text)),
    cmc: card.cmc,
    colors: card.colors?.flatMap((color) => COLORS[color] ?? []),
    line: type,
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

function meets([want, wanted]: Told, [give, given]: Told, giver: Read, taker: Read): boolean {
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
  // Damage to any creature, or to each of them, reaches your Dragon too.
  if (give === "hurt" && !given.self && !given.side && !given.subs?.length && !given.not?.length) return !given.types?.length || !wanted.types?.length || some(wanted.types, given.types) || Boolean(wanted.subs?.length);
  // You choose what it is aimed at: your own card to bring back, another player's to destroy.
  const aimed = given.side ?? (give === "blink" && want === "enters" ? "you" : give === "dies" && wanted.side === "opponent" ? "opponent" : undefined);
  return fits(wanted, { ...given, side: aimed }, giver);
}

const given = (want: string) => (want === "fodder" || want === "having" ? ["enters"] : GIVEN_BY[want] ?? [want]);
/** Names no kind of thing, so it may be about anything: "sacrifice another permanent". */
const isVague = ({ types, subs, self, token }: Who) => !types?.length && !subs?.length && !self && !token;
/** Themes whose words say too little about what helps what. */
const UNSURE = new Set(["power", "pump", "lands-matter"]);
/** What a card says of itself is often read too narrowly, except that its counters stay on it.
 * A copy can be of anything, and "sacrifice a Goblin" doesn't say that it is a creature. */
const isSure = ([event, it]: Told) => TO_CARDS.has(event) && !it.copy && (it.self ? event === "plus" : Boolean(it.types?.length));
/**
 * Whether the text of both is about the theme, and what one does is not what the other waits for: a
 * creature token is no Equipment that enters. Anything that was not read, or not surely, denies nothing.
 */
function contradicts(theme: string, giver: Read, taker: Read): boolean {
  if (isKindTheme(theme) || UNSURE.has(theme)) return false;
  const gives = giver.gives.filter((told) => inTheme(theme, told));
  const wants = taker.wants.filter((told) => inTheme(theme, told));
  if (!gives.length || !wants.length || !gives.every(isSure)) return false;
  return wants.every((want) => !isVague(want[1]) && gives.some(([event]) => given(want[0]).includes(event)) && !isKind(want, giver) && !gives.some((give) => meets(want, give, giver, taker)));
}

/** Being an Elf is a help to a card that counts Elves. */
const isKind = ([want, wanted]: Told, giver: Read) => want === "having" && !wanted.token && Boolean(wanted.subs?.length) && (giver.changeling || some(wanted.subs, giver.subs));

/** What one card says that helps another, and what that one says it is helped by. */
export type Because = { from: string; to: string; /** Whether that is about the theme that was asked for. */ fits: boolean };

export type Wording = {
  /** Whether the first card helps the second. Ids are in small letters. */
  agrees: (from: string, to: string) => boolean;
  /** Whether their texts are about this theme, and still the first does nothing the second waits for. */
  denies: (from: string, to: string, theme: string) => boolean;
  /** The words that say so, the ones about this theme first. */
  because: (from: string, to: string, theme?: string) => Because | null;
  /** The words by which a card causes a theme's event, or benefits from it, whatever stands beside it. */
  words: (card: string, theme: string, side: "cause" | "benefit") => string | null;
};

/** Reads cards, and answers for two of them by id. Each answer is worked out once. */
export function readerOf(cards: WordedCard[]): Wording {
  const known = new Map<string, Read>();
  cards.forEach((card) => card.faces.forEach((face) => learnSubtypes(face.type)));
  for (const card of cards) known.set(card.id.toLowerCase(), read(card));
  const said = new Map<string, boolean>();
  return {
    agrees: (from, to) => {
      const key = `${from}>${to}`;
      let helps = said.get(key);
      if (helps === undefined) {
        const [giver, taker] = [known.get(from), known.get(to)];
        helps = Boolean(giver && taker?.wants.some((want) => isKind(want, giver) || giver.gives.some((give) => meets(want, give, giver, taker))));
        said.set(key, helps);
      }
      return helps;
    },
    denies: (from, to, theme) => {
      const key = `${from}>${to} ${theme}`;
      let no = said.get(key);
      if (no === undefined) {
        const [giver, taker] = [known.get(from), known.get(to)];
        no = Boolean(giver && taker && (contradicts(theme, giver, taker) || misses(theme, giver, taker)));
        said.set(key, no);
      }
      return no;
    },
    because: (from, to, theme) => {
      const [giver, taker] = [known.get(from), known.get(to)];
      if (!giver || !taker) return null;
      let other: Because | null = null;
      for (const want of taker.wants) {
        const fits = theme === undefined || inTheme(theme, want);
        if (other && !fits) continue;
        const words = isKind(want, giver) ? giver.line : giver.gives.find((give) => meets(want, give, giver, taker))?.[2];
        if (words === undefined) continue;
        if (fits) return { from: words, to: want[2], fits };
        other = { from: words, to: want[2], fits };
      }
      return other;
    },
    words: (card, theme, side) => known.get(card)?.[side === "cause" ? "gives" : "wants"].find((told) => inTheme(theme, told))?.[2] ?? null,
  };
}

/** Only whether the first helps the second. */
export const wordingOf = (cards: WordedCard[]) => readerOf(cards).agrees;
