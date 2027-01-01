export type ComboCard = {
  id: string;
  oracle_id: string;
  scryfall_id: string;
  name: string;
  type_line: string;
  image?: string;
};

export type ComboColumn = {
  id: string;
  /** What these cards do in the combo, such as "Untapper". */
  label: string;
  /** How they do it, in the person's own words. */
  note?: string;
  face: number;
  cards: ComboCard[];
  /** Cards here that are only enough together, by oracle id: "this one, or these two". The rest each do alone. */
  together?: string[][];
};

export type ComboLink = {
  a: string;
  b: string;
};

/**
 * A synergy is a link where one card benefits from another. A combo is a synergy that also ends in a
 * win, or in as much of something as you want, every time and without luck. So every combo is a
 * synergy, and "synergy" here marks the ones that are no more than that.
 */
export type ComboKind = "combo" | "synergy";

/** What makes a link a combo: it wins, or it goes on for as long as you want. */
export type ComboOutcome = "win" | "repeat";

export type ComboLock = {
  id: string;
  /** What happens, such as "Infinite mana". */
  name: string;
  /** Missing on anything saved before synergies existed, which were all combos. */
  kind?: ComboKind;
  /** Only on combos. Missing on ones saved before it was asked for. */
  outcome?: ComboOutcome;
  /** What else a combo gives, beside its name. */
  payoffs?: string[];
  /** How it works, one step a line: the person's words, or the listed combo's if they took those. */
  steps?: string;
  /** Where the steps came from when they aren't the person's own. */
  stepsFrom?: { id: string; url: string; /** They changed the words since. The source still gets its credit. */ edited?: boolean };
  /** Their own words from before they took the listed ones, so they can go back. */
  stepsBefore?: string;
  /** The listed combo whose wording they turned down. */
  stepsKept?: string;
  columns: ComboColumn[];
  /** Cross-column pairs. Missing means every pair is linked. */
  links?: ComboLink[];
  /** Mechanics it causes (feeds) and benefits from (gains), by id. Missing means nobody has said. */
  feeds?: string[];
  gains?: string[];
  updated_at: string;
};

/** What can fill a part. Any one of these is enough, and every card in it is needed. */
export function choicesOf(part: Pick<ComboColumn, "cards" | "together">): ComboCard[][] {
  const groups = (part.together ?? []).map((ids) => new Set(ids.map((id) => id.toLowerCase())));
  const groupOf = (card: ComboCard) => groups.find((ids) => ids.has(card.oracle_id.toLowerCase()));
  return part.cards.flatMap((card, i) => {
    const group = groupOf(card);
    if (!group) return [[card]];
    return part.cards.findIndex((other) => groupOf(other) === group) === i ? [part.cards.filter((other) => groupOf(other) === group)] : [];
  });
}

export function pairKey(first: string, second: string): string {
  const a = first.toLowerCase();
  const b = second.toLowerCase();
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function normalizeLink(a: string, b: string): ComboLink {
  return a < b ? { a, b } : { a: b, b: a };
}

export function defaultLinks(combo: ComboLock): ComboLink[] {
  const out: ComboLink[] = [];
  const seen = new Set<string>();
  const cols = combo.columns;
  for (let i = 0; i < cols.length; i++) {
    for (let j = i + 1; j < cols.length; j++) {
      for (const a of cols[i].cards) {
        for (const b of cols[j].cards) {
          const link = normalizeLink(a.oracle_id, b.oracle_id);
          const k = pairKey(link.a, link.b);
          if (seen.has(k) || link.a === link.b) continue;
          seen.add(k);
          out.push(link);
        }
      }
    }
  }
  return out;
}

export function resolvedLinks(combo: ComboLock): ComboLink[] {
  return combo.links ?? defaultLinks(combo);
}

export function isLinked(combo: ComboLock, a: string, b: string): boolean {
  if (a === b) return true;
  const k = pairKey(a, b);
  return resolvedLinks(combo).some((l) => pairKey(l.a, l.b) === k);
}

export function toggleLink(combo: ComboLock, a: string, b: string): ComboLock {
  const links = resolvedLinks(combo);
  const k = pairKey(a, b);
  const has = links.some((l) => pairKey(l.a, l.b) === k);
  return {
    ...combo,
    links: has
      ? links.filter((l) => pairKey(l.a, l.b) !== k)
      : [...links, normalizeLink(a, b)],
  };
}

export function linksForNewCard(combo: ComboLock, oracleId: string, colId: string): ComboLink[] {
  const base = resolvedLinks(combo);
  const seen = new Set(base.map((l) => pairKey(l.a, l.b)));
  const extra: ComboLink[] = [];
  for (const col of combo.columns) {
    if (col.id === colId) continue;
    for (const c of col.cards) {
      if (c.oracle_id === oracleId) continue;
      const k = pairKey(oracleId, c.oracle_id);
      if (seen.has(k)) continue;
      seen.add(k);
      extra.push(normalizeLink(oracleId, c.oracle_id));
    }
  }
  return [...base, ...extra];
}

export function pruneLinks(combo: ComboLock): ComboLock {
  const live = new Set(
    combo.columns.flatMap((c) => c.cards.map((x) => x.oracle_id.toLowerCase()))
  );
  const links = resolvedLinks(combo).filter(
    (l) => live.has(l.a.toLowerCase()) && live.has(l.b.toLowerCase())
  );
  return { ...combo, links };
}

/** A card as the card service sends it, in the shape combos keep. */
export function comboCardFrom(card: {
  id: string;
  oracle_id?: string;
  name: string;
  type_line?: string;
  image_uris?: { normal?: string; small?: string } | null;
  card_faces?: { image_uris?: { normal?: string; small?: string } | null }[] | null;
}): ComboCard {
  return {
    id: card.id,
    oracle_id: card.oracle_id || card.id,
    scryfall_id: card.id,
    name: card.name,
    type_line: card.type_line || "",
    image:
      card.image_uris?.normal ||
      card.image_uris?.small ||
      card.card_faces?.[0]?.image_uris?.normal ||
      card.card_faces?.[0]?.image_uris?.small,
  };
}

const PREFIX = "deckapp.combos.";

function key(userId: string | null): string {
  return PREFIX + (userId ?? "anon");
}

export function newColumn(label = ""): ComboColumn {
  return {
    id: `col-${crypto.randomUUID()}`,
    label,
    face: 0,
    cards: [],
  };
}

export function newCombo(name = "New combo"): ComboLock {
  return {
    id: `cmb-${crypto.randomUUID()}`,
    name,
    columns: [newColumn("Piece A"), newColumn("Piece B")],
    updated_at: new Date().toISOString(),
  };
}

/** A saved list from this browser or the account. Anything that is not a combo is skipped. */
export function readComboList(value: unknown): ComboLock[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is ComboLock => Boolean(item) && typeof item === "object" && typeof (item as ComboLock).id === "string")
    .map((combo) => ({
      ...combo,
      name: combo.name ?? "",
      columns: Array.isArray(combo.columns) ? combo.columns.map((column) => ({ ...column, cards: column.cards ?? [] })) : [],
    }));
}

export function loadCombos(userId: string | null): ComboLock[] {
  try {
    const raw = localStorage.getItem(key(userId));
    return raw ? readComboList(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function saveCombos(userId: string | null, combos: ComboLock[]): void {
  try {
    localStorage.setItem(key(userId), JSON.stringify(combos));
  } catch {
    /* ignore quota */
  }
}
