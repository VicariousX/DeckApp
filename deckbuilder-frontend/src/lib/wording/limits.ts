/** What keeps an ability from going on and on: how often it works, and what it asks for each time. */
export type Limit = {
  /** For the map, in as few letters as it takes. */
  short: string;
  says: string;
};

const MANA = /\{[^}]+\}/g;

/** How much mana a cost asks for, as "3" or "X+2". Null when it asks for none. */
function manaIn(cost: string): string | null {
  const symbols = (cost.match(MANA) ?? []).filter((symbol) => !/^\{(t|q|e)\}$/i.test(symbol));
  if (!symbols.length) return null;
  const x = symbols.filter((symbol) => /^\{x\}$/i.test(symbol)).length;
  const rest = symbols.reduce((sum, symbol) => sum + (/^\{\d+\}$/.test(symbol) ? Number(symbol.slice(1, -1)) : /^\{x\}$/i.test(symbol) ? 0 : 1), 0);
  return [...(x ? [x > 1 ? `${x}X` : "X"] : []), ...(rest || !x ? [String(rest)] : [])].join("+");
}
const symbolsIn = (cost: string) => (cost.match(MANA) ?? []).filter((symbol) => !/^\{(t|q|e)\}$/i.test(symbol)).join("");

/** What holds back the ability on this line. The strictest comes first. */
export function limitsOf(line: string, isSpell = false): Limit[] {
  const out: Limit[] = [];
  // What it gives to other cards, or to a token, is not its own.
  const text = line.replace(/"[^"]*"/g, "");
  if (isSpell) return [{ short: "once", says: "Once each time you cast it" }];
  const colon = text.match(/^(?:[^:.]* — )?([^:.]*): /);
  const cost = colon && /\{|sacrifice|discard|pay|remove|exile|tap|return|mill|put/i.test(colon[1]) ? colon[1] : "";

  if (/\bonly once(?! each turn)(?! each)\b/i.test(text) && !/once (each|per) turn/i.test(text)) out.push({ short: "once", says: "Only once" });
  if (/\b(once|one time) (each|per) turn\b|\bfor the first time (each|this) turn\b|\bfirst \w+( \w+)? (you \w+ )?each turn\b/i.test(text)) out.push({ short: "1 a turn", says: "Once each turn" });
  else if (/\b(twice) each turn\b/i.test(text)) out.push({ short: "2 a turn", says: "Twice each turn" });
  else if (/^at the beginning of (your|the|each)\b/i.test(text)) out.push({ short: "1 a turn", says: "Once a turn, at the same moment" });
  if (/^(sacrifice|.*, sacrifice) (this \w+|~|it)\b/i.test(cost)) out.push({ short: "once", says: "Once, since it sacrifices itself" });
  if (/activate (this ability )?only as a sorcery|^[+−-]?\d+:/i.test(text)) out.push({ short: "sorcery", says: "Only on your turn, when you could cast a sorcery" });
  else if (/(activate|only) (only )?during your turn/i.test(text)) out.push({ short: "your turn", says: "Only on your turn" });
  if (/\{t\}/i.test(cost)) out.push({ short: "taps", says: "Taps, so it has to untap to go again" });

  const mana = manaIn(cost);
  if (mana && mana !== "0") out.push({ short: `pay ${mana}`, says: `Costs ${symbolsIn(cost)} each time` });
  const may = cost ? null : text.match(/\byou may pay ((?:\{[^}]+\})+)/i);
  const asked = may && manaIn(may[1]);
  if (may && asked) out.push({ short: `pay ${asked}`, says: `Asks for ${may[1]} each time` });
  const life = (cost || text).match(/\bpay (\d+) life\b/i);
  if (life && (cost || /you may pay \d+ life/i.test(text))) out.push({ short: `${life[1]} life`, says: `Costs ${life[1]} life each time` });
  return out;
}
