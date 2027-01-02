export type OracleLine =
  | { kind: "face"; text: string }
  | {
      kind: "rule";
      /** Rules text with reminder text removed, used for matching. */
      text: string;
      /** The original Scryfall line, unchanged. */
      source: string;
      index: number;
      reminders: { text: string; index: number }[];
    };

export type OracleQuote = { text: string; index: number };

const STOP = new Set([
  "the", "and", "for", "with", "from", "that", "this", "your", "you", "its",
  "into", "onto", "cards", "card", "matter", "triggers", "trigger", "like",
  "style", "tokens", "token", "counters", "counter", "abilities", "ability",
  "including", "other", "when", "then", "about", "care", "cares", "permanent",
  "permanents", "creature", "creatures", "spell", "spells", "target", "each",
  "all", "more", "than", "their", "they", "have", "has", "any",
]);

/** Printed words for catalog ids whose names are jargon, not rules text. */
const ALIASES: Record<string, string[]> = {
  etb: ["enter"],
  ltb: ["leaves the battlefield"],
  rocks: ["add {", "{t}: add"],
  dorks: ["add {", "{t}: add"],
  ramp: ["add {", "add one mana", "search your library for", "additional land"],
  "conditional-ramp": ["add {", "add one mana", "add x mana", "search your library for", "land card"],
  "mana-fixing": ["any color", "add {", "basic land"],
  ritual: ["add {"],
  aristocrats: ["dies", "sacrifice"],
  "own-death": ["dies", "graveyard from the battlefield"],
  blink: ["exile"],
  flicker: ["exile"],
  bounce: ["owner's hand", "your hand", "their hand"],
  "gy-fill": ["mill"],
  "gy-recur": ["graveyard"],
  reanimate: ["graveyard"],
  impulse: ["you may play", "you may cast"],
  wheels: ["discard your hand"],
  landfall: ["land enter"],
  "lands-matter": ["land"],
  fetch: ["search your library"],
  "cost-reduce": ["cost"],
  "combat-trigger": ["attack", "combat damage"],
  "extra-combat": ["additional combat"],
  evasion: ["can't be blocked"],
  connect: ["combat damage"],
  "direct-damage": ["damage"],
  burn: ["damage"],
  ping: ["deals 1 damage"],
  lifegain: ["gain life"],
  lifeloss: ["lose life"],
  drain: ["lose life", "gain life"],
  enchantress: ["enchantment"],
  pw: ["loyalty"],
  spellslinger: ["instant", "sorcery"],
  removal: ["destroy target", "exile target"],
  wipe: ["destroy all", "exile all"],
  theft: ["gain control"],
  "tap-untap": ["untap"],
  "creature-tokens": ["token"],
  "token-copy": ["copy"],
  cantrip: ["draw a card"],
  modal: ["choose one", "choose two"],
  "x-spell": ["{x}"],
  "copy-spell": ["copy"],
  "copy-creature": ["copy"],
  "copy-permanent": ["copy"],
  fog: ["prevent"],
  tax: ["cost"],
  "gy-hate": ["graveyard"],
  tribal: ["creature type"],
  "extra-lands": ["additional land"],
  "extra-turn": ["extra turn"],
  topdeck: ["top of", "top card"],
  "top-set": ["on top", "top or bottom", "any order"],
  dig: ["cards of your library", "cards from the top"],
  "big-power": ["power"],
  "tap-ability": ["{t}"],
  "mana-doubler": ["for mana"],
  "artifact-dies": ["graveyard from the battlefield", "leaves the battlefield"],
  "opp-graveyard": ["graveyard"],
  "hits-everyone": ["to each"],
  "any-type": ["creature type", "chosen type"],
  "self-untap": ["untap"],
  "ability-cheaper": ["less to activate"],
  recall: ["owner's hand"],
  "keeps-board": ["indestructible", "phase out"],
  "gives-away": ["gains control"],
  "combat-start": ["beginning of combat", "beginning of each combat"],
  "big-hit": ["damage to", "damage divided"],
  "deadly-cost": ["lose the game", "any amount of life"],
  "counter-off": ["counter"],
  "bad-counters": ["counter", "cumulative upkeep", "vanishing", "persist"],
  "damage-proof": ["prevent"],
  "hits-again": ["damage to"],
  "attack-again": ["additional time"],
  "empty-library": ["library"],
  "bottom-library": ["bottom"],
  "hand-size": ["hand size"],
  hellbent: ["no cards in hand"],
  "discard-matters": ["discard"],
  plus1: ["+1/+1"],
  minus1: ["-1/-1"],
  energy: ["{e}"],
  tutor: ["search your library"],
  fight: ["fight"],
  "land-destruction": ["land"],
  domain: ["basic land type"],
  "lifelink-matter": ["life total", "or more life"],
  "low-life": ["lose life", "lost life", "less life", "life total"],
};

function splitReminders(line: string, start: number): {
  rule: string;
  reminders: { text: string; index: number }[];
  next: number;
} {
  const reminders: { text: string; index: number }[] = [];
  let next = start + 1;
  const rule = line
    .replace(/\(([^()]*)\)/g, (_, inner: string) => {
      const text = inner.trim();
      if (text) reminders.push({ text, index: next++ });
      return " ";
    })
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .trim();
  return { rule, reminders, next };
}

export function oracleLines(text: string): OracleLine[] {
  const lines: OracleLine[] = [];
  let index = 0;
  for (const raw of text.split(/\n+/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("//")) {
      lines.push({ kind: "face", text: line.replace(/^\/\/\s*/, "") });
      continue;
    }
    const split = splitReminders(line, index);
    index = split.next;
    lines.push({
      kind: "rule",
      text: split.rule,
      source: line,
      index: split.next - split.reminders.length - 1,
      reminders: split.reminders,
    });
  }
  return lines;
}

function nameNeedles(name: string): string[] {
  const out: string[] = [];
  for (const segment of name.toLowerCase().split("/")) {
    const phrase = segment.trim();
    if (phrase.length >= 4 && !STOP.has(phrase)) out.push(phrase);
    for (const word of phrase.split(/[^a-z0-9+]+/)) {
      if (word.length >= 4 && !STOP.has(word)) out.push(word);
    }
  }
  return out;
}

function matches(haystack: string, needle: string): boolean {
  const n = needle.trim().toLowerCase();
  if (!n) return false;
  if (/[^a-z0-9\s]/.test(n)) return haystack.toLowerCase().includes(n);
  const body = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9])${body}s?(?:$|[^a-z0-9])`, "i").test(haystack);
}

function searchable(text: string): { text: string; index: number }[] {
  const out: { text: string; index: number }[] = [];
  for (const line of oracleLines(text)) {
    if (line.kind !== "rule") continue;
    if (line.text) out.push({ text: line.text, index: line.index });
    out.push(...line.reminders);
  }
  return out;
}

export function quoteForMechanic(
  text: string,
  mechanic: { id: string; name: string }
): OracleQuote | null {
  const parts = searchable(text);
  if (parts.length === 0) return null;
  const needles = [...new Set([...nameNeedles(mechanic.name), ...(ALIASES[mechanic.id] ?? [])])];
  if (needles.length === 0) return null;

  let best: OracleQuote | null = null;
  let bestScore = 0;
  for (const part of parts) {
    let score = 0;
    for (const needle of needles) {
      if (matches(part.text, needle)) score += Math.min(12, Math.max(4, needle.length));
    }
    if (score === 0) continue;
    if (
      score > bestScore ||
      (score === bestScore && best != null && part.text.length < best.text.length)
    ) {
      bestScore = score;
      best = part;
    }
  }
  return best;
}
