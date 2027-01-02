import type { Who } from "./noun";
import { subtype } from "./noun";

/**
 * Which of the events in lib/mechanics/mesh.ts something in a card's text is about. The two lists of
 * events were made apart, and the text has fewer. This only picks the words to show for a theme: an
 * event that isn't here means there are none to show, and never that a link is wrong.
 */
const ABOUT: Record<string, string[]> = {
  leaves: ["leaves"],
  dies: ["death", "sacrificed", "leaves", "death-again"],
  sacrificed: ["sacrificed", "death", "leaves", "fodder"],
  fodder: ["fodder", "tokens", "go-wide", "sacrificed"],
  reanimate: ["graveyard", "etb", "gy-leave"],
  regrow: ["graveyard", "gy-leave"],
  gy: ["graveyard", "mill"],
  "gy-leave": ["gy-leave", "graveyard"],
  blink: ["etb", "enters-ability", "leaves"],
  bounce: ["enters-ability", "leaves"],
  draw: ["draw", "hand-full"],
  "opponent-draws": ["opp-draw"],
  discard: ["discard", "graveyard"],
  "opponent-discards": ["opp-discard"],
  cycled: ["discard", "draw"],
  lifegain: ["lifegain"],
  lifelink: ["lifegain"],
  "you-lose": ["pay-life"],
  "opponent-loses": ["opp-lifeloss"],
  damage: ["noncombat-damage", "opp-lifeloss", "damage-more"],
  deals: ["noncombat-damage", "damage-more"],
  hurt: ["creature-damaged"],
  plus: ["plus1", "counter-any", "modified", "counter-more"],
  minus: ["minus1", "counter-any", "counter-more"],
  "minus-removed": ["minus1"],
  counter: ["counter-any", "counter-more"],
  proliferate: ["counter-any", "plus1", "counter-more", "minus1", "loyalty", "poison", "energy"],
  loyalty: ["loyalty"],
  energy: ["energy"],
  attacks: ["attack", "attackers"],
  hits: ["connect"],
  evasive: ["connect"],
  "double-strike": ["double-strike", "connect"],
  combat: ["extra-combat", "attack"],
  haste: ["haste"],
  power: ["power", "pump", "attackers"],
  tapped: ["becomes-tapped"],
  untapped: ["tap-untap"],
  scry: ["top-known"],
  surveil: ["top-known", "graveyard"],
  copied: ["is-copied"],
  "copied-permanent": ["tokens", "legend"],
  "has:dies": ["death-again", "own-death"],
  "has:leaves": ["death-again", "leaves"],
  "has:enters": ["etb-again", "enters-ability"],
};

const BY_TYPE: Record<string, string[]> = {
  creature: ["etb", "go-wide", "fodder"],
  artifact: ["artifact-etb", "artifacts"],
  land: ["landfall", "lands-matter"],
  enchantment: ["enchantments"],
};

/** Themes of a card that comes in or is there. */
function arriving({ types = [], subs = [], token, self }: Who): string[] {
  const themes = types.flatMap((type) => BY_TYPE[type] ?? []);
  if (token) themes.push("tokens");
  if (subs.includes("equipment")) themes.push("gear");
  if (subs.includes("aura")) themes.push("aura");
  if (!types.length && !self) themes.push("etb");
  return themes;
}

function casting({ types, not }: Who): string[] {
  const themes = ["cast-any"];
  const spell = types?.some((type) => type === "instant" || type === "sorcery");
  if (spell) themes.push("spells");
  if (spell || not?.includes("creature")) themes.push("cast-noncreature");
  if (types?.includes("creature")) themes.push("cast-creature");
  if (types?.includes("artifact")) themes.push("artifacts");
  if (types?.includes("enchantment")) themes.push("enchantments");
  return themes;
}

/** Whether a theme is for one kind of creature, such as Goblins. */
export const isKindTheme = (theme: string) => subtype(theme) !== undefined;

/** Whether a fact is about this theme. A theme for one kind of creature goes by that kind. */
export function inTheme(theme: string, [event, who]: readonly [event: string, who: Who, ...rest: unknown[]]): boolean {
  const kind = subtype(theme);
  if (kind && who.subs?.includes(kind)) return true;
  if (who.self && (event === "dies" || event === "leaves") && theme === "own-death") return true;
  if (event === "enters" || event === "having") return arriving(who).includes(theme);
  if (event === "cast") return casting(who).includes(theme);
  return Boolean(ABOUT[event]?.includes(theme));
}
