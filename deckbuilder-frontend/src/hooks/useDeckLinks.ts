import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { fitsColorIdentity } from "../lib/cards/cardSort";
import { getPreferredPrintsByOracle } from "../lib/catalog/db";
import type { ComboCard, ComboLock } from "../lib/combos";
import {
  addToDraft, applyDraft, draftOf, linkCounts, linksForDeck, newDraft, toggleInDraft, type LinkDraft,
} from "../lib/links";
import type { WebFocus } from "../lib/web/view";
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
  const [focus, setFocus] = useState<WebFocus>(null);
  const [colors, setColors] = useState<Record<string, string[] | null>>({});

  useEffect(() => {
    if (userId) store.refresh();
  }, [store, userId]);

  const inDeck = useMemo(() => new Set(cards.map((card) => card.oracle_id.toLowerCase())), [cards]);
  const touching = useMemo(() => linksForDeck(combos, inDeck), [combos, inDeck]);

  // Colors only matter for cards the deck would still have to take in.
  const missing = useMemo(
    () =>
      [...new Set(touching.flatMap((link) => link.parts.flatMap((part) => part.cards.filter((item) => !item.inDeck && (item.helps || !part.filled)).map((item) => item.card.oracle_id.toLowerCase()))))]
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

  const near = useMemo(() => links.map((link) => link.combo), [links]);
  const counts = useMemo(() => linkCounts(near), [near]);

  const change = useCallback((next: (draft: LinkDraft) => LinkDraft) => setDraft((now) => now && next(now)), []);

  /** Puts cards in the link being made, or in a new one. */
  function start(cards: ComboCard[] = []) {
    setDraft((now) => (now && cards.length ? cards.reduce(addToDraft, now) : newDraft(cards)));
  }

  function save() {
    if (!draft) return;
    const current = combos.find((combo) => combo.id === draft.editing);
    const made = applyDraft(draft, current);
    if (current) store.update(current.id, (now) => applyDraft(draft, now));
    // Also when the link was deleted on another device meanwhile: the work here is kept as a new one.
    else store.add(made);
    setFocus({ link: made.id });
    setDraft(null);
  }

  const pick = useCallback((card: DeckCard) => change((now) => toggleInDraft(now, linkCardOf(card))), [change]);

  return {
    combos, loaded, error, inDeck, links, near, fits, counts, draft, focus,
    look: setFocus,
    start,
    edit: (id: string) => {
      const combo = combos.find((item) => item.id === id);
      if (combo) setDraft(draftOf(combo));
    },
    change,
    pick,
    update: (id: string, next: (combo: ComboLock) => ComboLock) => store.update(id, next),
    remove: (id: string) => store.remove(id),
    save,
    close: () => setDraft(null),
  };
}

export type DeckLinks = ReturnType<typeof useDeckLinks>;

/** While a link is being made, a tap on a card in the deck puts it in. Null the rest of the time. */
export type LinkPicking = { picked: ReadonlySet<string>; onPick: (card: DeckCard) => void };

export const LinkPickingContext = createContext<LinkPicking | null>(null);

/** One card's part in it, with the attribute that marks its row or picture. */
export function useLinkPicking() {
  const picking = useContext(LinkPickingContext);
  return {
    onPick: picking?.onPick,
    mark: (card: DeckCard) => (picking?.picked.has(card.oracle_id.toLowerCase()) ? "in" : undefined),
  };
}
