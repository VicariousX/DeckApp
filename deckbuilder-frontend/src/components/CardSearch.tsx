import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";

import styles from "./CardSearch.module.css";
import { useAuth } from "../auth/AuthProvider";
import { fetchAutocomplete, fetchRandomCard } from "../lib/scryfallApi";
import { pushRandomHistory } from "../lib/randomCardHistory";
import { CardInspectorModal } from "./CardInspectorModal";
import { CommanderQueryFlags } from "./search/CommanderQueryFlags";
import type { ScryfallCard } from "../types/scryfallCard";

const GHOST_COUNT = 5;

type GhostSlot = { key: string; card: ScryfallCard | null; busy: boolean };

function freshGhosts(stamp: number): GhostSlot[] {
  return Array.from({ length: GHOST_COUNT }, (_, index) => ({
    key: `ghost-${stamp}-${index}`,
    card: null,
    busy: false,
  }));
}

function faceOf(card: ScryfallCard) {
  return card.image_uris?.normal || card.card_faces?.[0]?.image_uris?.normal;
}

export function CardSearch({
  mode = "standard",
  onSearch,
  compact = false,
  extraQuery,
  inDeck = false,
  commanderIdentity,
  initialQuery = "",
}: {
  mode?: "standard" | "advanced";
  onSearch?: (query: string) => void;
  compact?: boolean;
  /** Appended to the query without showing it in the box. */
  extraQuery?: string;
  /** Deck builder dock: show commander toggles above the input. */
  inDeck?: boolean;
  commanderIdentity?: string;
  initialQuery?: string;
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [inputValue, setInputValue] = useState(initialQuery);
  const [submitted, setSubmitted] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [applyId, setApplyId] = useState(false);
  const [isCommander, setIsCommander] = useState(false);
  const [ghosts, setGhosts] = useState<GhostSlot[]>(() => freshGhosts(0));
  const [opened, setOpened] = useState<ScryfallCard | null>(null);

  const wrapRef = useRef<HTMLDivElement>(null);
  const revealing = useRef(new Set<string>());
  /** The text last searched for. Suggestions for it would only cover its results. */
  const searched = useRef(initialQuery.trim());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!initialQuery) return;
    searched.current = initialQuery.trim();
    setInputValue(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) {
        setSuggestOpen(false);
      }
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = inputValue.trim();
    if (q.length < 2 || q === searched.current) {
      setSuggestions([]);
      setSuggestOpen(false);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setSuggestLoading(true);
      const { names } = await fetchAutocomplete(q);
      setSuggestions(names.slice(0, 12));
      setSuggestLoading(false);
      if (q === searched.current) return;
      setActiveIndex(-1);
      setSuggestOpen(names.length > 0);
    }, 200);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [inputValue]);

  function runSearch(term: string) {
    const t = term.trim();
    const bits: string[] = [];
    if (t) bits.push(t);
    if (extraQuery) bits.push(extraQuery);
    if (inDeck && applyId && commanderIdentity) bits.push(commanderIdentity);
    if (inDeck && isCommander) bits.push("is:commander");
    if (!bits.length) return;
    const full = bits.join(" ");
    searched.current = t;
    setInputValue(t);
    setSubmitted(true);
    setSuggestOpen(false);
    if (onSearch) onSearch(full);
    else navigate(`/search/results?mode=${mode}&q=${encodeURIComponent(full)}&n=30`);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      if (suggestions.length === 0) return;
      e.preventDefault();
      setSuggestOpen(true);
      setActiveIndex((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        runSearch(suggestions[activeIndex]);
      } else {
        runSearch(inputValue);
      }
    } else if (e.key === "Escape") {
      setSuggestOpen(false);
      setActiveIndex(-1);
    }
  }

  async function revealGhost(key: string) {
    if (revealing.current.has(key)) return;
    revealing.current.add(key);
    setGhosts((current) => current.map((slot) => slot.key === key && !slot.card ? { ...slot, busy: true } : slot));
    const seen = new Set(ghosts.filter((slot) => slot.card).map((slot) => slot.card!.id));
    let card: ScryfallCard | null = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const result = await fetchRandomCard();
      card = result.card;
      if (!card || !seen.has(card.id)) break;
    }
    revealing.current.delete(key);
    if (!card) {
      setGhosts((current) => current.map((slot) => slot.key === key ? { ...slot, busy: false } : slot));
      return;
    }
    pushRandomHistory(user?.id, { id: card.id, name: card.name, image: faceOf(card) ?? null });
    setGhosts((current) => {
      const next = current.map((slot) => slot.key === key ? { ...slot, busy: false, card } : slot);
      return next.every((slot) => slot.card) ? [...next, ...freshGhosts(Date.now())] : next;
    });
  }

  return (
    <div className={`${styles.searchContainer}${compact ? ` ${styles.compact}` : ""}`}>
      <div className={styles.searchBar} ref={wrapRef}>
        {inDeck ? (
          <CommanderQueryFlags
            identity={commanderIdentity}
            applyId={applyId}
            isCommander={isCommander}
            onApplyId={setApplyId}
            onIsCommander={setIsCommander}
          />
        ) : null}
        <div className={styles.inputWrap}>
          <input
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={onKeyDown}
            onFocus={() => suggestions.length > 0 && setSuggestOpen(true)}
            placeholder={
              mode === "advanced"
                ? "Advanced search…"
                : "Search for a card…"
            }
            className={styles.searchInput}
            autoComplete="off"
            spellCheck={false}
            role="combobox"
            aria-expanded={suggestOpen}
            aria-autocomplete="list"
            aria-controls="search-suggest-list"
          />
          {suggestLoading && (
            <span className={styles.spinner} aria-hidden />
          )}
          {suggestOpen && suggestions.length > 0 && (
            <ul
              id="search-suggest-list"
              className={styles.suggestList}
              role="listbox"
            >
              {suggestions.map((name, i) => (
                <li
                  key={name}
                  role="option"
                  aria-selected={i === activeIndex}
                >
                  <button
                    type="button"
                    className={
                      i === activeIndex
                        ? `${styles.suggestItem} ${styles.suggestItemActive}`
                        : styles.suggestItem
                    }
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => runSearch(name)}
                  >
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className={styles.searchHint}>
          Type to autocomplete · Enter to search · ↑↓ to navigate
        </p>
      </div>

      {!compact && !submitted && (
        <div className={styles.placeholderRow}>
          {ghosts.map((slot) => (
            <button
              key={slot.key}
              type="button"
              className={slot.card ? `${styles.placeholderCard} ${styles.placeholderLive}` : styles.placeholderCard}
              style={slot.card ? { backgroundImage: `url(${faceOf(slot.card)})` } : undefined}
              aria-label={slot.card ? slot.card.name : "Draw a random card"}
              disabled={slot.busy}
              onClick={() => {
                if (slot.card) setOpened(slot.card);
                else void revealGhost(slot.key);
              }}
            />
          ))}
        </div>
      )}
      {opened && (
        <CardInspectorModal
          scryfallId={opened.id}
          name={opened.name}
          imageUrl={faceOf(opened)}
          onClose={() => setOpened(null)}
        />
      )}
    </div>
  );
}
