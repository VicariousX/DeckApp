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
  /** The result of a combo that gives this, by its name. */
  named: RegExp;
  /** Who is helped, by the marks for what a card benefits from, or what it causes where that is the use for it. */
  helped: { gains?: string[]; causes?: string[]; label?: string }[];
  /** How a card words that it waits for this. */
  waits?: RegExp;
  /** How a card words that it gives this. Without it only combos do. */
  makes?: RegExp;
  label?: string;
};

/** In the order they can lead to each other, so that nothing goes round in a circle. */
const KINDS: Kind[] = [
  { id: "lands", chip: "Lands entering", name: "Helped by lands entering", given: ["landfall", "extra-lands"], named: /landfall|\blands?\b.*\benter/i, helped: [{ gains: ["landfall"] }], waits: /landfall|\blands? (you control )?enters?\b/i },
  { id: "spells", chip: "Spells cast", name: "Helped by casting spells", given: ["spellslinger", "copy-spell", "cast-spell"], named: /\bstorm\b|\bcasts?\b|magecraft/i, helped: [{ gains: ["spellslinger", "magecraft", "noncreature-spell", "cast-spell", "prowess"] }], waits: /whenever you (cast|copy)|magecraft/i },
  { id: "discard", chip: "You discard", name: "Helped by discarding", given: ["discard"], named: /\bdiscard/i, helped: [{ gains: ["discard", "discard-matters"] }], waits: /whenever you (cycle or )?discard/i },
  { id: "draw", chip: "Cards drawn", name: "Helped by drawing cards", given: ["draw"], named: /\bdraws?\b/i, helped: [{ gains: ["draw"] }], waits: /whenever you draw/i, makes: /(?<!opponent |player |players |opponents )\bdraws? (a|two|three|x|that many|cards)\b/i, label: "These draw cards" },
  { id: "life", chip: "Life gained", name: "Helped by gaining life", given: ["lifegain", "lifelink"], named: /\blife\s*gain|gain(ed|s)?\b.*\blife|(infinite|unlimited) life$/i, helped: [{ gains: ["lifegain"] }], waits: /whenever you gain( or lose)? life/i, makes: /you gain [^.]*\blife\b/i, label: "These gain life" },
  { id: "artifacts", chip: "Artifacts entering", name: "Helped by artifacts entering", given: ["artifact-tokens", "treasure", "clues", "food"], named: /treasure|artifact|\bclues?\b|\bfood\b|thopter/i, helped: [{ gains: ["artifact-etb"] }, { gains: ["artifacts-matter", "metalcraft"], label: "Better with more artifacts" }], waits: /\bartifacts?\b[^.]*\benters?\b/i, makes: /(?<!sacrifice a )\b(treasure|clue|food|thopter|servo|artifact)( creature)? tokens?\b/i, label: "These make artifacts" },
  { id: "creatures", chip: "Creatures entering", name: "Helped by creatures entering", given: ["creature-tokens", "token-copy", "blink"], named: /\btokens?\b|creature|attacker|goblin|sapling|saproling|\belves\b|zombie|\benter|\betb\b|blink/i, helped: [{ gains: ["etb", "alliance"] }, { gains: ["go-wide", "creature-tokens"], label: "Better with more creatures" }, { causes: ["aristocrats"], label: "Can sacrifice them" }], waits: /\b(creatures?|permanents?)\b[^.]*\benters?\b/i, makes: /create[^.]*\bcreature tokens?\b/i, label: "These make creatures" },
  { id: "deaths", chip: "Creatures dying", name: "Helped by creatures dying", given: ["aristocrats", "sacrifice"], named: /\bdie|\bdeath|sacrific/i, helped: [{ gains: ["aristocrats", "morbid"] }], waits: /\bdies?\b/i, makes: /sacrifice (a|another)( \w+)? ?(creature|goblin|permanent)\b/i, label: "These sacrifice creatures" },
  { id: "mana", chip: "Mana", name: "Uses for lots of mana", given: ["ritual", "ramp", "conditional-ramp", "treasure"], named: /\bmana\b|treasure/i, helped: [{ causes: ["x-spell"] }], makes: /\badds? (\{|[^.]*\bmana\b)|(?<!sacrifice a )\btreasure tokens?\b/i, label: "These make mana" },
];
const rankOf = (id: string) => KINDS.findIndex((kind) => kind.id === id);

export type Pass = { to: string; chip: string };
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

/** What a result gives: what the person marked on its combos, or what its name says. */
function givenBy(outcome: WebOutcome): Kind[] {
  const said = outcome.links.flatMap((link) => link.combo.feeds ?? []);
  const names = [outcome.name, ...outcome.links.flatMap((link) => payoffsOf(link.combo))];
  return KINDS.filter((kind) => kind.given.some((mark) => said.includes(mark)) || names.some((name) => kind.named.test(name)));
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
  return KINDS.filter((kind) => own.length > 0 && (kind.id === "deaths" || (kind.id === "mana" && gives.some((line) => kind.makes!.test(line)))));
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
    if (mark.relation !== "cause") gains.set(key, (gains.get(key) ?? new Set()).add(mark.mechanic));
  }
  const from = outcomes
    .filter((outcome) => outcome.kind === "combo" && !outcome.suggested && outcome.ready)
    .map((outcome) => ({ id: outcome.id, gives: givenBy(outcome) }));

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
        seen.add(id);
        const text = textOf(card) ?? "";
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

  const leads = (gives: Kind[]): Pass[] => gives.filter((kind) => bubbles.has(kind.id)).map((kind) => ({ to: keyOf(kind.id), chip: kind.chip }));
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
    from.map((source) => [source.id, leads(source.gives)] as const).filter(([, passes]) => passes.length > 0).map(([id, passes]) => [id, { passes, level: Math.min(...passes.map(levelOf)) - 1 }] as const)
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
