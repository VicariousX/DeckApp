import type { ComboCard } from "../combos";
import { payoffsOf } from "../links";
import { mechanicById } from "../mechanics/catalog";
import { idOf } from "../suggest";
import type { CommunityMark } from "../synergy/engine";
import type { WebOutcome } from "./graph";

/**
 * What a combo passes on, and the cards here that are helped by it, which can pass something on
 * themselves: lands entering help Scute Swarm, which makes creatures, which help Impact Tremors.
 */
type Kind = {
  id: string;
  /** What is passed on, as it says on an arrow. */
  chip: string;
  name: string;
  /** Marks on a combo that say it gives this. */
  given: string[];
  /** Whether one thing a combo is said to give is this. */
  named: (said: string) => boolean;
  /** Who is helped, by the marks for what a card benefits from, or what it causes where that is the use for it. */
  helped: { gains?: string[]; causes?: string[]; label?: string; /** Only with these words, and never with those. */ worded?: RegExp; unless?: RegExp }[];
  /** How a card words that it waits for this. */
  waits?: RegExp;
  /** How a card words that it gives this. Without it only combos do. */
  makes?: RegExp;
  label?: string;
};

const LAND = /\b(lands?|forests?|islands?|swamps?|mountains?|plains)\b/i;
const ARTIFACT = /\b(artifacts?|treasures?|clues?|foods?|blood|maps?|powerstones?|gold|junk|rocks?|heartwood|equipment|thopters?|servos?|myrs?|constructs?)\b/i;
/** Artifacts that are creatures too. */
const BOTH = /\b(thopters?|servos?|myrs?|constructs?)\b/i;
const OTHER = /\b(enchantments?|auras?|roles?|planeswalkers?|landers?|noncreature|nonland|emblems?)\b/i;
const CREATURE = /\b(creatures?|attackers?|goblins?|saplings?|saprolings?|elf|elves|zombies?|squirrels?|soldiers?|spirits?|insects?)\b/i;
/** It enters, or is made. */
const ENTERS = /\benters?\b|\bentering\b|\betbs?\b|\btokens?\b|\bblink|\bflicker|\bcopies of\b|onto the battlefield/i;
/** About something else that happens to it: untapping creatures, mana from lands, a large creature. */
const ELSE = /\buntap(s|ping)?\b|\bproduce\b|\bcounters?\b|infinitely|\bpower|\btoughness|\bdamage\b|\bltb\b|\bleav|sacrific|\bdeaths?\b|\bdies?\b|\bdying\b|\bspells?\b|\bsorcer|\babilit|\brecursion\b|\bmana\b/i;
/** Nothing of use to who has the combo. */
const NOT_YOURS = /\bopponents?\b|can't|\bskip|\bthe game\b/i;

/** Whether something of this sort enters. A word alone is enough at the end: "Infinite Goblins". */
const enters = (said: string, sort: RegExp) => !ELSE.test(said) && sort.test(said) && (ENTERS.test(said) || new RegExp(`(${sort.source})$`, "i").test(said));
/** Tokens of a sort nobody listed are creatures, and so is what enters when it doesn't say. */
const creaturesEnter = (said: string) => enters(said, CREATURE) || enters(said, BOTH) || (ENTERS.test(said) && !ELSE.test(said) && ![LAND, ARTIFACT, OTHER].some((sort) => sort.test(said)));

const PERMANENT_ENTERS = /whenever (a|another|one or more)( other)?( nontoken)? permanents?( you control)? enters?\b/i;
const ENTERS_TAPPED = /\bpermanents?( you control)? enters? tapped/i;
const PERMANENT_SACRIFICED = /whenever (you|a player) sacrifices? (a|another|one or more)( other)?( nontoken)? (permanent|token)s?/i;

/** In the order they can lead to each other, so that nothing goes round in a circle. */
const KINDS: Kind[] = [
  { id: "lands", chip: "Lands entering", name: "Helped by lands entering", given: ["landfall", "extra-lands"], named: (said) => /landfall/i.test(said) || enters(said, LAND), helped: [{ gains: ["landfall"] }, { gains: ["etb"], worded: PERMANENT_ENTERS }], waits: /landfall|\blands? (you control )?enters?\b/i },
  { id: "spells", chip: "Spells cast", name: "Helped by casting spells", given: ["spellslinger", "copy-spell", "cast-spell"], named: (said) => /\bstorm\b|\bcasts?\b|\bcasting\b|magecraft|copies of.*\b(instant|sorcery|spells?)\b/i.test(said) && !/spent to/i.test(said), helped: [{ gains: ["spellslinger", "magecraft", "noncreature-spell", "cast-spell", "prowess"] }], waits: /whenever you (cast|copy)|magecraft/i },
  { id: "discard", chip: "You discard", name: "Helped by discarding", given: ["discard"], named: (said) => /discard|\bloot|\brummag/i.test(said), helped: [{ gains: ["discard", "discard-matters"] }], waits: /whenever you (cycle or )?discard/i },
  { id: "draw", chip: "Cards drawn", name: "Helped by drawing cards", given: ["draw"], named: (said) => /\bdraws?\b|\bdrawing\b|\bloot/i.test(said), helped: [{ gains: ["draw"] }], waits: /whenever you draw/i, makes: /(?<!opponent |player |players |opponents )\bdraws? (a|two|three|x|that many|cards)\b/i, label: "These draw cards" },
  { id: "life", chip: "Life gained", name: "Helped by gaining life", given: ["lifegain", "lifelink"], named: (said) => /\blife\s*gain|gain(ed|s)?\b.*\blife|(infinite|unlimited) life$/i.test(said), helped: [{ gains: ["lifegain"] }], waits: /whenever you gain( or lose)? life/i, makes: /you gain [^.]*\blife\b/i, label: "These gain life" },
  { id: "artifacts", chip: "Artifacts entering", name: "Helped by artifacts entering", given: ["artifact-tokens", "treasure", "clues", "food"], named: (said) => enters(said, ARTIFACT), helped: [{ gains: ["artifact-etb"] }, { gains: ["etb"], worded: PERMANENT_ENTERS, unless: ENTERS_TAPPED }, { gains: ["artifacts-matter", "metalcraft"], label: "Better with more artifacts" }], waits: /\bartifacts?\b[^.]*\benters?\b/i, makes: /(?<!sacrifice a )\b(treasure|clue|food|thopter|servo|artifact)( creature)? tokens?\b/i, label: "These make artifacts" },
  { id: "creatures", chip: "Creatures entering", name: "Helped by creatures entering", given: ["creature-tokens", "token-copy", "blink"], named: creaturesEnter, helped: [{ gains: ["etb", "alliance"], unless: ENTERS_TAPPED }, { gains: ["go-wide", "creature-tokens"], label: "Better with more creatures" }, { causes: ["aristocrats"], label: "Can sacrifice them" }], waits: /\b(creatures?|permanents?)\b[^.]*\benters?\b/i, makes: /create[^.]*\bcreature tokens?\b/i, label: "These make creatures" },
  { id: "deaths", chip: "Creatures dying", name: "Helped by creatures dying", given: ["aristocrats", "sacrifice"], named: (said) => /\bdies?\b|\bdying\b|\bdeaths?\b/i.test(said) || (/sacrific/i.test(said) && ![LAND, ARTIFACT, OTHER].some((sort) => sort.test(said))), helped: [{ gains: ["dies", "aristocrats", "morbid"], unless: PERMANENT_SACRIFICED }], waits: /\bdies?\b/i, makes: /sacrifice (a|another)( \w+)? ?(creature|goblin|permanent)\b/i, label: "These sacrifice creatures" },
  { id: "sacrifices", chip: "Sacrificing", name: "Helped by sacrificing", given: ["aristocrats", "sacrifice"], named: (said) => /sacrific/i.test(said), helped: [{ gains: ["aristocrats", "sacrifice", "dies"], worded: PERMANENT_SACRIFICED }], waits: PERMANENT_SACRIFICED },
  { id: "mana", chip: "Mana", name: "Uses for lots of mana", given: ["ritual", "ramp", "conditional-ramp", "treasure"], named: (said) => /\bmana\b|\btreasures?\b/i.test(said), helped: [{ causes: ["x-spell"] }], makes: /\badds? (\{|[^.]*\bmana\b)|(?<!sacrifice a )\btreasure tokens?\b/i, label: "These make mana" },
];
const rankOf = (id: string) => KINDS.findIndex((kind) => kind.id === id);

export type Pass = { to: string; chip: string; /** Only some of the combos with this result give it. */ some?: boolean };
export type Payoff = {
  id: string;
  name: string;
  groups: { label: string; cards: string[] }[];
  passes: Pass[];
  /** Which column it stands in. Combos that lead to it stand in one before. */
  level: number;
};
export type Chain = { payoffs: Payoff[]; /** What each combo passes on, by the id of its result. */ sources: Map<string, { passes: Pass[]; level: number }>; cards: Map<string, ComboCard> };

const keyOf = (kind: string) => `p:${kind}`;

const OUT = /^(destroy|counter|exile|prevent|tap) /i;
/** What is said in one name: "Infinite mana, win the game" is two things. */
const saidIn = (text: string) => (OUT.test(text) ? [] : text.split(/[,;&]|\band\b(?! (?:hand|library|graveyard|sorcer(?:y|ies))\b)/i)).map((said) => said.trim()).filter((said) => said && !NOT_YOURS.test(said));
/** The kinds a name says, for a result or something else a combo gives. */
export const kindsNamed = (text: string): string[] => KINDS.filter((kind) => saidIn(text).some(kind.named)).map((kind) => kind.id);

/** What a result gives, by its name, what else its combos give and how they are marked. And which only some of them do. */
function givenBy(outcome: WebOutcome): { gives: Kind[]; some: Set<Kind> } {
  const all = kindsNamed(outcome.name);
  const each = outcome.links.map(({ combo }) => {
    const named = new Set([...all, ...payoffsOf(combo).flatMap(kindsNamed)]);
    return KINDS.filter((kind) => named.has(kind.id) || kind.given.some((mark) => combo.feeds?.includes(mark)));
  });
  const gives = KINDS.filter((kind) => each.some((own) => own.includes(kind)));
  return { gives, some: new Set(gives.filter((kind) => !each.every((own) => own.includes(kind)))) };
}

/** What a card gives each time the thing it waits for happens. It has to say both in one ability. */
function givesOn(kind: Kind, text: string): Kind[] {
  const own = text.replace(/\([^)]*\)/g, "").split("\n").filter((line) => kind.waits?.test(line) && !/(an opponent|opponents) controls? enters?/i.test(line));
  return KINDS.filter((next) => rankOf(next.id) > rankOf(kind.id) && own.some((line) => next.makes?.test(line.replace(kind.waits!, ""))));
}

/** A card in this one can sacrifice what the combo makes, over and over, for what it says it gives. */
function givesAsOutlet(text: string): Kind[] {
  const own = text.replace(/\([^)]*\)/g, "").split("\n").filter((line) => /sacrifice (a|another)\b[^:.]*:/i.test(line) && !/\{t\}[^:]*:/i.test(line));
  const gives = own.map((line) => line.slice(line.indexOf(":") + 1));
  return KINDS.filter((kind) => own.length > 0 && (kind.id === "deaths" || kind.id === "sacrifices" || (kind.id === "mana" && gives.some((line) => kind.makes!.test(line)))));
}

/**
 * Only cards from `pool` come up: the deck's own, or those in saved links. `textOf` gives a card's rules
 * text, and until it is there the card passes nothing on.
 */
export function chainOf(outcomes: WebOutcome[], pool: ComboCard[], marks: CommunityMark[], textOf: (card: ComboCard) => string | undefined): Chain {
  const cards = new Map(pool.map((card) => [idOf(card), card]));
  const causes = new Map<string, Set<string>>();
  const gains = new Map<string, Set<string>>();
  for (const mark of marks) {
    if (!mechanicById(mark.mechanic)) continue;
    const key = mark.key.toLowerCase();
    if (mark.relation !== "benefit") causes.set(key, (causes.get(key) ?? new Set()).add(mark.mechanic));
    // What only waits for one creature type, or for opponents, isn't helped by just any.
    if (mark.relation !== "cause" && !mark.watches) gains.set(key, (gains.get(key) ?? new Set()).add(mark.mechanic));
  }
  const from = outcomes
    .filter((outcome) => outcome.kind === "combo" && !outcome.suggested && outcome.ready)
    .map((outcome) => ({ id: outcome.id, ...givenBy(outcome) }));

  const bubbles = new Map<string, { kind: Kind; groups: Payoff["groups"]; gives: Kind[] }>();
  const reached = new Set(from.flatMap((source) => source.gives));
  for (const kind of KINDS) {
    if (!reached.has(kind)) continue;
    const seen = new Set<string>();
    const gives = new Set<Kind>();
    const groups = new Map<string, string[]>();
    for (const part of kind.helped) {
      for (const [id, card] of cards) {
        if (seen.has(id)) continue;
        if (!part.gains?.some((mark) => gains.get(id)?.has(mark)) && !part.causes?.some((mark) => causes.get(id)?.has(mark))) continue;
        const text = textOf(card) ?? "";
        if ((part.worded && !part.worded.test(text)) || part.unless?.test(text)) continue;
        seen.add(id);
        const next = part.causes?.includes("aristocrats") ? givesAsOutlet(text) : part.label ? [] : givesOn(kind, text);
        for (const other of next) gives.add(other);
        // What it makes is said only where that leads on, which is known once the others are done.
        const label = part.label ?? `>${next.map((other) => other.id).join(",")}`;
        groups.set(label, [...(groups.get(label) ?? []), id]);
      }
    }
    if (!seen.size) continue;
    for (const next of gives) reached.add(next);
    bubbles.set(kind.id, { kind, groups: [...groups].map(([label, own]) => ({ label, cards: own })), gives: [...gives] });
  }

  const leads = (gives: Kind[], some?: Set<Kind>): Pass[] => gives.filter((kind) => bubbles.has(kind.id)).map((kind) => ({ to: keyOf(kind.id), chip: kind.chip, ...(some?.has(kind) ? { some: true } : {}) }));
  const level = new Map<string, number>();
  for (const { kind, gives } of bubbles.values()) {
    const own = level.get(kind.id) ?? 1;
    level.set(kind.id, own);
    for (const next of gives) if (bubbles.has(next.id)) level.set(next.id, Math.max(level.get(next.id) ?? 1, own + 1));
  }
  const payoffs = [...bubbles.values()].map(({ kind, groups, gives }): Payoff => {
    const named = new Map<string, string[]>();
    for (const { label, cards: own } of groups) {
      const makes = label.startsWith(">") ? label.slice(1).split(",").filter((id) => bubbles.has(id)) : [];
      const text = label.startsWith(">") ? (makes.length ? KINDS[rankOf(makes[0])].label! : "") : label;
      named.set(text, [...(named.get(text) ?? []), ...own]);
    }
    // The ones that lead nowhere are the end of the line, and come first as they need no words.
    return { id: keyOf(kind.id), name: kind.name, groups: [...named].map(([label, own]) => ({ label, cards: own })).sort((a, b) => Number(Boolean(a.label)) - Number(Boolean(b.label))), passes: leads(gives), level: level.get(kind.id)! };
  });
  const levelOf = (pass: Pass) => level.get(pass.to.slice(2))!;
  const sources = new Map(
    from.map((source) => [source.id, leads(source.gives, source.some)] as const).filter(([, passes]) => passes.length > 0).map(([id, passes]) => [id, { passes, level: Math.min(...passes.map(levelOf)) - 1 }] as const)
  );
  return { payoffs, sources, cards };
}

/** Everything a result leads to, step by step. */
export function reachOf(chain: Chain, outcome: string): Set<string> {
  const all = new Set<string>();
  const walk = (passes: Pass[] = []) => {
    for (const { to } of passes) if (!all.has(to) && all.add(to)) walk(chain.payoffs.find((payoff) => payoff.id === to)?.passes);
  };
  walk(chain.sources.get(outcome)?.passes);
  return all;
}
