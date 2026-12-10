import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { CardTile, CardTileField } from "../components/CardTile";
import { DeckScrollStage } from "../components/DeckScrollStage";
import { SearchModeSwitch } from "../components/SearchModeSwitch";
import { CardInspectorModal } from "../components/CardInspectorModal";
import { registerSettings } from "../components/SettingsDrawer";
import settingsStyles from "../components/SettingsDrawer.module.css";
import { freshCursor, pullFeed, type FeedCursor, type FeedPick } from "../lib/feed/engine";
import { DEFAULT_FEED, type FeedTune } from "../lib/feed/tune";
import { fetchCardsByOracleIds } from "../lib/scryfallApi";
import { loadFeedSignal, loadFeedTune, readLocalFeed, saveFeedTune, type FeedSignal } from "../services/feedService";
import type { ScryfallCard } from "../types/scryfallCard";
import type { DeckCard } from "../types/deck";
import { renderManaSymbol } from "../utils/symbols";
import styles from "./FeedPage.module.css";

type Shown = FeedPick & { card: ScryfallCard };

const COLORS = ["W", "U", "B", "R", "G", "C"] as const;
const PAGE = 12;
const VIEW_KEY = "deckapp.exploreView";

type ExploreControls = {
  view: "scroll" | "catalog";
  setView: (view: "scroll" | "catalog") => void;
  tune: FeedTune;
  onMix: (mix: number) => void;
  commitMix: () => void;
  toggleColor: (color: string) => void;
  setSkipOwned: (value: boolean) => void;
  setCommander: (value: boolean) => void;
  reset: () => void;
};

let exploreControls: ExploreControls | null = null;
const exploreListeners = new Set<() => void>();

function publishExplore(next: ExploreControls | null) {
  exploreControls = next;
  exploreListeners.forEach((listener) => listener());
}

function subscribeExplore(listener: () => void) {
  exploreListeners.add(listener);
  return () => exploreListeners.delete(listener);
}

function ExploreSettings() {
  const controls = useSyncExternalStore(subscribeExplore, () => exploreControls, () => exploreControls);
  if (!controls) return null;
  const { tune } = controls;
  const synergy = Math.round(tune.mix);
  return (
    <>
      <div className={settingsStyles.field}>
        <div className={settingsStyles.sectionTitle}>Look</div>
        <div className={settingsStyles.seg} role="group" aria-label="Explore layout">
          {(["scroll", "catalog"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className={controls.view === mode ? settingsStyles.segOn : undefined}
              aria-pressed={controls.view === mode}
              onClick={() => controls.setView(mode)}
            >
              {mode === "scroll" ? "Scroll" : "Catalog"}
            </button>
          ))}
        </div>
      </div>
      <div className={settingsStyles.field}>
        <div className={settingsStyles.sectionTitle}>Tune</div>
        <label className={styles.mix}>
          <span>New {100 - synergy}%</span>
          <input
            type="range"
            min={0}
            max={100}
            value={tune.mix}
            onChange={(event) => controls.onMix(Number(event.target.value))}
            onPointerUp={() => controls.commitMix()}
          />
          <span>Synergy {synergy}%</span>
        </label>
        <div className={styles.colors} role="group" aria-label="Color identity">
          {COLORS.map((color) => {
            const on = tune.colors.includes(color);
            return (
              <button
                key={color}
                type="button"
                aria-pressed={on}
                className={on ? styles.colorOn : undefined}
                onClick={() => controls.toggleColor(color)}
              >
                {renderManaSymbol(`{${color}}`, 16)}
              </button>
            );
          })}
        </div>
        <p className={styles.hint}>{tune.colors.length ? "Only cards inside this identity." : "Any color."}</p>
        <label className={styles.check}>
          <input type="checkbox" checked={tune.skipOwned} onChange={(event) => controls.setSkipOwned(event.target.checked)} />
          Skip cards already in my decks
        </label>
        <label className={styles.check}>
          <input type="checkbox" checked={tune.commander} onChange={(event) => controls.setCommander(event.target.checked)} />
          Commander legal only
        </label>
        <button type="button" className={styles.reset} onClick={() => controls.reset()}>
          Reset
        </button>
      </div>
    </>
  );
}

function faceOf(card: ScryfallCard) {
  return card.image_uris?.normal || card.card_faces?.[0]?.image_uris?.normal;
}

function keep(card: ScryfallCard, tune: FeedTune): boolean {
  if (tune.commander && card.legalities?.commander && card.legalities.commander !== "legal") return false;
  if (!tune.colors.length) return true;
  const identity = (card.color_identity ?? []).map((color) => color.toUpperCase());
  if (!identity.length) return tune.colors.includes("C");
  return identity.every((color) => tune.colors.includes(color));
}

export function FeedPage({ embedded = false }: { embedded?: boolean }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tune, setTune] = useState<FeedTune>(() => readLocalFeed());
  const [items, setItems] = useState<Shown[]>([]);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState("");
  const [openCard, setOpenCard] = useState<ScryfallCard | null>(null);
  const [view, setView] = useState<"scroll" | "catalog">(() => {
    try {
      return localStorage.getItem(VIEW_KEY) === "catalog" ? "catalog" : "scroll";
    } catch {
      return "scroll";
    }
  });
  const signal = useRef<FeedSignal>({ owned: new Set(), known: new Map() });
  const cursor = useRef<FeedCursor>(freshCursor());
  const busy = useRef(false);
  const finished = useRef(false);
  const ready = useRef(false);
  const gen = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const tuneRef = useRef(tune);
  tuneRef.current = tune;

  const more = useCallback(async () => {
    if (busy.current || !ready.current || finished.current) return;
    const generation = gen.current;
    busy.current = true;
    setLoading(true);
    const { picks, thin } = await pullFeed(tuneRef.current, signal.current, cursor.current, PAGE);
    if (generation !== gen.current) {
      busy.current = false;
      return;
    }
    const { cards } = picks.length ? await fetchCardsByOracleIds(picks.map((pick) => pick.oracleId)) : { cards: [] };
    if (generation !== gen.current) {
      busy.current = false;
      return;
    }
    const byOracle = new Map(cards.map((card) => [(card.oracle_id || "").toLowerCase(), card]));
    const next = picks.flatMap((pick) => {
      const card = byOracle.get(pick.oracleId);
      if (!card || !keep(card, tuneRef.current)) return [];
      return [{ ...pick, card }];
    });
    setItems((current) => {
      const seen = new Set(current.map((item) => item.oracleId));
      return [...current, ...next.filter((item) => !seen.has(item.oracleId))];
    });
    if (!picks.length || (thin && !next.length)) {
      finished.current = true;
      setNote("That’s the end of this mix. Tune it, or check back as more marks are saved.");
    }
    setLoading(false);
    busy.current = false;
  }, []);

  const restart = useCallback(() => {
    gen.current += 1;
    busy.current = false;
    finished.current = false;
    cursor.current = freshCursor();
    setItems([]);
    void more();
  }, [more]);

  useEffect(() => {
    let cancel = false;
    setItems([]);
    setNote("");
    setLoading(true);
    cursor.current = freshCursor();
    void (async () => {
      const stored = await loadFeedTune(user?.id ?? null);
      if (cancel) return;
      setTune(stored);
      tuneRef.current = stored;
      signal.current = await loadFeedSignal(user?.id ?? null);
      if (cancel) return;
      ready.current = true;
      if (!user) setNote("Sign in and the feed will lean on the mechanics in your decks.");
      restart();
    })();
    return () => {
      cancel = true;
      ready.current = false;
    };
  }, [user, restart]);

  useEffect(() => {
    const node = end.current;
    if (!node) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void more();
    }, { rootMargin: "600px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [more]);

  function update(next: FeedTune) {
    setTune(next);
    tuneRef.current = next;
    void saveFeedTune(user?.id ?? null, next);
    setNote(user ? "" : "Sign in and the feed will lean on the mechanics in your decks.");
    restart();
  }

  const synergy = Math.round(tune.mix);
  const fresh = 100 - synergy;
  const deckCards = useMemo<DeckCard[]>(
    () =>
      items.map((item, index) => ({
        id: item.card.id,
        deck_id: "",
        oracle_id: item.card.oracle_id || item.card.id,
        scryfall_id: item.card.id,
        name: item.card.name,
        type_line: item.card.type_line || "",
        mana_cost: item.card.mana_cost ?? null,
        cmc: item.card.cmc ?? null,
        quantity: 1,
        board: "main",
        sort_order: index,
        notes: item.note,
        color_identity: item.card.color_identity ?? null,
        created_at: "",
        updated_at: "",
      })),
    [items]
  );
  const nearEnd = useCallback(() => {
    void more();
  }, [more]);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      /* ignore quota */
    }
  }, [view]);

  useEffect(() => {
    publishExplore({
      view,
      setView,
      tune,
      onMix: (mix) => {
        const next = { ...tuneRef.current, mix };
        tuneRef.current = next;
        setTune(next);
      },
      commitMix: () => {
        void saveFeedTune(user?.id ?? null, tuneRef.current);
        restart();
      },
      toggleColor: (color) => {
        const current = tuneRef.current;
        const colors = current.colors.includes(color)
          ? current.colors.filter((item) => item !== color)
          : [...current.colors, color];
        update({ ...current, colors });
      },
      setSkipOwned: (value) => update({ ...tuneRef.current, skipOwned: value }),
      setCommander: (value) => update({ ...tuneRef.current, commander: value }),
      reset: () => update({ ...DEFAULT_FEED }),
    });
  });

  useEffect(() => {
    return registerSettings((pathname) => {
      const explore = pathname.startsWith("/feed") || (pathname === "/search" && window.location.search.includes("mode=explore"));
      if (!explore) return null;
      return { title: "Explore", content: <ExploreSettings /> };
    });
  }, []);

  useEffect(() => () => publishExplore(null), []);

  return (
    <div className={embedded ? styles.embedded : styles.page}>
      {embedded ? null : (
      <header className={styles.header}>
        <div>
          <h1>Explore</h1>
          <p>{fresh}% new mechanics · {synergy}% synergies from your decks</p>
        </div>
        <SearchModeSwitch mode="explore" />
      </header>
      )}
      {note && <p className={styles.note}>{note}</p>}
      {view === "scroll" && deckCards.length > 0 ? (
        <DeckScrollStage
          cards={deckCards}
          startId={deckCards[0].id}
          textMode={false}
          isOwner={false}
          tags={[]}
          jump="info"
          jumpToken={0}
          imageFor={(card) => {
            const match = items.find((item) => item.card.id === card.id)?.card;
            return match ? faceOf(match) : undefined;
          }}
          onClose={() => navigate(-1)}
          onQty={() => undefined}
          onBoard={() => undefined}
          onRemove={() => undefined}
          onToggleTag={() => undefined}
          onCreateTag={async () => null}
          labelFor={(card) => card.notes || "Explore"}
          onNearEnd={nearEnd}
          dock
        />
      ) : view === "catalog" ? (
      <CardTileField>
        <ul className={styles.grid}>
          {items.map((item) => (
            <li key={item.oracleId}>
              <CardTile
                face={{
                  name: item.card.name,
                  imageUrl: faceOf(item.card),
                  scryfallId: item.card.id,
                  oracleId: item.card.oracle_id,
                }}
                onOpen={() => setOpenCard(item.card)}
              />
              <p className={item.reason === "new" ? styles.reasonNew : styles.reason}>{item.note}</p>
            </li>
          ))}
        </ul>
      </CardTileField>
      ) : null}
      <div ref={end} className={styles.end}>{loading ? "Looking…" : ""}</div>
      {openCard && (
        <CardInspectorModal
          scryfallId={openCard.id}
          name={openCard.name}
          imageUrl={faceOf(openCard)}
          onClose={() => setOpenCard(null)}
        />
      )}
    </div>
  );
}
