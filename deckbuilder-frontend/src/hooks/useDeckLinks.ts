import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { fitsColorIdentity } from "../lib/cards/cardSort";
import { getPreferredPrintsByOracle } from "../lib/catalog/db";
import type { ComboCard, ComboKind } from "../lib/combos";
import {
  applyDraft, draftOf, hasCard, linkCounts, linksForDeck, newDraft, partnersOf, toggleInDraft, type LinkDraft,
} from "../lib/links";
import { comboStore, useCombos } from "../services/comboStore";
import type { DeckCard } from "../types/deck";
import { scryfallCdnImage } from "../utils/scryfall";

export function linkCardOf(card: DeckCard): ComboCard {
  return {
    id: card.scryfall_id,
    oracle_id: card.oracle_id,
    scryfall_id: card.scryfall_id,
    name: card.name,
    type_line: card.type_line,
    image: scryfallCdnImage(card.scryfall_id),
  };
}

/** The person's links as they meet one deck, and the link being made or looked at on its page. */
export function useDeckLinks(userId: string | null, cards: DeckCard[], commanderIdentity: string[]) {
  const store = comboStore(userId);
  const { combos, loaded, error } = useCombos(userId);
  const [draft, setDraft] = useState<LinkDraft | null>(null);
  const [focus, setFocus] = useState<{ oracle: string; name: string } | null>(null);
  const [colors, setColors] = useState<Record<string, string[] | null>>({});

  useEffect(() => {
    if (userId) store.refresh();
  }, [store, userId]);

  const inDeck = useMemo(() => new Set(cards.map((card) => card.oracle_id.toLowerCase())), [cards]);
  const touching = useMemo(() => linksForDeck(combos, inDeck), [combos, inDeck]);

  // Colors only matter for cards the deck would still have to take in.
  const missing = useMemo(
    () =>
      [...new Set(touching.flatMap((link) => link.parts.filter((part) => !part.filled).flatMap((part) => part.cards.map((item) => item.card.oracle_id.toLowerCase()))))]
        .sort()
        .join(","),
    [touching]
  );
  useEffect(() => {
    if (!missing) return;
    let gone = false;
    void getPreferredPrintsByOracle(missing.split(","))
      .then((prints) => {
        if (!gone) setColors(Object.fromEntries([...prints].map(([oracle, card]) => [oracle, card.color_identity ?? []])));
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [missing]);

  const fits = useCallback(
    (card: ComboCard) => {
      const identity = colors[card.oracle_id.toLowerCase()];
      return !commanderIdentity.length || identity == null || fitsColorIdentity(identity, commanderIdentity);
    },
    [colors, commanderIdentity]
  );
  const links = useMemo(() => linksForDeck(combos, inDeck, fits), [combos, inDeck, fits]);

  // Links that can't happen here would light cards for no reason.
  const near = useMemo(() => links.map((link) => link.combo), [links]);
  const counts = useMemo(() => linkCounts(near), [near]);
  const partners = useMemo(() => (focus && !draft ? partnersOf(near, focus.oracle) : null), [near, focus, draft]);

  const change = useCallback((next: (draft: LinkDraft) => LinkDraft) => setDraft((now) => now && next(now)), []);

  function start(card?: DeckCard) {
    setDraft((now) => (now && card ? toggleInDraft(now, linkCardOf(card)) : newDraft(card ? [linkCardOf(card)] : [])));
  }

  function save() {
    if (!draft) return;
    const current = combos.find((combo) => combo.id === draft.editing);
    if (current) store.update(current.id, (now) => applyDraft(draft, now));
    // Also when the link was deleted on another device meanwhile: the work here is kept as a new one.
    else store.add(applyDraft(draft));
    const shown = draft.parts.flatMap((part) => part.cards).find((card) => inDeck.has(card.oracle_id.toLowerCase()));
    setFocus(shown ? { oracle: shown.oracle_id.toLowerCase(), name: shown.name } : null);
    setDraft(null);
  }

  return {
    combos, loaded, error, links, fits, counts, partners, draft,
    focus: draft ? null : focus,
    focused: focus && !draft ? links.filter((link) => hasCard(link.combo, focus.oracle)) : [],
    look: (card: DeckCard) => {
      const oracle = card.oracle_id.toLowerCase();
      setFocus((now) => (now?.oracle === oracle ? null : { oracle, name: card.name }));
    },
    clear: () => setFocus(null),
    start,
    edit: (id: string) => {
      const combo = combos.find((item) => item.id === id);
      if (combo) setDraft(draftOf(combo));
    },
    change,
    pick: (card: DeckCard) => change((now) => toggleInDraft(now, linkCardOf(card))),
    save,
    close: () => setDraft(null),
  };
}

export type DeckLinks = ReturnType<typeof useDeckLinks>;

/** What a card in the deck needs to show its links. Null where links are not offered. */
export type CardLinks = {
  counts: ReadonlyMap<string, number>;
  /** Oracle ids lit up, and by which kind: the partners of a picked card, or the cards in the link being made. */
  lit: ReadonlyMap<string, ComboKind | "self"> | null;
  /** While a link is being made, a tap on a card puts it in. */
  picking: boolean;
  onLinks: (card: DeckCard) => void;
  onPick: (card: DeckCard) => void;
};

export const CardLinksContext = createContext<CardLinks | null>(null);

/** One card's part in it, with the attributes that light or dim its row or picture. */
export function useCardLinks() {
  const links = useContext(CardLinksContext);
  return {
    links,
    mark: (card: DeckCard) => {
      if (!links?.lit) return undefined;
      return links.lit.get(card.oracle_id.toLowerCase()) ?? (links.picking ? undefined : "none");
    },
  };
}
