import type { Wording } from "./text";

/**
 * The owner's rule for mana. Ramp makes extra mana with no condition. Extra mana with a condition is
 * Conditional ramp. Any color of mana is Mana fixing, not ramp. These three are settled together: the
 * answer here says which a card has and which it hasn't.
 */
export type ManaReading = { ramp: "ramp" | "conditional-ramp" | null; why: string; line: string; fixing: boolean };

const COUNT: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10 };
const BASICS = "plains|island|swamp|mountain|forest";

/** How much mana a run of symbols is worth. */
function worth(symbols: string): number {
  let total = 0;
  for (const [, symbol] of symbols.matchAll(/\{([^}]+)\}/g))
    total += /^\d+$/.test(symbol) ? Number(symbol) : ["t", "q", "e", "tk", "x"].includes(symbol) ? 0 : 1;
  return total;
}

/** How much an "add ..." phrase makes, and whether that depends on something. */
function made(phrase: string): { amount: number; scales: boolean } {
  const rest = phrase.replace(/^[\s\S]*?\badds? /, "");
  if (/^(x|an amount|that much|that many|twice)\b/.test(rest) || /for each|equal to|where x/.test(rest)) return { amount: 1, scales: true };
  const word = /^(?:an additional )?(one|two|three|four|five|six|seven|ten|a|an) (?:additional )?(?:mana|\{[^}]+\})/.exec(rest);
  if (word) return { amount: COUNT[word[1]], scales: false };
  const symbols = /^(?:an additional |additional )?((?:\{[^}]+\})+)/.exec(rest);
  return { amount: symbols ? worth(symbols[1]) : 1, scales: false };
}

const ANY_COLOR = /any (one )?color|any combination|any type|chosen color|any of (the|those|~|its|this|that)|of the exiled|commander's color|different colors|color of your choice|(?:(?:\{[wubrg]\})+(?:, | or |, or |,? and\/or )+)/;

function basics(text: string): number {
  return new Set(text.match(new RegExp(BASICS, "g")) ?? []).size;
}

function fixes({ card, text }: Wording): boolean {
  if (card.type.toLowerCase().split(" // ").some((face) => basics(face) >= 2)) return true;
  if (/basic landcycling|lander token|choose a color[^\n]*\badd/.test(text)) return true;
  const colors = new Set<string>();
  for (const [add] of text.matchAll(/\badds? [^.\n]*/g)) {
    if (/any type (that|of mana that)[^.]*produced/.test(add)) continue;
    if (ANY_COLOR.test(`${add} `) && /any|chosen|different|exiled|choice|commander/.test(add)) return true;
    for (const [, color] of add.split(/for each|: /)[0].matchAll(/\{([wubrg])\}/g)) colors.add(color);
  }
  if (colors.size >= 2) return true;
  if (
    /as though it were mana of any (color|type)(?! to (cast|activate|pay for) (it|that|those|them|one of|this|the exiled|spells? (this way|exiled)|an? (spell|card)s? (this way|from)))/.test(text) &&
    !/(exile|opponent|owner)/.test(text)
  ) return true;
  if (/(is|are) every basic land type|in addition to (its|their) other types[^.]*every basic/.test(text)) return true;
  for (const [, wanted] of text.matchAll(/search your library for ([^.\n]*)/g)) {
    if (/basic land cards?|land card with a basic land type|basic land type/.test(wanted.split("then shuffle")[0]) || basics(wanted) >= 2) return true;
  }
  return false;
}

type Found = { kind: "ramp" | "conditional-ramp" | null; why: string; line: number };

function sources(words: Wording): Found[] {
  const { card } = words;
  const faces = card.type.split(" // ");
  const cost = worth(card.cost.split(" // ")[0].toLowerCase());
  const text = words.text.replace(/choose a color\. (you )?add/g, "add").replace(/\. if there are no [a-z]+ counters on ~, sacrifice it/g, "");
  const out: Found[] = [];
  let face = 0;
  text.split("\n").forEach((line, index) => {
    if (line.trim() === "//") {
      face = Math.min(face + 1, faces.length - 1);
      return;
    }
    const type = faces[face];
    const land = type.includes("Land");
    const spell = /Instant|Sorcery/.test(type);
    const add = (kind: Found["kind"], why: string) => out.push({ kind, why, line: index });
    const grant = /(have|has|gains?|with) "/.exec(line);
    const trigger = /(^|— |, |\. )(when|whenever|at the beginning)\b[^,]*,/.exec(line);
    const event = trigger?.[0] ?? "";
    const later = /max speed —|^\d+\+ \|/.test(line) || (card.layout === "transform" && face > 0);
    const conditional = later || /\bif (?!you do\b|you can|able)|only if|as long as|unless/.test(line);
    const regular =
      !trigger ||
      /when ~ enters|enters or attacks|~ enters|beginning of (your|each) (upkeep|first main|precombat|combat|end step|draw|postcombat|main|turn)|beginning of combat on your turn|beginning of each of your/.test(event) ||
      line.includes("when you cast this spell") ||
      line.includes("when you cast ~");

    // Abilities with a cost.
    for (const [, price, making, rest] of line.matchAll(/(?:^|(?<=")|(?<=— )|(?<=\. ))([^."\n]*?): ([^."\n]*?\badds?\b[^.\n"]*)([^\n"]*)/g)) {
      const { amount, scales } = made(making);
      const paid = price.includes("{x}") ? 99 : worth(price.replace(/\{[tqe]\}/g, ""));
      // A land's first mana is not extra.
      const usual = land && price.includes("{t}") && !grant ? 1 : 0;
      const needs = /sacrifice (a|an|another|two|three|x|any)|untapped [^,:]*you control|discard (a|another|two)|exile (a|another|two|x|one)|return (a|an|another)|remove x|\{e\}|crew|blight|reveal/.test(price);
      const asks = /only if|if you|if a|if an|if there|if that|unless|exiled card/.test(making) || /only if|if [^.]*instead/.test(rest) || later;
      const instead = /instead/.test(rest);
      if (grant) {
        const to = line.slice(0, grant.index);
        if ((to.includes("saga") && land) || to.includes("enchanted permanent is")) continue;
        if (/lands? you control|each land|^lands|nonbasic lands/.test(to) && !to.includes("all colorless")) add(amount > 1 || scales ? "conditional-ramp" : null, "Gives other cards mana abilities");
        else if (to.includes("token")) add(regular && !conditional ? "ramp" : "conditional-ramp", "Makes something that gives mana");
        else if (/enchanted land/.test(to)) add(amount > 1 ? "ramp" : null, "Gives a land more mana");
        else add("conditional-ramp", "Gives other cards mana abilities");
      } else if (scales) add("conditional-ramp", "Amount of mana depends on the board");
      else if (amount - paid <= usual) add(instead && asks && usual ? "conditional-ramp" : null, "More mana if a condition is met");
      else if (needs || (asks && !(instead && amount - paid > usual))) add("conditional-ramp", "Needs something else to make mana");
      else add("ramp", "Makes mana");
    }

    const body = line.replace(/"[^"]*"/g, "");
    if (
      /tap[a-z]* [^,.]*for mana[^.]*(adds?|produces?)|(whenever|if) [^,.]*tapped for mana|causes? [^.]*to add/.test(body) &&
      /additional|twice|three times|instead|any type/.test(body) &&
      !/color instead|instead of any/.test(body)
    ) {
      add(/as long as|only if|if you control|chosen type|creature/.test(body.split(",")[0] + body.slice(-40)) ? "conditional-ramp" : "ramp", "Makes lands give more");
      return;
    }

    // Mana from a trigger or a spell.
    for (const [, what] of body.matchAll(/(?:^|[.,—] ?|then |and )(?:you )?(?:may )?add ([^.\n]*)/g)) {
      if (/: [^.]*add/.test(body) || body.includes("would add")) continue;
      if (/^[^{]*?(one|two|a|x|[a-z]+) [^{]*counter/.test(what) && !what.split("counter")[0].includes("{")) continue;
      if (!/\{|mana/.test(what)) continue;
      const { amount, scales } = made(`add ${what}`);
      if (land && !trigger) continue;
      if (trigger) {
        if (/~ enters/.test(event)) add(!scales && !conditional && amount > cost ? "ramp" : scales || conditional ? "conditional-ramp" : null, "Makes mana");
        else add(regular && !conditional && !scales ? "ramp" : "conditional-ramp", "Makes mana");
      } else if (spell) {
        const dear = /additional cost[^.]*(sacrifice|discard|exile|return|tap )/.test(text) && amount > cost;
        add(scales || conditional || dear ? "conditional-ramp" : amount > cost ? "ramp" : null, "Makes more mana than it costs");
      } else if (type.includes("Planeswalker")) add(scales ? "conditional-ramp" : "ramp", "Makes mana");
      else add("conditional-ramp", "Makes mana when something happens");
    }

    // Lands put onto the battlefield.
    for (const search of line.matchAll(/(search (?:your|their) library for ([^\n]*?))(?=then shuffles?|shuffle|$)/g)) {
      const [, phrase, wanted] = search;
      if (!/onto the battlefield/.test(phrase) || !new RegExp(`\\bland|${BASICS}|gate|desert|cave`).test(wanted.split("onto the battlefield")[0])) continue;
      const before = line.slice(0, search.index);
      const steady = regular || !trigger || trigger.index > search.index;
      if (/(its|that (land|creature|permanent)'s|their) (controller|owner)|that player|target (player|opponent)|(each|an) opponent( may)? $/.test(before) || (phrase.includes("their library") && !before.includes("each player"))) continue;
      const many = /up to (two|three|four|five|x)|two|three|x basic|any number/.test(wanted);
      const self = /sacrifice ~|exile ~/.test(before);
      if (land) {
        add(many || !(self || before.includes("sacrifice it") || before.includes("put into a graveyard")) ? "ramp" : null, "Puts a land onto the battlefield");
        continue;
      }
      if (new RegExp(`sacrifice (a|two) ([a-z]+ )?(land|${BASICS})`).test(before) && !many) {
        add(null, "Swaps a land");
        continue;
      }
      // "Reveal it. If an opponent controls more lands than you, put it onto the battlefield."
      const asks = /\bif (?!you do\b)|only if|as long as/.test(before) || /only if/.test(line) || /\bif [^.]*(more lands|you control|that player|you have)[^.]*, (you may )?put (it|that card|them) onto the battlefield/.test(phrase);
      add(asks || later || !steady ? "conditional-ramp" : "ramp", "Puts a land onto the battlefield");
    }
    const putting = /\bputs? [^\n]*onto the battlefield|return /.exec(line);
    const asksFirst = putting ? later || /\bif (?!you do\b)|only if|as long as|unless/.test(line.slice(0, putting.index)) : conditional;
    if (
      /until you reveal[^.\n]*land[^\n]*onto the battlefield|put (?:a|up to|one|any number|all|two|x|that|it|them|each)[^.\n]*land[^.\n]*onto the battlefield|if it's a land card, [^.\n]*onto the battlefield|return [^.\n]*lands? cards?[^.\n]*to the battlefield|puts? [^.\n]*lands? cards?[^.\n]*onto the battlefield/.test(line) &&
      !/nonland|noncreature, |search|creature or land you|landfall/.test(line)
    ) add(asksFirst || (trigger && !regular) || /if (it|a|that)/.test(line) || land ? "conditional-ramp" : "ramp", "Puts a land onto the battlefield");
    if (/(an additional|two additional|three additional|any number of|x additional|up to [a-z]+ additional) lands?/.test(line) && line.includes("play"))
      add(later || /(if|as long as) you control[^.]*play/.test(line) || (trigger && !regular) ? "conditional-ramp" : "ramp", "Extra land drop");
    const untap = /untap (?:up to ([a-z]+) )?(?:target )?lands?\b/.exec(line);
    if (untap && (spell || event.includes("~ enters,")) && (COUNT[untap[1]] ?? 1) <= cost) return;
    if (!land && new RegExp(`\\buntap (up to |all |each |target |two |x )[^.\\n]*(lands?|${BASICS})`).test(line) && !/don't|doesn't|opponent|nonland/.test(line))
      add(asksFirst || (trigger && !regular) ? "conditional-ramp" : "ramp", "Untaps lands");
    if (/create[^.\n]*lander token/.test(line)) add(conditional || (trigger && !regular) ? "conditional-ramp" : "ramp", "Makes a Lander");
  });
  return out;
}

export function readMana(words: Wording): ManaReading {
  const found = sources(words);
  const best = found.find((source) => source.kind === "ramp") ?? found.find((source) => source.kind === "conditional-ramp");
  return {
    ramp: best?.kind ?? null,
    why: best?.why ?? "",
    line: best ? words.card.text.split("\n")[best.line]?.trim() ?? "" : "",
    fixing: fixes(words),
  };
}
