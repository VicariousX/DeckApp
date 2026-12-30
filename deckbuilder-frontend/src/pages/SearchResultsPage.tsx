import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "../components/Button";
import { addTools, useAddTarget } from "../hooks/useAddTarget";
import { readMeta } from "../lib/catalog/db";
import { applyCatalogTier, getCatalogProgress, subscribeCatalog } from "../lib/catalog/manager";
import { readCatalogTier } from "../lib/catalog/preference";
import type { CatalogMeta, CatalogProgress } from "../lib/catalog/types";
import { CardTile } from "../components/CardTile";
import { CardResult } from "../components/CardResult";
import { LockIcon } from "../components/ToolIcons";
import { ResultsWaiting } from "../components/ResultsWaiting";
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
  const adding = useAddTarget();
  const [params, setParams] = useSearchParams();
  const [browseMode, setBrowseMode] = useState<"text" | "catalog" | "scroll">("catalog");
  const lastMode = useRef<"text" | "catalog">("catalog");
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

  const q = params.get("q") ?? "";
  const mode = params.get("mode") === "advanced" ? "advanced" : params.get("mode") === "simple" ? "simple" : params.get("mode") === "marks" ? "marks" : "standard";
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
        : mode === "marks"
          ? `/search?${new URLSearchParams([["mode", "marks"], ...[...new URLSearchParams(params.get("from") ?? "")].filter(([, value]) => value)])}`
        : `/search?mode=standard&q=${encodeURIComponent(q)}`;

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
            ← Edit search
          </Link>
          <p className={resultStyles.count}>
            {countLabel}
          </p>
          {adding.locked && (
            <Button
              kind="action"
              className={resultStyles.lockChip}
              title="Unlock, so the next add asks where to put the card"
              aria-label={`Unlock ${adding.locked.name}`}
              onClick={adding.unlock}
            >
              <LockIcon size={14} /> {adding.locked.name}
            </Button>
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
      {searching && resultCards.length === 0 && <ResultsWaiting />}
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
        presenceOnly={adding.single}
        toolsFor={(card) => addTools(adding, card)}
        countInDeck={adding.countOf}
        onAddToDeck={adding.add}
        onUndoAdd={adding.remove}
        catalogTile={browseMode === "catalog" ? (card, _index, open, onContext) => {
          const n = adding.countOf(card);
          return (
            <CardTile
              face={{ name: card.name, imageUrl: card.image_uris?.normal, scryfallId: card.id, oracleId: card.oracle_id }}
              ear={n > 0 ? (adding.single ? "✓" : n) : undefined}
              onOpen={open}
              onContextMenu={onContext}
              tools={addTools(adding, card)}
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
      {adding.ui}
    </div>
  );
}
