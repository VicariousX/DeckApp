import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "../components/Button";
import { useAuth } from "../auth/AuthProvider";
import {
  addCardToCollection,
  listCollectionCards,
  listMyCollections,
  removeCardFromCollection,
} from "../services/collectionService";
import { addCardToDeck } from "../services/deckService";
import {
  addOracleToDrawer,
  fetchDrawerCards,
  removeOracleFromDrawer,
} from "../services/drawerService";
import { ensureUserCardFromScryfall } from "../services/userCardService";
import { loadSearchTargets, loadLastTarget, saveLastTarget, loadPinnedTargets, togglePinnedTarget, type SearchTargetRef } from "../services/searchTargetService";
import { readMeta } from "../lib/catalog/db";
import { applyCatalogTier, getCatalogProgress, subscribeCatalog } from "../lib/catalog/manager";
import { readCatalogTier } from "../lib/catalog/preference";
import type { CatalogMeta, CatalogProgress } from "../lib/catalog/types";
import { fetchDeckDetail } from "../services/deckService";
import { CardTile } from "../components/CardTile";
import { CardResult } from "../components/CardResult";
import { ErrorNotice } from "../components/ErrorNotice";
import { registerSettings } from "../components/SettingsDrawer";
import { SearchPageSettings } from "../components/SearchPageSettings";
import { useCardSize } from "../components/CardSizeSlider";
import { publishSearchPageControls } from "../lib/searchPageControls";
import { LAST_PAGE, useResultPages } from "../hooks/useResultPages";
import type { ScryfallCard } from "../types/scryfallCard";
import transitions from "../styles/pageTransitions.module.css";
import styles from "./SearchPage.module.css";
import resultStyles from "./SearchResultsPage.module.css";

const PAGE_SIZES = [15, 30, 50];

const SORT_OPTIONS: { key: string; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "cmc", label: "Mana value" },
  { key: "mana_cost", label: "Mana cost" },
  { key: "type_line", label: "Type" },
  { key: "oracle_text", label: "Oracle text" },
  { key: "colors", label: "Colors" },
  { key: "color_identity", label: "Color identity" },
  { key: "power", label: "Power" },
  { key: "toughness", label: "Toughness" },
  { key: "loyalty", label: "Loyalty" },
  { key: "set", label: "Set code" },
  { key: "set_name", label: "Set name" },
  { key: "released", label: "Released" },
  { key: "rarity", label: "Rarity" },
  { key: "collector_number", label: "Collector #" },
  { key: "artist", label: "Artist" },
  { key: "layout", label: "Layout" },
  { key: "frame", label: "Frame" },
  { key: "border_color", label: "Border" },
  { key: "lang", label: "Language" },
  { key: "edhrec", label: "EDHREC rank" },
  { key: "usd", label: "USD" },
  { key: "eur", label: "EUR" },
  { key: "tix", label: "TIX" },
  { key: "keywords", label: "Keywords" },
];

export function SearchResultsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [browseMode, setBrowseMode] = useState<"text" | "catalog" | "scroll">("catalog");
  const lastMode = useRef<"text" | "catalog">("catalog");
  const [targets, setTargets] = useState<SearchTargetRef[]>([]);
  const [targetKey, setTargetKey] = useState("");
  const [pinned, setPinned] = useState<string[]>(() => loadPinnedTargets());
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [presenceOnly, setPresenceOnly] = useState(false);
  const [showTargetChip, setShowTargetChip] = useState(true);
  const target = targets.find((t) => `${t.kind}:${t.id}` === targetKey) ?? null;

  useEffect(() => {
    if (!user) return;
    void loadSearchTargets(user.id).then((list) => {
      setTargets(list);
      const last = loadLastTarget();
      const valid = last && list.some((t) => `${t.kind}:${t.id}` === last);
      setTargetKey((cur) => cur || (valid ? last : list[0] ? `${list[0].kind}:${list[0].id}` : ""));
    });
  }, [user]);

  function onTargetChange(key: string) {
    setTargetKey(key);
    saveLastTarget(key);
  }

  function onTogglePin(key: string) {
    setPinned(togglePinnedTarget(key));
  }

  const [catalogMeta, setCatalogMeta] = useState<CatalogMeta | null>(null);
  const [catalogProgress, setCatalogProgress] = useState<CatalogProgress>(() => getCatalogProgress());
  useEffect(() => {
    const unsub = subscribeCatalog(setCatalogProgress);
    void readMeta().then(setCatalogMeta);
    return unsub;
  }, []);
  useEffect(() => {
    if (catalogProgress.phase === "ready") void readMeta().then(setCatalogMeta);
  }, [catalogProgress.phase]);

  function refreshCatalog() {
    const tier = readCatalogTier();
    if (tier === "live") return;
    void applyCatalogTier(tier, { force: true });
  }

  useEffect(() => {
    if (!user || !target) {
      setCounts({});
      return;
    }
    let cancel = false;
    void (async () => {
      if (target.kind === "collection") {
        const { collections } = await listMyCollections(user.id);
        const collection = collections.find((c) => c.id === target.id);
        setPresenceOnly(collection ? !collection.quantity_counters : false);
        const rows = await listCollectionCards(target.id);
        if (cancel) return;
        const next: Record<string, number> = {};
        for (const row of rows) next[row.identity] = row.quantity;
        setCounts(next);
      } else if (target.kind === "drawer") {
        setPresenceOnly(false);
        const { cards: rows } = await fetchDrawerCards(target.id, user.id);
        if (cancel) return;
        const next: Record<string, number> = {};
        for (const row of rows) next[row.oracle_id] = row.tier ?? 1;
        setCounts(next);
      } else if (target.kind === "deck") {
        setPresenceOnly(false);
        const { detail } = await fetchDeckDetail(target.id);
        if (cancel) return;
        const next: Record<string, number> = {};
        for (const row of detail?.cards ?? []) {
          const key = row.oracle_id || row.scryfall_id;
          if (key) next[key] = (next[key] ?? 0) + (row.quantity ?? 1);
        }
        setCounts(next);
      } else {
        setPresenceOnly(false);
        setCounts({});
      }
    })();
    return () => {
      cancel = true;
    };
  }, [user, target?.kind, target?.id]);
  const q = params.get("q") ?? "";
  const mode = params.get("mode") === "advanced" ? "advanced" : params.get("mode") === "simple" ? "simple" : "standard";
  const nParam = parseInt(params.get("n") ?? "30", 10);
  const pageSize = PAGE_SIZES.includes(nParam) ? nParam : 30;
  const sortKey = params.get("sort") || "name";
  const sortDir = params.get("dir") === "desc" ? "desc" : "asc";
  const pageParam = params.get("page") ?? "1";
  const viewPage = pageParam === "last" ? LAST_PAGE : Math.max(1, parseInt(pageParam, 10) || 1);
  const cardSize = useCardSize("search");

  function patch(next: Record<string, string>) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) p.set(k, v);
    setParams(p, { replace: true });
  }

  const {
    sorted,
    searching,
    failed,
    errorMessage,
    partial,
    countLabel,
    resultCards,
    scrollStartIndex,
    onReachEnd,
    onReachStart,
    canPrev,
    canNext,
    prevPage,
    nextPage,
    page,
  } = useResultPages({
    query: q,
    sortKey,
    sortDir,
    pageSize,
    viewPage,
    setViewPage: (next) => patch({ page: next === LAST_PAGE ? "last" : String(next) }),
    scrolling: browseMode === "scroll",
  });

  const editTo =
    mode === "advanced"
      ? `/search?mode=advanced&q=${encodeURIComponent(q)}`
      : mode === "simple"
        ? `/search?mode=simple&ss=${encodeURIComponent(params.get("ss") || "")}`
        : `/search?mode=standard`;

  useEffect(() => {
    publishSearchPageControls({
      browseMode,
      setBrowseMode: (mode) => {
        if (mode !== "scroll") lastMode.current = mode;
        setBrowseMode(mode);
      },
      sortKey,
      sortOptions: SORT_OPTIONS,
      setSort: (key) => patch({ sort: key, page: "1" }),
      sortDir,
      toggleDir: () => patch({ dir: sortDir === "asc" ? "desc" : "asc", page: "1" }),
      pageSize,
      pageSizes: PAGE_SIZES,
      setPageSize: (n) => patch({ n: String(n), page: "1" }),
      targets,
      targetKey,
      setTarget: onTargetChange,
      pinned,
      togglePin: onTogglePin,
      showTargetChip,
      setShowTargetChip,
    });
  });

  useEffect(() => {
    const unregister = registerSettings((pathname) => {
      if (!pathname.startsWith("/search/results")) return null;
      return { title: "Search", content: <SearchPageSettings /> };
    });
    return () => {
      unregister();
      publishSearchPageControls(null);
    };
  }, []);

  return (
    <div className={`${transitions.page} ${styles.page}`}>
      <div className={resultStyles.meta}>
        <div className={resultStyles.metaGroup}>
          <Link to={editTo} className={`btn-menu ${resultStyles.back}`}>
            ← Edit {mode} search
          </Link>
          <p className={resultStyles.count}>
            {countLabel}
          </p>
          {showTargetChip && (
            <span className={resultStyles.targetChip}>
              {target ? `${target.kind} · ${target.name}` : "No target"}
              <button className="btn-icon" type="button" aria-label="Hide target indicator" onClick={() => setShowTargetChip(false)}>
                ×
              </button>
            </span>
          )}
        </div>
      </div>
      <p className={resultStyles.query}>
        <code>{q}</code>
      </p>
      {readCatalogTier() !== "live" && (
        <p className={resultStyles.catalogLine}>
          {catalogProgress.phase === "ready" && catalogMeta
            ? `Catalog: ${catalogMeta.card_count.toLocaleString()} cards · updated ${new Date(catalogMeta.downloaded_at).toLocaleDateString()}`
            : catalogProgress.message || "Catalog checking…"}
          {" · "}
          <Button type="button" kind="action" onClick={refreshCatalog}>
            Refresh
          </Button>
        </p>
      )}
      {failed && <ErrorNotice message={errorMessage} />}
      {!searching && !failed && sorted.length === 0 && (
        <p className={resultStyles.query}>No cards matched. <Link className="btn-menu" to={editTo}>Edit search</Link></p>
      )}
      {partial && (
        <p className={resultStyles.query}>There were too many cards to check, so some matches may be missing. Add a filter to narrow it.</p>
      )}
      <CardResult
        cards={resultCards}
        cardSize={cardSize}
        viewMode={browseMode === "text" ? "text" : "image"}
        browseMode={browseMode === "scroll" ? "scroll" : "catalog"}
        scrollStartIndex={scrollStartIndex}
        onEnterScroll={() => setBrowseMode("scroll")}
        onExitScroll={() => setBrowseMode(lastMode.current)}
        onReachEnd={onReachEnd}
        onReachStart={onReachStart}
        presenceOnly={presenceOnly}
        countInDeck={(card) => {
          const key = card.oracle_id || card.id;
          return counts[key] ?? counts[card.id] ?? 0;
        }}
        onAddToDeck={target && user ? (card) => {
          const key = card.oracle_id || card.id;
          if (target.kind === "collection") {
            setCounts((m) => ({ ...m, [key]: presenceOnly ? 1 : (m[key] ?? 0) + 1 }));
            void listMyCollections(user.id).then(({ collections }) => {
              const collection = collections.find((c) => c.id === target.id);
              if (collection) void addCardToCollection(collection, card);
            });
          } else if (target.kind === "drawer") {
            setCounts((m) => ({ ...m, [key]: m[key] ?? 1 }));
            void ensureUserCardFromScryfall(user.id, card).then(({ card: uc }) => {
              if (uc) void addOracleToDrawer(target.id, uc.oracle_id);
            });
          } else {
            setCounts((m) => ({ ...m, [key]: (m[key] ?? 0) + 1 }));
            void addCardToDeck(target.id, {
              oracle_id: key,
              scryfall_id: card.id,
              name: card.name,
              type_line: card.type_line ?? "",
              quantity: 1,
              board: "maybe",
            });
          }
        } : undefined}
        onUndoAdd={target && user ? (card) => {
          const key = card.oracle_id || card.id;
          setCounts((m) => ({ ...m, [key]: Math.max(0, (m[key] ?? 1) - 1) }));
          if (target.kind === "collection") {
            void listMyCollections(user.id).then(({ collections }) => {
              const collection = collections.find((c) => c.id === target.id);
              if (collection) void removeCardFromCollection(collection, card);
            });
          } else if (target.kind === "drawer") {
            void removeOracleFromDrawer(target.id, key);
          }
        } : undefined}
        catalogTile={browseMode === "catalog" ? (card, _index, open, onContext) => {
          const key = card.oracle_id || card.id;
          const n = counts[key] ?? counts[card.id] ?? 0;
          const present = n > 0;
          const ear = !present
            ? undefined
            : target?.kind === "drawer"
              ? n
              : presenceOnly
                ? "✓"
                : n;
          const addMark = presenceOnly ? "✓" : "+";
          return (
            <CardTile
              face={{ name: card.name, imageUrl: card.image_uris?.normal, scryfallId: card.id, oracleId: card.oracle_id }}
              ear={ear}
              onOpen={open}
              onContextMenu={onContext}
              right={target ? [
                <button
                  key="add"
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const add = target.kind === "collection"
                      ? () => {
                          setCounts((m) => ({ ...m, [key]: presenceOnly ? 1 : (m[key] ?? 0) + 1 }));
                          void listMyCollections(user!.id).then(({ collections }) => {
                            const collection = collections.find((c) => c.id === target.id);
                            if (collection) void addCardToCollection(collection, card);
                          });
                        }
                      : target.kind === "drawer"
                        ? () => {
                            setCounts((m) => ({ ...m, [key]: m[key] ?? 1 }));
                            void ensureUserCardFromScryfall(user!.id, card).then(({ card: uc }) => {
                              if (uc) void addOracleToDrawer(target.id, uc.oracle_id);
                            });
                          }
                        : () => {
                            setCounts((m) => ({ ...m, [key]: (m[key] ?? 0) + 1 }));
                            void addCardToDeck(target.id, {
                              oracle_id: key,
                              scryfall_id: card.id,
                              name: card.name,
                              type_line: card.type_line ?? "",
                              quantity: 1,
                              board: "maybe",
                            });
                          };
                    add();
                  }}
                  style={{ all: "unset", cursor: "pointer", width: "100%", textAlign: "center", fontWeight: 700 }}
                  aria-label="Add to target"
                >
                  {addMark}
                </button>,
              ] : undefined}
              bottom={target && present ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCounts((m) => ({ ...m, [key]: Math.max(0, (m[key] ?? 1) - 1) }));
                    if (target.kind === "collection") {
                      void listMyCollections(user!.id).then(({ collections }) => {
                        const collection = collections.find((c) => c.id === target.id);
                        if (collection) void removeCardFromCollection(collection, card);
                      });
                    } else if (target.kind === "drawer") {
                      void removeOracleFromDrawer(target.id, key);
                    } else {
                      void addCardToDeck(target.id, {
                        oracle_id: key,
                        scryfall_id: card.id,
                        name: card.name,
                        type_line: card.type_line ?? "",
                        quantity: Math.max(0, n - 1),
                        board: "maybe",
                      });
                    }
                  }}
                  style={{ all: "unset", cursor: "pointer", width: "100%", textAlign: "center" }}
                  aria-label="Remove from target"
                >
                  Remove
                </button>
              ) : undefined}
            />
          );
        } : undefined}
      />
      <div className={resultStyles.moreRow}>
        <Button
          type="button"
          kind="action"
          className={resultStyles.moreBtn}
          disabled={!canPrev || searching}
          onClick={() => void prevPage()}
        >
          Previous
        </Button>
        <span className={resultStyles.pageLabel}>Page {page}</span>
        <Button
          type="button"
          kind="action"
          className={resultStyles.moreBtn}
          disabled={!canNext || searching}
          onClick={() => void nextPage()}
        >
          {searching ? "Loading…" : "Next"}
        </Button>
      </div>
    </div>
  );
}
