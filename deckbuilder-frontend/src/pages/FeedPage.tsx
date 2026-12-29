import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { CardTile, CardTileField } from "../components/CardTile";
import { DeckScrollStage } from "../components/DeckScrollStage";
import { SearchModeSwitch } from "../components/SearchModeSwitch";
import { CardInspectorModal } from "../components/CardInspectorModal";
import { registerSettings } from "../components/SettingsDrawer";
import { PillSwitch } from "../components/PillSwitch";
import type { ScrollArtBridge } from "../components/DeckScrollStage";
import settingsStyles from "../components/SettingsDrawer.module.css";
import { freshCursor, pullFeed, type FeedCursor, type FeedPick } from "../lib/feed/engine";
import { DEFAULT_FEED, effectiveWeights, type FeedTune } from "../lib/feed/tune";
import { MECHANICS, MECHANIC_FAMILIES, mechanicById } from "../lib/mechanics/catalog";
import { fetchCardsByOracleIds } from "../lib/scryfallApi";
import { coolingIds, loadFeedBundle, loadFeedSignal, mixKey, noteMixCard, readLocalBundle, releaseOldest, saveFeedBundle, type ExploreHistoryEntry, type ExploreProfile, type FeedSignal, type MixLog } from "../services/feedService";
import {
  addCardToCollection,
  listCollectionCards,
  listMyCollections,
  removeCardFromCollection,
} from "../services/collectionService";
import { addCardToDeck, fetchDeckDetail, setCardQuantity } from "../services/deckService";
import { addOracleToDrawer, fetchDrawerCards, removeOracleFromDrawer } from "../services/drawerService";
import { ensureUserCardFromScryfall } from "../services/userCardService";
import {
  loadLastTarget,
  loadPinnedTargets,
  loadSearchTargets,
  saveLastTarget,
  togglePinnedTarget,
  type SearchTargetRef,
} from "../services/searchTargetService";
import type { ScryfallCard } from "../types/scryfallCard";
import type { DeckCard } from "../types/deck";
import { renderManaSymbol } from "../utils/symbols";
import styles from "./FeedPage.module.css";

type Shown = FeedPick & { card: ScryfallCard };

const COLORS = ["W", "U", "B", "R", "G", "C"] as const;
const PAGE = 15;
const BATCH = 15;
/** Batches to look through before saying a filter leaves nothing. */
const MAX_EMPTY_BATCHES = 12;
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
  profiles: ExploreProfile[];
  activeId: string | null;
  selectProfile: (id: string) => void;
  saveProfile: (name: string) => void;
  renameProfile: (name: string) => void;
  deleteProfile: () => void;
  history: ExploreHistoryEntry[];
  openHistory: (oracleId: string) => void;
  resetCooldowns: () => void;
  profileNote: string;
  setWeight: (id: string, percent: number) => void;
  commitWeights: () => void;
  art: ScrollArtBridge | null;
  targets: SearchTargetRef[];
  targetKey: string;
  pinned: string[];
  setTarget: (key: string) => void;
  togglePin: (key: string) => void;
  signedIn: boolean;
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
  const [query, setQuery] = useState("");
  const [family, setFamily] = useState("all");
  const [profileName, setProfileName] = useState("");
  const activeName = controls?.profiles.find((profile) => profile.id === controls.activeId)?.name ?? "";
  useEffect(() => {
    setProfileName(activeName);
  }, [controls?.activeId, activeName]);
  if (!controls) return null;
  const { tune } = controls;
  const synergy = Math.round(tune.mix);
  const weighted = effectiveWeights(tune.weights ?? {});
  const weightedSum = Math.round(weighted.reduce((total, row) => total + row.effective, 0));
  const needle = query.trim().toLowerCase();
  const chosen = new Set(Object.keys(tune.weights ?? {}));
  const matches = MECHANICS.filter((mechanic) => {
    if (chosen.has(mechanic.id)) return false;
    if (family !== "all" && mechanic.family !== family) return false;
    if (!needle) return family !== "all";
    return mechanic.name.toLowerCase().includes(needle) || mechanic.id.includes(needle);
  }).slice(0, 8);
  return (
    <>
      <div className={settingsStyles.field}>
        <div className={settingsStyles.sectionTitle}>Look</div>
        <div className={settingsStyles.seg} role="group" aria-label="Explore layout">
          {(["scroll", "catalog"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className="btn-choice"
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
        <select
          className={settingsStyles.select}
          aria-label="Exploration profile"
          value={controls.activeId ?? ""}
          onChange={(event) => controls.selectProfile(event.target.value)}
        >
          <option value="">Working mix</option>
          {controls.profiles.map((profile) => (
            <option key={profile.id} value={profile.id}>{profile.name}</option>
          ))}
        </select>
        <div className={styles.profileSave}>
          <input
            value={profileName}
            maxLength={40}
            placeholder="Name this mix"
            aria-label="Exploration profile name"
            onChange={(event) => setProfileName(event.target.value)}
          />
          <button type="button" className="btn-main" onClick={() => controls.saveProfile(profileName)}>Save</button>
          {controls.activeId ? (
            <>
              <button type="button" className="btn-action" onClick={() => controls.renameProfile(profileName)}>Rename</button>
              <button type="button" className="btn-action is-danger" onClick={() => controls.deleteProfile()}>Delete</button>
            </>
          ) : null}
        </div>
        <p className={styles.hint}>Cards in this mix sit out for 7 days, then they can come back.</p>
        <button type="button" className={styles.reset} onClick={() => controls.resetCooldowns()}>Reset cooldowns</button>
        <p className={styles.hint}>
          {controls.profileNote || (controls.signedIn ? "Saved mixes stay on your profile." : "Sign in to keep saved mixes on your profile.")}
        </p>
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
                className={`btn-choice${on ? ` ${styles.colorOn}` : ""}`}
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
      <div className={settingsStyles.field}>
        <div className={settingsStyles.sectionTitle}>Mechanic weights</div>
        <p className={styles.hint}>
          {weighted.length
            ? `${weightedSum}% of the feed follows these. The rest stays on the mix above.`
            : "Search for a mechanic and set about how often it should show up."}
        </p>
        <select className={settingsStyles.select} aria-label="Mechanic group" value={family} onChange={(event) => setFamily(event.target.value)}>
          <option value="all">All groups</option>
          {MECHANIC_FAMILIES.map((group) => (
            <option key={group.id} value={group.id}>{group.label}</option>
          ))}
        </select>
        <input
          className={styles.weightSearch}
          value={query}
          placeholder="Search mechanics"
          aria-label="Search mechanics"
          onChange={(event) => setQuery(event.target.value)}
        />
        {matches.length > 0 && (
          <div className={styles.weightMatches}>
            {matches.map((mechanic) => (
              <button className="btn-menu" key={mechanic.id}
                type="button"
                onClick={() => {
                  controls.setWeight(mechanic.id, tune.weights?.[mechanic.id] || 10);
                  controls.commitWeights();
                  setQuery("");
                }}
              >
                {mechanic.name}
              </button>
            ))}
          </div>
        )}
        {weighted.map((row) => {
          const mechanic = mechanicById(row.id);
          const requested = tune.weights?.[row.id] ?? 0;
          return (
            <div key={row.id} className={styles.weightRow}>
              <div className={styles.weightHead}>
                <span>{mechanic?.name ?? row.id}</span>
                <span>~{Math.round(row.effective)}%</span>
                <button className="btn-icon" type="button" aria-label={`Remove ${mechanic?.name ?? row.id}`} onClick={() => { controls.setWeight(row.id, 0); controls.commitWeights(); }}>
                  ×
                </button>
              </div>
              <input
                type="range"
                min={1}
                max={100}
                value={requested}
                aria-label={`${mechanic?.name ?? row.id} share`}
                onChange={(event) => controls.setWeight(row.id, Number(event.target.value))}
                onPointerUp={() => controls.commitWeights()}
                onKeyUp={(event) => {
                  if (event.key === "ArrowLeft" || event.key === "ArrowRight") controls.commitWeights();
                }}
              />
            </div>
          );
        })}
      </div>
      <div className={settingsStyles.field}>
        <div className={settingsStyles.sectionTitle}>Artwork</div>
        <PillSwitch
          checked={Boolean(controls.art?.on)}
          onChange={(on) => controls.art?.setOn(on)}
          label="Browse artwork"
          disabled={!controls.art}
        />
        {controls.art?.on && (
          <>
            <p className={styles.hint}>{controls.art.label}</p>
            <div className={settingsStyles.seg} role="group" aria-label="Artwork">
              <button type="button" className="btn-action" onClick={() => controls.art?.step(-1)}>Previous</button>
              <button type="button" className="btn-action" onClick={() => controls.art?.step(1)}>Next</button>
            </div>
            <button
              type="button"
              className={`btn-action ${settingsStyles.action}`}
              disabled={!controls.art.signedIn || controls.art.saving}
              onClick={() => controls.art?.use()}
            >
              {controls.art.saved ? "Saved as your art" : controls.art.saving ? "Saving…" : "Use this art"}
            </button>
          </>
        )}
      </div>
      <div className={settingsStyles.field}>
        <div className={settingsStyles.sectionTitle}>Target</div>
        {!controls.signedIn ? (
          <p className={styles.hint}>Sign in to add cards to a deck, drawer, or collection.</p>
        ) : controls.targets.length === 0 ? (
          <p className={styles.hint}>No targetable groups. Enable one from Drawers, Collections, or a deck.</p>
        ) : (
          <>
            <select
              className={settingsStyles.select}
              value={controls.targetKey}
              aria-label="Explore target"
              onChange={(event) => controls.setTarget(event.target.value)}
            >
              <option value="">None</option>
              {controls.targets.map((target) => {
                const key = `${target.kind}:${target.id}`;
                return (
                  <option key={key} value={key}>
                    {controls.pinned.includes(key) ? "Pinned · " : ""}{target.kind} · {target.name}
                  </option>
                );
              })}
            </select>
            {controls.targetKey && (
              <button type="button" className={`btn-action ${settingsStyles.action}`} onClick={() => controls.togglePin(controls.targetKey)}>
                {controls.pinned.includes(controls.targetKey) ? "Unpin this target" : "Pin this target"}
              </button>
            )}
            <p className={styles.hint}>Swipe right on a card to add it, or again to remove it.</p>
          </>
        )}
      </div>
      <div className={settingsStyles.field}>
        <div className={settingsStyles.sectionTitle}>History</div>
        <p className={styles.hint}>
          {controls.signedIn ? "Names you have passed stay on your profile." : "Sign in to keep this list on your profile."}
        </p>
        {controls.history.length === 0 ? (
          <p className={styles.hint}>Nothing yet.</p>
        ) : (
          <div className={styles.history}>
            {controls.history.map((row) => (
              <button key={row.oracleId} type="button" className="btn-menu" onClick={() => controls.openHistory(row.oracleId)}>
                {row.name}
              </button>
            ))}
          </div>
        )}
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
  const [tune, setTune] = useState<FeedTune>(() => readLocalBundle().tune);
  const [profiles, setProfiles] = useState<ExploreProfile[]>(() => readLocalBundle().profiles);
  const [activeId, setActiveId] = useState<string | null>(() => readLocalBundle().activeId);
  const [history, setHistory] = useState<ExploreHistoryEntry[]>(() => readLocalBundle().history);
  const libraryRef = useRef<{ profiles: ExploreProfile[]; activeId: string | null }>({
    profiles: readLocalBundle().profiles,
    activeId: readLocalBundle().activeId,
  });
  const historyRef = useRef<ExploreHistoryEntry[]>(history);
  const historyTimer = useRef<number>(0);
  const logsRef = useRef<Record<string, MixLog>>(readLocalBundle().logs);
  const [seenCount, setSeenCount] = useState(() => logsRef.current[mixKey(readLocalBundle().activeId)]?.seen ?? 0);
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
  const [ended, setEnded] = useState(false);
  const ready = useRef(false);
  const gen = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const tuneRef = useRef(tune);
  tuneRef.current = tune;
  const [art, setArt] = useState<ScrollArtBridge | null>(null);
  const bindArt = useCallback((next: ScrollArtBridge | null) => setArt(next), []);
  const [targets, setTargets] = useState<SearchTargetRef[]>([]);
  const [targetKey, setTargetKey] = useState("");
  const [pinned, setPinned] = useState<string[]>(() => loadPinnedTargets());
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [targetToast, setTargetToast] = useState<string | null>(null);
  const [profileNote, setProfileNote] = useState("");
  const [focus, setFocus] = useState<{ id: string; token: number } | null>(null);
  const itemsRef = useRef<Shown[]>([]);
  const memberIds = useRef<Record<string, string>>({});
  const target = targets.find((item) => `${item.kind}:${item.id}` === targetKey) ?? null;

  useEffect(() => {
    if (!user) {
      setTargets([]);
      return;
    }
    void loadSearchTargets(user.id).then((list) => {
      setTargets(list);
      const last = loadLastTarget();
      const valid = last && list.some((item) => `${item.kind}:${item.id}` === last);
      setTargetKey((current) => current || (valid ? last : list[0] ? `${list[0].kind}:${list[0].id}` : ""));
    });
  }, [user]);

  useEffect(() => {
    if (!targetToast) return;
    const timer = window.setTimeout(() => setTargetToast(null), 1400);
    return () => window.clearTimeout(timer);
  }, [targetToast]);

  useEffect(() => {
    if (!user || !target) {
      setCounts({});
      memberIds.current = {};
      return;
    }
    let cancel = false;
    void (async () => {
      const next: Record<string, number> = {};
      const ids: Record<string, string> = {};
      if (target.kind === "collection") {
        const rows = await listCollectionCards(target.id);
        if (cancel) return;
        for (const row of rows) next[row.identity] = row.quantity;
      } else if (target.kind === "drawer") {
        const { cards: rows } = await fetchDrawerCards(target.id, user.id);
        if (cancel) return;
        for (const row of rows) next[row.oracle_id] = row.tier ?? 1;
      } else {
        const { detail } = await fetchDeckDetail(target.id);
        if (cancel) return;
        for (const row of detail?.cards ?? []) {
          const key = row.oracle_id || row.scryfall_id;
          if (!key) continue;
          next[key] = (next[key] ?? 0) + (row.quantity ?? 1);
          ids[key] = row.id;
        }
      }
      memberIds.current = ids;
      setCounts(next);
    })();
    return () => {
      cancel = true;
    };
  }, [user, target?.kind, target?.id]);

  const more = useCallback(async () => {
    if (busy.current || !ready.current || finished.current) return;
    const generation = gen.current;
    busy.current = true;
    setLoading(true);
    let next: Shown[] = [];
    let picks: FeedPick[] = [];
    let failed = false;
    // The color and legality filters can drop a whole batch, so keep looking.
    for (let batch = 0; batch < MAX_EMPTY_BATCHES && !next.length; batch += 1) {
      ({ picks } = await pullFeed(tuneRef.current, signal.current, cursor.current, PAGE, coolingIds(logsRef.current[mixKey(libraryRef.current.activeId)])));
      if (generation !== gen.current) {
        busy.current = false;
        return;
      }
      if (!picks.length) {
        const key = mixKey(libraryRef.current.activeId);
        const released = releaseOldest(logsRef.current[key], PAGE);
        if (released.released.length) {
          logsRef.current = { ...logsRef.current, [key]: released.log };
          for (const id of released.released) cursor.current.seen.delete(id);
          const again = await pullFeed(tuneRef.current, signal.current, cursor.current, PAGE, coolingIds(released.log));
          if (generation !== gen.current) {
            busy.current = false;
            return;
          }
          picks = again.picks;
        }
      }
      if (!picks.length) break;
      const { cards, error } = await fetchCardsByOracleIds(picks.map((pick) => pick.oracleId));
      if (generation !== gen.current) {
        busy.current = false;
        return;
      }
      const byOracle = new Map(cards.map((card) => [(card.oracle_id || "").toLowerCase(), card]));
      next = picks.flatMap((pick) => {
        const card = byOracle.get(pick.oracleId);
        if (!card || !keep(card, tuneRef.current)) return [];
        return [{ ...pick, card }];
      });
      if (error) {
        failed = true;
        break;
      }
    }
    setItems((current) => {
      const seen = new Set(current.map((item) => item.oracleId));
      const merged = [...current, ...next.filter((item) => !seen.has(item.oracleId))];
      itemsRef.current = merged;
      return merged;
    });
    if (!next.length) {
      finished.current = true;
      setEnded(true);
      setNote(
        failed
          ? "Could not load more cards. Try again in a moment."
          : picks.length
          ? "No cards that fit these filters turned up. Try more colors or another mix."
          : "That’s the end of this mix. Tune it, or check back as more marks are saved."
      );
    }
    setLoading(false);
    busy.current = false;
  }, []);

  const restart = useCallback(() => {
    gen.current += 1;
    busy.current = false;
    finished.current = false;
    setEnded(false);
    cursor.current = freshCursor();
    itemsRef.current = [];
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
      const stored = await loadFeedBundle(user?.id ?? null);
      if (cancel) return;
      setTune(stored.tune);
      tuneRef.current = stored.tune;
      libraryRef.current = { profiles: stored.profiles, activeId: stored.activeId };
      setProfiles(stored.profiles);
      setActiveId(stored.activeId);
      historyRef.current = stored.history;
      setHistory(stored.history);
      logsRef.current = stored.logs;
      setSeenCount(stored.logs[mixKey(stored.activeId)]?.seen ?? 0);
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
    if (view === "scroll") return;
    const node = end.current;
    if (!node) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void more();
    }, { rootMargin: "600px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [more, view]);

  useEffect(() => {
    if (view !== "catalog" || loading || finished.current || items.length >= 45) return;
    const node = end.current;
    if (!node) return;
    if (node.getBoundingClientRect().top < window.innerHeight + 280) void more();
  }, [items, loading, view, more]);

  function bundleNow(tuneNext: FeedTune, nextProfiles: ExploreProfile[], nextActive: string | null) {
    return {
      tune: tuneNext,
      profiles: nextActive
        ? nextProfiles.map((profile) => (profile.id === nextActive ? { ...profile, tune: tuneNext } : profile))
        : nextProfiles,
      activeId: nextActive,
      history: historyRef.current,
      logs: logsRef.current,
    };
  }

  function persist(tuneNext: FeedTune, nextProfiles: ExploreProfile[], nextActive: string | null, reload: boolean) {
    const saved = bundleNow(tuneNext, nextProfiles, nextActive);
    libraryRef.current = { profiles: saved.profiles, activeId: saved.activeId };
    setProfiles(saved.profiles);
    setActiveId(saved.activeId);
    setTune(tuneNext);
    tuneRef.current = tuneNext;
    setSeenCount(logsRef.current[mixKey(nextActive)]?.seen ?? 0);
    void saveFeedBundle(user?.id ?? null, saved).then((ok) => {
      setProfileNote(user && !ok ? "Could not save to your profile. Try again in a moment." : "");
    });
    setNote(user ? "" : "Sign in and the feed will lean on the mechanics in your decks.");
    if (reload) restart();
  }

  function update(next: FeedTune) {
    persist(next, libraryRef.current.profiles, libraryRef.current.activeId, true);
  }

  function selectProfile(id: string) {
    if (!id) {
      persist(tuneRef.current, libraryRef.current.profiles, null, false);
      return;
    }
    const profile = libraryRef.current.profiles.find((item) => item.id === id);
    if (!profile) return;
    persist(profile.tune, libraryRef.current.profiles, profile.id, true);
  }

  function saveProfile(name: string) {
    const trimmed = name.trim().slice(0, 40);
    if (!trimmed) return;
    const current = libraryRef.current.profiles;
    const match = current.find((profile) => profile.name.toLowerCase() === trimmed.toLowerCase());
    if (match) {
      persist(tuneRef.current, current.map((profile) => (profile.id === match.id ? { ...profile, name: trimmed } : profile)), match.id, false);
      return;
    }
    const created: ExploreProfile = { id: crypto.randomUUID(), name: trimmed, tune: tuneRef.current };
    persist(tuneRef.current, [...current, created], created.id, false);
  }

  function renameProfile(name: string) {
    const id = libraryRef.current.activeId;
    const trimmed = name.trim().slice(0, 40);
    if (!id || !trimmed) return;
    persist(
      tuneRef.current,
      libraryRef.current.profiles.map((profile) => (profile.id === id ? { ...profile, name: trimmed } : profile)),
      id,
      false
    );
  }

  function deleteProfile() {
    const id = libraryRef.current.activeId;
    if (!id) return;
    persist(tuneRef.current, libraryRef.current.profiles.filter((profile) => profile.id !== id), null, false);
  }

  function resetCooldowns() {
    const key = mixKey(libraryRef.current.activeId);
    const current = logsRef.current[key];
    logsRef.current = { ...logsRef.current, [key]: { seen: current?.seen ?? 0, cards: [] } };
    cursor.current.seen.clear();
    persist(tuneRef.current, libraryRef.current.profiles, libraryRef.current.activeId, true);
  }

  function rememberSeen(item: Shown) {
    const oracleId = (item.card.oracle_id || item.oracleId).toLowerCase();
    const name = item.card.name;
    if (!oracleId) return;
    const key = mixKey(libraryRef.current.activeId);
    const inMix = logsRef.current[key]?.cards.some((card) => card.oracleId === oracleId) ?? false;
    if (historyRef.current[0]?.oracleId === oracleId && inMix) return;
    if (historyRef.current[0]?.oracleId !== oracleId) {
      const next = [
        { oracleId, name, at: new Date().toISOString() },
        ...historyRef.current.filter((row) => row.oracleId !== oracleId),
      ].slice(0, 200);
      historyRef.current = next;
      setHistory(next);
    }
    const logged = noteMixCard(logsRef.current[key], oracleId, name);
    logsRef.current = { ...logsRef.current, [key]: logged };
    setSeenCount(logged.seen);
    window.clearTimeout(historyTimer.current);
    historyTimer.current = window.setTimeout(() => {
      const saved = bundleNow(tuneRef.current, libraryRef.current.profiles, libraryRef.current.activeId);
      void saveFeedBundle(user?.id ?? null, saved).then((ok) => {
        setProfileNote(user && !ok ? "Could not save to your profile. Try again in a moment." : "");
      });
    }, 700);
  }

  const seenRef = useRef(rememberSeen);
  seenRef.current = rememberSeen;

  const onExploreIndex = useCallback((index: number) => {
    const list = itemsRef.current;
    const item = list[index];
    if (item) seenRef.current(item);
    if (index % BATCH >= 7 || index >= list.length - 4) void more();
    const batch = Math.floor(index / BATCH);
    if (batch < 2) return;
    const cut = (batch - 1) * BATCH;
    if (cut <= 0 || cut >= list.length - 1) return;
    const next = list.slice(cut);
    itemsRef.current = next;
    setItems(next);
  }, [more]);

  async function openHistory(oracleId: string) {
    setView("scroll");
    const key = oracleId.toLowerCase();
    const have = itemsRef.current.find((item) => (item.card.oracle_id || item.oracleId).toLowerCase() === key);
    if (have) {
      setFocus({ id: have.card.id, token: Date.now() });
      return;
    }
    const { cards } = await fetchCardsByOracleIds([key]);
    const card = cards[0];
    if (!card) return;
    const shown: Shown = {
      oracleId: key,
      reason: "new",
      mechanicId: "",
      mechanic: "",
      note: "From your explore history",
      card,
    };
    const next = [shown, ...itemsRef.current.filter((item) => item.card.id !== card.id)].slice(0, 45);
    itemsRef.current = next;
    setItems(next);
    setFocus({ id: card.id, token: Date.now() });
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
    if (view !== "scroll") return;
    document.documentElement.dataset.exploreScroll = "1";
    return () => {
      delete document.documentElement.dataset.exploreScroll;
    };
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
        persist(tuneRef.current, libraryRef.current.profiles, libraryRef.current.activeId, true);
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
      reset: () => update({ ...DEFAULT_FEED, colors: [], weights: {} }),
      profiles,
      activeId,
      selectProfile,
      saveProfile,
      renameProfile,
      deleteProfile,
      history,
      openHistory,
      resetCooldowns,
      profileNote,
      setWeight: (id, percent) => {
        const weights = { ...(tuneRef.current.weights ?? {}) };
        const nextValue = Math.round(percent);
        if (!mechanicById(id) || nextValue <= 0) delete weights[id];
        else weights[id] = Math.min(100, nextValue);
        const next = { ...tuneRef.current, weights };
        tuneRef.current = next;
        setTune(next);
      },
      commitWeights: () => {
        persist(tuneRef.current, libraryRef.current.profiles, libraryRef.current.activeId, true);
      },
      art,
      targets,
      targetKey,
      pinned,
      setTarget: (key) => {
        setTargetKey(key);
        saveLastTarget(key);
      },
      togglePin: (key) => setPinned(togglePinnedTarget(key)),
      signedIn: Boolean(user),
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

  function applyTarget(card: DeckCard, dir: "add" | "remove" | "toggle") {
    const scry = items.find((item) => item.card.id === card.scryfall_id || item.card.id === card.id)?.card;
    if (!scry || !user) {
      setTargetToast(user ? "Pick a target in page settings" : "Sign in to use a target");
      return;
    }
    if (!target) {
      setTargetToast("Pick a target in page settings");
      return;
    }
    const key = scry.oracle_id || scry.id;
    const present = (counts[key] ?? 0) > 0;
    const remove = dir === "remove" || (dir === "toggle" && present);
    if (remove && !present) {
      setTargetToast("Not in the target");
      return;
    }
    if (!remove && present && dir === "add") {
      setTargetToast("Already in the target");
      return;
    }
    if (remove) {
      setCounts((current) => ({ ...current, [key]: Math.max(0, (current[key] ?? 1) - 1) }));
      setTargetToast("Removed");
      if (target.kind === "collection") {
        void listMyCollections(user.id).then(({ collections }) => {
          const collection = collections.find((item) => item.id === target.id);
          if (collection) void removeCardFromCollection(collection, scry);
        });
      } else if (target.kind === "drawer") {
        void removeOracleFromDrawer(target.id, key);
      } else {
        const rowId = memberIds.current[key];
        if (rowId) void setCardQuantity(rowId, 0);
      }
      return;
    }
    setCounts((current) => ({ ...current, [key]: (current[key] ?? 0) + 1 }));
    setTargetToast("Added");
    if (target.kind === "collection") {
      void listMyCollections(user.id).then(({ collections }) => {
        const collection = collections.find((item) => item.id === target.id);
        if (collection) void addCardToCollection(collection, scry);
      });
    } else if (target.kind === "drawer") {
      void ensureUserCardFromScryfall(user.id, scry).then(({ card: owned }) => {
        if (owned) void addOracleToDrawer(target.id, owned.oracle_id);
      });
    } else {
      void addCardToDeck(target.id, {
        oracle_id: key,
        scryfall_id: scry.id,
        name: scry.name,
        type_line: scry.type_line ?? "",
        quantity: 1,
        board: "maybe",
      }).then(({ card: row }) => {
        if (row) memberIds.current[key] = row.id;
      });
    }
  }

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
          onIndex={onExploreIndex}
          focusId={focus?.id}
          focusToken={focus?.token ?? 0}
          ended={ended}
          seenCount={seenCount}
          dock
          explore
          targetToast={targetToast}
          onArtBridge={bindArt}
          inTarget={(card) => (counts[card.oracle_id || card.scryfall_id] ?? 0) > 0}
          onToggleTarget={(card) => applyTarget(card, "toggle")}
          onTargetSwipe={(card, dir) => applyTarget(card, dir)}
        />
      ) : view === "catalog" ? (
      <CardTileField>
        <ul className={`${styles.grid} ${styles.catalog}`}>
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
