import { mechanicById, type Agency } from "../catalog";
import { KEYWORDS, markIdFor } from "./keywords";
import { readMana } from "./mana";
import { readRules, type Reading, type Role } from "./rules";
import { lineAt, noReminders, wording, type CheckCard, type Wording } from "./text";
import { TRUST } from "./trust";

/** A mark the card has now, and whether a person made it. */
export type LiveMark = { mark: string; relation: Agency; person?: boolean };

export type Suggestion = {
  card: string;
  mark: string;
  action: "add" | "change" | "remove";
  /** What the mark would say. Null for a removal. */
  relation: Agency | null;
  /** What it says now. Null for an addition. */
  now: Agency | null;
  why: string;
  /** The printed line behind it, if there is one. */
  line: string;
  rule: string;
  /** Safe to approve without reading the card. See isClear. */
  clear: boolean;
};

/** Somebody already looked at this card and this mark: it has it, or it hasn't. */
export type Decision = { card: string; mark: string; has: boolean };

/** A mark a person made that the wording doesn't bear out. Never changed from here: somebody should read the card. */
export type Difference = { card: string; mark: string; relation: Agency; says: string };

export type CardCheck = {
  suggestions: Suggestion[];
  people: Difference[];
  /** It has rules text, no marks, and nothing here any rule knows. Only a reader can tell. */
  puzzling: boolean;
};

/**
 * How far each rule can be trusted is measured, not guessed: trust.ts holds how often the cards a rule
 * fits really have its mark. A rule that is nearly always right is clear, one that is usually right asks
 * for a look, and one below that never suggests anything. It only tells that the wording is familiar.
 */
export const CLEAR_FROM = 0.97;
export const LOOK_FROM = 0.85;
/** With fewer cards than this, the agreement says little, so the rule asks for a look. */
const ENOUGH_CARDS = 20;

const MANA_MARKS = ["ramp", "conditional-ramp", "mana-fixing"] as const;
const MANA_WHY = { ramp: "Extra mana, no condition: ", "conditional-ramp": "Extra mana with a condition: " };

const covers = (relation: Agency, role: Role) => relation === role || relation === "both";
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

function readKeywords(words: Wording): Reading[] {
  const out: Reading[] = [];
  for (const printed of words.card.keywords) {
    const keyword = printed.toLowerCase();
    const known = KEYWORDS.get(keyword);
    const at = words.full.indexOf(keyword);
    const line = at < 0 ? "" : lineAt(words, words.full, at);
    if (known) {
      for (const { mark, role } of known)
        for (const one of role === "both" ? (["cause", "benefit"] as const) : [role]) out.push({ rule: `keyword-${markIdFor(keyword)}`, mark, role: one, why: `Has ${printed}`, line });
    } else if (keyword !== "transform" && mechanicById(markIdFor(keyword))) {
      // A keyword newer than the table, whose mark the owner has already made.
      out.push({ rule: "keyword-new", mark: markIdFor(keyword), role: "cause", why: `Has ${printed}`, line });
    }
  }
  return out;
}

/** What a card is or uses, which cards were marked as cause and as benefit alike. */
const EITHER_WAY = /^(type-(?!payoff|token)|two-faced|mana-counter|energy|commanders|dies-any|instants-in-graveyard)/;

/** Whether a rule is firm enough about cause and benefit to correct a mark. */
function changes({ rule, role, why, line }: Reading): boolean {
  if (EITHER_WAY.test(rule)) return false;
  if (!rule.startsWith("keyword-")) return true;
  // "Whenever you proliferate" is listed under the keyword too, without doing it.
  return role === "cause" && new RegExp(`^([a-z ]+, )*${why.slice(4)}\\b`, "i").test(line);
}

/** Everything the wording says about a card, whatever marks it has. */
export function readCard(card: CheckCard, live: Iterable<string> = []): Reading[] {
  const words = wording(card);
  if (words.card.type.startsWith("Stickers")) return [{ rule: "type-stickers", mark: "stickers", role: "cause", why: "Sticker sheet", line: "" }];
  const keywords = readKeywords(words);
  // Some rules give way to a mark that covers them, so a first pass finds which marks are coming.
  const now = new Set(live);
  const known = new Set([...now, ...keywords.map((reading) => reading.mark)]);
  for (const reading of readRules(words, (...marks) => marks.some((mark) => known.has(mark)))) if (reading.role) known.add(reading.mark);
  const readings = readRules(words, (...marks) => marks.some((mark) => known.has(mark))).filter((reading) => reading.role || now.has(reading.mark));

  const mana = readMana(words);
  if (mana.ramp) readings.push({ rule: mana.ramp, mark: mana.ramp, role: "cause", why: MANA_WHY[mana.ramp] + lower(mana.why), line: mana.line });
  if (mana.fixing) readings.push({ rule: "mana-fixing", mark: "mana-fixing", role: "cause", why: "Gives or finds more than one color", line: "" });
  for (const mark of MANA_MARKS)
    if (now.has(mark) && mark !== mana.ramp && !(mark === "mana-fixing" && mana.fixing))
      readings.push({ rule: `not-${mark}`, mark, role: null, why: mana.ramp ? `${mechanicById(mana.ramp)?.name ?? mana.ramp} instead` : mark === "mana-fixing" ? "Doesn't give or find more than one color" : "No extra mana", line: mana.line });
  return [...keywords, ...readings];
}

/** Wording that cards were often not marked for, though they should have been. Agreement says nothing about these. */
const KNOWN_GAPS = new Set(["sacrifice-to-cast", "dealt-damage", "any-spell", "instants-in-graveyard"]);

/** 2 is clear, 1 asks for a look, 0 suggests nothing. */
export function trustIn(rule: string): 0 | 1 | 2 {
  if (KNOWN_GAPS.has(rule)) return 1;
  const seen = TRUST[rule];
  if (!seen || seen[1] < 5) return 1;
  const share = seen[0] / seen[1];
  return share < LOOK_FROM ? 0 : share < CLEAR_FROM || seen[1] < ENOUGH_CARDS ? 1 : 2;
}

/** Where a person's mark and the wording part ways. */
function difference({ mark, relation }: LiveMark, card: CheckCard, says: Reading[]): Difference | null {
  // Even a weak rule counts here: this only asks somebody to look.
  const against = says.some((reading) => covers(relation, reading.role as Role)) ? undefined : says.find(changes);
  if (against) return { card: card.id, mark, relation, says: `${against.why}, so it looks like ${against.role}` };
  return says.length ? null : { card: card.id, mark, relation, says: "No wording found for this mark" };
}

/** What the wording says should be different about a card's marks. */
export function checkCard(card: CheckCard, live: LiveMark[], decided: Decision[] = []): CardCheck {
  const settled = new Map(decided.map((item) => [item.mark, item.has]));
  const byPeople = live.filter((item) => item.person);
  const now = new Map(live.filter((item) => !item.person).map((item) => [item.mark, item.relation]));
  // On a card that was checked before, what is left to suggest is mostly where the rules are wrong. So
  // only a card nobody has checked gets clear suggestions.
  const fresh = !now.size && !decided.length;
  const readings = readCard(card, live.map((item) => item.mark));
  const people = byPeople
    .filter((item) => !settled.has(item.mark))
    .map((item) => difference(item, card, readings.filter((reading) => reading.mark === item.mark && reading.role)))
    .filter((item) => item !== null);
  const suggestions: Suggestion[] = [];
  for (const mark of new Set(readings.map((reading) => reading.mark))) {
    const def = mechanicById(mark);
    const has = now.get(mark) ?? null;
    if (!def || def.retired || (!has && byPeople.some((item) => item.mark === mark))) continue;
    const all = readings.filter((reading) => reading.mark === mark);
    const make = (action: Suggestion["action"], relation: Agency | null, from: Reading) =>
      suggestions.push({ card: card.id, mark, action, relation, now: has, why: from.why, line: from.line, rule: from.rule, clear: fresh && action === "add" && trustIn(from.rule) === 2 });
    const says = all.filter((reading) => reading.role);
    if (!says.length) {
      if (settled.get(mark) !== true) make("remove", null, all[0]);
      continue;
    }
    const good = says.filter((reading) => trustIn(reading.rule) > 0).sort((a, b) => trustIn(b.rule) - trustIn(a.rule));
    if (!has) {
      if (good.length && settled.get(mark) !== false) make("add", new Set(good.map((reading) => reading.role)).size > 1 ? "both" : good[0].role, good[0]);
      continue;
    }
    // A mark somebody settled keeps its direction too.
    const other = settled.has(mark) ? undefined : good.find((reading) => !covers(has, reading.role as Role) && changes(reading));
    if (other) make("change", "both", other);
  }
  return { suggestions, people, puzzling: !live.length && !decided.length && !suggestions.length && noReminders(card.text).trim() !== "" };
}
