/**
 * Says which combos a set of cards holds, by asking Commander Spellbook.
 *
 * It confirms and never recommends. Their answer also lists combos the deck is one card short of. Those
 * stop here: only a combo whose every card was asked about leaves this file.
 *
 * Terms (https://commanderspellbook.com/terms/): credit them with a link, cache, and ask only when a
 * person does. They call 80 requests a minute safe. This stays under 40.
 */

const PAGE = 1_000;
/** One answer also counts combos the deck is a card short of, so a deck full of combo pieces takes a few pages. */
const MOST_PAGES = 5;
const SOURCE = `https://backend.commanderspellbook.com/find-my-combos?limit=${PAGE}`;
const HEADERS = {
  "User-Agent": "DeckApp/1.0 (https://github.com/VicariousX/DeckApp; deck builder)",
  "Content-Type": "application/json",
  Accept: "application/json",
};

export type ConfirmedCombo = {
  id: string;
  /** Oracle ids. */
  cards: string[];
  /** What it gives, the part people care about most first. */
  makes: string[];
  outcome: "win" | "repeat";
  /** One step a line. */
  steps: string;
  /** What has to be true before it starts. */
  before: string;
  mana: string;
  /** Parts that any fitting card can play, such as "Sacrifice outlet". The deck has one for each. */
  also: string[];
  url: string;
};

type Answer = { status: number; data: { combos: ConfirmedCombo[]; /** False when there was more to read, so a combo missing here can still be listed. */ complete: boolean } | { error: string } };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MOST_CARDS = 400;
const MOST_COMMANDERS = 4;

const GAP = 1_500;
const PAUSE = 60_000;
/** More than this in line means the answer would come too late to be of use. */
const LONGEST_LINE = 8;
let last = 0;
let waiting = 0;
let pausedUntil = 0;
let line: Promise<unknown> = Promise.resolve();

const KEEP = 24 * 60 * 60_000;
const MOST_KEPT = 300;
const kept = new Map<string, { answer: Answer; until: number }>();
const asking = new Map<string, Promise<Answer>>();

const WINS = /\bwins? the game|\bloses? the game/i;
const REPEATS = /^infinite\b/i;
const FIRST = [WINS, /mana$/i, /damage|lifeloss|mill/i, /turns/i, /draw/i, /tokens|combat/i, /lifegain$/i, REPEATS];
const rank = (name: string) => FIRST.findIndex((kind) => kind.test(name));

type Variant = {
  id: string;
  uses: { card: { oracleId: string | null } }[];
  requires: { template: { name: string } }[];
  produces: { feature: { name: string } }[];
  description?: string;
  easyPrerequisites?: string;
  notablePrerequisites?: string;
  manaNeeded?: string;
};

/** Null for one that needs a card that wasn't asked about, or that neither wins nor repeats. */
export function readCombo(variant: Variant, asked: ReadonlySet<string>): ConfirmedCombo | null {
  const cards = variant.uses.map((use) => use.card.oracleId?.toLowerCase() ?? "");
  if (!cards.length || !cards.every((id) => asked.has(id))) return null;
  const makes = variant.produces
    .map((item) => item.feature.name)
    .filter((name) => WINS.test(name) || REPEATS.test(name))
    .sort((a, b) => rank(a) - rank(b));
  if (!makes.length) return null;
  return {
    id: variant.id,
    cards: [...new Set(cards)],
    makes,
    outcome: makes.some((name) => WINS.test(name)) ? "win" : "repeat",
    steps: variant.description?.trim() ?? "",
    before: [variant.easyPrerequisites, variant.notablePrerequisites].map((text) => text?.trim()).filter(Boolean).join("\n"),
    mana: variant.manaNeeded ?? "",
    also: variant.requires.map((item) => item.template.name),
    url: `https://commanderspellbook.com/combo/${encodeURIComponent(variant.id)}/`,
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const failed: Answer = { status: 502, data: { error: "The combo check could not be reached." } };
const busy = (): Answer => ({ status: 429, data: { error: "The combo check is busy. Try again in a minute." } });

async function ask(main: string[], commanders: string[]): Promise<Answer> {
  const asked = new Set([...main, ...commanders]);
  const combos = new Map<string, ConfirmedCombo>();
  for (let page = 0; page < MOST_PAGES; page += 1) {
    const got = await read(main, commanders, page).catch(() => failed);
    if (!("variants" in got)) {
      if (page === 0) return got;
      break;
    }
    for (const variant of got.variants) {
      const combo = readCombo(variant, asked);
      if (combo) combos.set(combo.id, combo);
    }
    if (!got.more) return { status: 200, data: { combos: [...combos.values()], complete: true } };
  }
  return { status: 200, data: { combos: [...combos.values()], complete: false } };
}

async function read(main: string[], commanders: string[], page: number): Promise<Answer | { variants: Variant[]; more: boolean }> {
  const wait = last + GAP - Date.now();
  if (wait > 0) await sleep(wait);
  if (Date.now() < pausedUntil) return busy();
  last = Date.now();
  const as = (ids: string[]) => ids.map((card) => ({ card, quantity: 1 }));
  const res = await fetch(page ? `${SOURCE}&offset=${page * PAGE}` : SOURCE, {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify({ main: as(main), commanders: as(commanders) }),
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 429) {
    pausedUntil = Date.now() + PAUSE;
    return busy();
  }
  if (!res.ok) return failed;
  const body = (await res.json()) as { next?: string | null; results?: { included?: Variant[] } };
  if (!Array.isArray(body.results?.included)) return failed;
  return { variants: body.results.included, more: Boolean(body.next) };
}

const idsIn = (value: unknown): string[] | null => {
  if (!Array.isArray(value)) return null;
  const ids = [...new Set(value.map((id) => String(id).toLowerCase()))].sort();
  return ids.every((id) => UUID.test(id)) ? ids : null;
};

export async function confirmCombos(cards: unknown, commanders: unknown = []): Promise<Answer> {
  const lead = idsIn(commanders);
  const main = idsIn(cards)?.filter((id) => !lead?.includes(id));
  if (!lead || !main || lead.length > MOST_COMMANDERS || main.length > MOST_CARDS) return { status: 400, data: { error: "Card ids expected" } };
  if (main.length + lead.length < 2) return { status: 200, data: { combos: [], complete: true } };

  const key = `${lead.join()}/${main.join()}`;
  const had = kept.get(key);
  if (had && had.until > Date.now()) return had.answer;
  const already = asking.get(key);
  if (already) return already;
  if (waiting >= LONGEST_LINE) return busy();

  waiting += 1;
  const job = line
    .then(() => ask(main, lead))
    .catch(() => failed)
    .then((answer) => {
      if ("complete" in answer.data && answer.data.complete) {
        kept.delete(key);
        kept.set(key, { answer, until: Date.now() + KEEP });
        if (kept.size > MOST_KEPT) kept.delete(kept.keys().next().value!);
      }
      return answer;
    })
    .finally(() => {
      waiting -= 1;
      asking.delete(key);
    });
  line = job;
  asking.set(key, job);
  return job;
}
