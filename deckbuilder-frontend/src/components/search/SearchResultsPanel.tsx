import { useEffect, useRef, useState } from "react";
import { CardResult } from "../CardResult";
import { CardTile } from "../CardTile";
import { Button } from "../Button";
import { ErrorNotice } from "../ErrorNotice";
import { useResultPages } from "../../hooks/useResultPages";
import { getFaceImage } from "../../utils/scryfall";
import { useCardSize } from "../CardSizeSlider";
import type { ScryfallCard } from "../../types/scryfallCard";
import resultStyles from "../../pages/SearchResultsPage.module.css";

const PAGE_SIZES = [15, 30, 50];
const SORT_OPTIONS: { key: string; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "cmc", label: "Mana value" },
  { key: "type_line", label: "Type" },
  { key: "oracle_text", label: "Oracle text" },
  { key: "color_identity", label: "Color identity" },
  { key: "edhrec", label: "EDHREC rank" },
  { key: "released", label: "Released" },
  { key: "rarity", label: "Rarity" },
];

export function SearchResultsPanel({
  query,
  onAddToDeck,
  countInDeck,
  onUndoAdd,
}: {
  query: string;
  onAddToDeck?: (card: ScryfallCard) => void;
  countInDeck?: (card: ScryfallCard) => number;
  onUndoAdd?: (card: ScryfallCard) => void;
}) {
  const top = useRef<HTMLDivElement>(null);
  const [pageSize, setPageSize] = useState(30);
  const [sortKey, setSortKey] = useState("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [viewPage, setViewPage] = useState(1);
  const [viewMode, setViewMode] = useState<"image" | "text">("image");
  const [browseMode, setBrowseMode] = useState<"catalog" | "scroll">("catalog");
  const cardSize = useCardSize("deck");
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
  } = useResultPages({ query, sortKey, sortDir, pageSize, viewPage, setViewPage, scrolling: browseMode === "scroll" });

  useEffect(() => {
    setViewPage(1);
  }, [query, sortKey, sortDir]);

  if (!query.trim()) return null;

  return (
    <div ref={top}>
      <div className={`${resultStyles.meta} ${resultStyles.metaDock}`}>
        <p className={resultStyles.count}>
          {countLabel}
        </p>
        <div className={resultStyles.toggles}>
          <Button
            type="button"
            level="plain"
            data-selected={viewMode === "text" ? "" : undefined}
            className={`${resultStyles.viewBtn}${viewMode === "text" ? ` ${resultStyles.viewOn}` : ""}`}
            onClick={() => setViewMode("text")}
          >
            Text
          </Button>
          <Button
            type="button"
            level="plain"
            data-selected={viewMode === "image" ? "" : undefined}
            className={`${resultStyles.viewBtn}${viewMode === "image" ? ` ${resultStyles.viewOn}` : ""}`}
            onClick={() => setViewMode("image")}
          >
            Images
          </Button>
          <Button
            type="button"
            level="plain"
            data-selected={browseMode === "catalog" ? "" : undefined}
            className={`${resultStyles.viewBtn}${browseMode === "catalog" ? ` ${resultStyles.viewOn}` : ""}`}
            onClick={() => setBrowseMode("catalog")}
          >
            Catalog
          </Button>
          <Button
            type="button"
            level="plain"
            data-selected={browseMode === "scroll" ? "" : undefined}
            className={`${resultStyles.viewBtn}${browseMode === "scroll" ? ` ${resultStyles.viewOn}` : ""}`}
            onClick={() => setBrowseMode("scroll")}
          >
            Scroll
          </Button>
        </div>
        <label className={resultStyles.size}>
          <select aria-label="Sort by" value={sortKey} onChange={(e) => setSortKey(e.target.value)}>
            {SORT_OPTIONS.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          level="quiet"
          className={resultStyles.dirBtn}
          onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
        >
          {sortDir === "asc" ? "A → Z" : "Z → A"}
        </Button>
        <label className={resultStyles.size}>
          <select
            aria-label="Cards per page"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setViewPage(1);
            }}
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n} per page
              </option>
            ))}
          </select>
        </label>
      </div>
      {failed && <ErrorNotice message={errorMessage} />}
      {!searching && !failed && sorted.length === 0 && <p className={resultStyles.query}>No cards matched. Change the search above.</p>}
      {partial && (
        <p className={resultStyles.query}>There were too many cards to check, so some matches may be missing. Add a filter to narrow it.</p>
      )}
      <CardResult
        countInDeck={countInDeck}
        onUndoAdd={onUndoAdd}
        cards={resultCards}
        scrollStartIndex={scrollStartIndex}
        onReachEnd={onReachEnd}
        onReachStart={onReachStart}
        cardSize={cardSize}
        viewMode={viewMode}
        browseMode={browseMode}
        onEnterScroll={() => setBrowseMode("scroll")}
        onExitScroll={() => setBrowseMode("catalog")}
        onAddToDeck={onAddToDeck}
        catalogTile={
          browseMode === "catalog"
            ? (card, _index, open, onContext) => {
                const n = countInDeck?.(card) ?? 0;
                return (
                  <div className={resultStyles.tile}>
                    <CardTile
                      face={{
                        name: card.name,
                        imageUrl: getFaceImage(card, 0),
                        scryfallId: card.id,
                        oracleId: card.oracle_id,
                      }}
                      // The name tab would slide up over the Add button of the card above.
                      top={false}
                      onOpen={open}
                      onContextMenu={onContext}
                    />
                    {onAddToDeck && (
                      <div className={resultStyles.stepper} role="group" aria-label={card.name}>
                        {n > 0 && onUndoAdd && (
                          <button type="button" aria-label={`Remove one ${card.name}`} onClick={() => onUndoAdd(card)}>
                            −
                          </button>
                        )}
                        {n > 0 && <span aria-label={`${n} in deck`}>{n}</span>}
                        <button type="button" aria-label={`Add ${card.name}`} onClick={() => onAddToDeck(card)}>
                          {n > 0 ? "+" : "Add"}
                        </button>
                      </div>
                    )}
                  </div>
                );
              }
            : undefined
        }
      />
      <div className={resultStyles.moreRow}>
        <Button
          type="button"
          level="support"
          className={resultStyles.moreBtn}
          disabled={!canPrev || searching}
          onClick={() => {
            void prevPage();
            top.current?.scrollIntoView();
          }}
        >
          Previous
        </Button>
        <span className={resultStyles.pageLabel}>Page {page}</span>
        <Button
          type="button"
          level="support"
          className={resultStyles.moreBtn}
          disabled={!canNext || searching}
          onClick={() => {
            void nextPage();
            top.current?.scrollIntoView();
          }}
        >
          {searching ? "Loading…" : "Next"}
        </Button>
      </div>
    </div>
  );
}
