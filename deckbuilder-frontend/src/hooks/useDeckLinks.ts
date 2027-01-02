import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { fitsColorIdentity } from "../lib/cards/cardSort";
import { getPreferredPrintsByOracle } from "../lib/catalog/db";
import { newColumn, type ComboCard, type ComboLock } from "../lib/combos";
import {
  addToDraft, applyDraft, draftOf, linkCounts, linksForDeck, newDraft, toggleInDraft, type LinkDraft,
} from "../lib/links";
import { foundIn, type FoundCombo } from "../lib/confirmed";
import { joinTheme, type Suggestion } from "../lib/suggest";
import type { WebFocus } from "../lib/web/view";
import { comboStore, useCombos } from "../services/comboStore";
import type { DeckCard } from "../types/deck";
import { linkCardOf } from "../utils/linkCard";
import { useConfirmedCombos } from "./useConfirmedCombos";
import { useDeckSuggestions } from "./useDeckSuggestions";

/** The person's links as they meet one deck, and the link being made or looked at on its page. */
export function useDeckLinks(userId: string | null, cards: DeckCard[], commanderIdentity: string[], suggest: { deckId: string | null; open: boolean }) {
  const store = comboStore(userId);
  const { combos, loaded, error } = useCombos(userId);
  const [draft, setDraft] = useState<LinkDraft | null>(null);
  /** The suggestion the draft was started from. */
  const [origin, setOrigin] = useState<Suggestion | null>(null);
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
  const suggestions = useDeckSuggestions(userId, suggest.deckId, cards, combos, suggest.open && Boolean(userId) && (loaded || Boolean(error)));
  const played = useMemo(() => cards.filter((card) => card.board === "main" || card.board === "commander"), [cards]);
  const deckCards = useMemo(() => played.map(linkCardOf), [played]);
  const idsOn = (board: string) => played.filter((card) => card.board === board).map((card) => card.oracle_id.toLowerCase());
  const { list: confirmed, ...check } = useConfirmedCombos(idsOn("main"), idsOn("commander"), suggest.open && Boolean(userId));
  // The person's own come first, so one they saved isn't shown twice while their list is still loading.
  const found = useMemo(() => (loaded || error ? foundIn(confirmed, deckCards, combos) : []), [confirmed, deckCards, combos, loaded, error]);
  const shown = useMemo(() => [...near, ...found.map((item) => item.combo), ...suggestions.list.map((item) => item.combo)], [near, found, suggestions.list]);
  const counts = useMemo(() => linkCounts(near), [near]);

  const change = useCallback((next: (draft: LinkDraft) => LinkDraft) => setDraft((now) => now && next(now)), []);

  /** Puts cards in the link being made, or in a new one. */
  function start(cards: ComboCard[] = []) {
    if (!cards.length) setOrigin(null);
    setDraft((now) => (now && cards.length ? cards.reduce(addToDraft, now) : newDraft(cards)));
  }

  function save() {
    if (!draft) return;
    const current = combos.find((combo) => combo.id === draft.editing);
    const made = applyDraft(draft, current);
    if (current) store.update(current.id, (now) => applyDraft(draft, now));
    // Also when the link was deleted on another device meanwhile: the work here is kept as a new one.
    else store.add(made);
    if (origin) suggestions.kept(origin, made);
    setFocus({ link: made.id });
    close();
  }

  function close() {
    setDraft(null);
    setOrigin(null);
  }

  /** The suggestion as a link of the person's own, still to be saved. Cards of a theme they kept before join that link. */
  const draftFrom = ({ combo, into }: Suggestion): LinkDraft => {
    if (into) return draftOf(joinTheme(into, combo));
    const draft = draftOf(combo);
    return { ...draft, editing: null, parts: draft.parts.map((part) => ({ ...part, id: newColumn().id })) };
  };

  function keep(suggestion: Suggestion) {
    const { into } = suggestion;
    if (into) {
      store.update(into.id, (now) => joinTheme(now, suggestion.combo));
      setFocus({ link: into.id });
    } else {
      const made = applyDraft(draftFrom(suggestion));
      store.add(made);
      setFocus({ link: made.id });
    }
    suggestions.kept(suggestion);
  }

  /** Keeps a confirmed combo as one of the person's own. */
  function saveFound({ combo }: FoundCombo) {
    const id = `cmb-${crypto.randomUUID()}`;
    store.add({ ...combo, id, columns: combo.columns.map((column) => ({ ...column, id: newColumn().id })), updated_at: new Date().toISOString() });
    setFocus({ link: id });
  }

  const pick = useCallback((card: DeckCard) => change((now) => toggleInDraft(now, linkCardOf(card))), [change]);

  return {
    combos, loaded, error, inDeck, deckCards, links, shown, suggestions, found, confirmed, check, saveFound, fits, counts, draft, focus,
    look: setFocus,
    start,
    edit: (id: string) => {
      const combo = combos.find((item) => item.id === id);
      if (combo) setDraft(draftOf(combo));
      setOrigin(null);
    },
    keep,
    /** Opens a suggestion in the link maker, to change it before it is saved. */
    adjust: (suggestion: Suggestion) => {
      setDraft(draftFrom(suggestion));
      setOrigin(suggestion);
    },
    hide: (suggestion: Suggestion) => {
      setFocus(null);
      return suggestions.hide(suggestion);
    },
    /** Makes a suggestion the person's own with a change to it, and returns the way back. */
    adopt: (suggestion: Suggestion, next: (combo: ComboLock) => ComboLock) => {
      const { into } = suggestion;
      const made = next(into ? joinTheme(into, suggestion.combo) : applyDraft(draftFrom(suggestion)));
      store.add(made);
      const back = suggestions.kept(suggestion, made);
      return {
        id: made.id,
        undo: () => {
          if (into) store.add(into);
          else store.remove(made.id);
          back();
        },
      };
    },
    put: (combo: ComboLock) => store.add(combo),
    change,
    pick,
    update: (id: string, next: (combo: ComboLock) => ComboLock) => store.update(id, next),
    remove: (id: string) => store.remove(id),
    save,
    close,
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
