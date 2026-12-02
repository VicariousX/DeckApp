import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { CardEnlargeOverlay } from "./CardImage";
import { CardInspectorModal } from "./CardInspectorModal";
import { ManaCost } from "./ManaCost";
import { useIsMobile } from "../hooks/useIsMobile";
import { readInspectorSpan, writeInspectorSpan } from "../lib/inspectorPrefs";
import { fetchCardById } from "../lib/scryfallApi";
import { getOracleText } from "../utils/scryfall";
import type { ScryfallCard } from "../types/scryfallCard";
import type { DeckBoard, DeckCard, DeckTag } from "../types/deck";
import { initialTabFromJump, type ModalJump } from "./CardContextMenu";
import styles from "./DeckScrollStage.module.css";

const BOARDS: { id: DeckBoard; label: string }[] = [
  { id: "commander", label: "Command" },
  { id: "main", label: "Main" },
  { id: "side", label: "Side" },
  { id: "maybe", label: "Maybe" },
];

type Props = {
  cards: DeckCard[];
  startId: string;
  textMode: boolean;
  isOwner: boolean;
  deckId?: string;
  tags: DeckTag[];
  jump: ModalJump;
  jumpToken: number;
  imageFor: (card: DeckCard) => string | undefined;
  onClose: () => void;
  onQty: (card: DeckCard, delta: number) => void;
  onBoard: (card: DeckCard, board: DeckBoard) => void;
  onRemove: (card: DeckCard) => void;
  onToggleTag: (card: DeckCard, tag: DeckTag) => void;
  onCreateTag: (name: string) => Promise<DeckTag | null>;
};

function wrap(index: number, length: number) {
  if (length <= 0) return 0;
  return ((index % length) + length) % length;
}

export function DeckScrollStage({
  cards,
  startId,
  textMode,
  isOwner,
  deckId,
  tags,
  jump,
  jumpToken,
  imageFor,
  onClose,
  onQty,
  onBoard,
  onRemove,
  onToggleTag,
  onCreateTag,
}: Props) {
  const isMobile = useIsMobile();
  const [span, setSpan] = useState(() =>
    readInspectorSpan(
      window.matchMedia("(max-width: 800px)").matches ? "height" : "width",
      window.matchMedia("(max-width: 800px)").matches ? Math.round(window.innerHeight * 0.42) : 460
    )
  );
  const spanRef = useRef(span);
  spanRef.current = span;
  useEffect(() => {
    const next = readInspectorSpan(
      isMobile ? "height" : "width",
      isMobile ? Math.round(window.innerHeight * 0.42) : 460
    );
    spanRef.current = next;
    setSpan(next);
  }, [isMobile]);
  const [index, setIndex] = useState(() => {
    const found = cards.findIndex((c) => c.id === startId);
    return found >= 0 ? found : 0;
  });
  const [details, setDetails] = useState<Record<string, ScryfallCard | null>>({});

  const length = cards.length;
  const current = cards[wrap(index, length)];
  const prev = length > 1 ? cards[wrap(index - 1, length)] : undefined;
  const next = length > 1 ? cards[wrap(index + 1, length)] : undefined;

  useEffect(() => {
    const found = cards.findIndex((c) => c.id === startId);
    if (found >= 0) setIndex(found);
  }, [startId]);

  useEffect(() => {
    const wanted = [current, prev, next].filter((c): c is DeckCard => Boolean(c));
    let cancel = false;
    for (const card of wanted) {
      const id = card.scryfall_id;
      if (!id || details[id] !== undefined) continue;
      void fetchCardById(id).then(({ card: sc }) => {
        if (cancel) return;
        setDetails((map) => (map[id] !== undefined ? map : { ...map, [id]: sc }));
      });
    }
    return () => {
      cancel = true;
    };
  }, [current, prev, next, details]);

  useEffect(() => {
    let lock = false;
    function go(delta: number) {
      if (lock || length < 2) return;
      lock = true;
      window.setTimeout(() => {
        lock = false;
      }, 180);
      setIndex((cur) => wrap(cur + delta, length));
    }
    function blocked() {
      return document.querySelector("[data-modal-root]") != null;
    }
    function onKey(e: KeyboardEvent) {
      if (blocked()) return;
      const target = e.target as HTMLElement | null;
      const typing = Boolean(
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      );
      if (e.key === "Escape") onClose();
      else if (typing) return;
      else if (e.key === "ArrowDown") {
        e.preventDefault();
        go(1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        go(-1);
      }
    }
    function onWheel(e: WheelEvent) {
      if (blocked()) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-panel-scroll], input, textarea")) return;
      if (Math.abs(e.deltaY) < 8) return;
      e.preventDefault();
      go(e.deltaY > 0 ? 1 : -1);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", onWheel);
    };
  }, [length, onClose]);

  if (!current) return null;

  function onResizeDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const start = isMobile ? e.clientY : e.clientX;
    const startSize = spanRef.current;
    const kind = isMobile ? "height" : "width";
    function move(ev: PointerEvent) {
      const delta = (isMobile ? ev.clientY : ev.clientX) - start;
      const raw = startSize - delta;
      const max = isMobile ? window.innerHeight * 0.78 : Math.min(760, window.innerWidth * 0.52);
      const min = isMobile ? 180 : 320;
      const next = Math.max(min, Math.min(max, raw));
      spanRef.current = next;
      setSpan(next);
    }
    function up() {
      writeInspectorSpan(kind, spanRef.current);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  const face = (card: DeckCard | undefined) => {
    if (!card) return undefined;
    if (!textMode) return undefined;
    return <TextFace card={card} scryfall={details[card.scryfall_id] ?? null} />;
  };

  const scry = details[current.scryfall_id] ?? null;
  const pt = statLine(scry);
  const oracle = scry ? getOracleText(scry).trim() : "";

  return createPortal(
    <div
      className={styles.stage}
      style={isMobile ? undefined : { gridTemplateColumns: `minmax(200px, 240px) minmax(0, 1fr) ${span}px` }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className={styles.rail}>
        <p className={styles.place}>
          {wrap(index, length) + 1} of {length}
          <span>{boardLabel(current.board)}</span>
        </p>
        <h2 className={styles.name}>{current.name}</h2>
        <ManaCost cost={current.mana_cost} size={16} />
        <p className={styles.type}>{current.type_line}</p>
        <dl className={styles.facts}>
          <div>
            <dt>Mana value</dt>
            <dd>{current.cmc ?? "—"}</dd>
          </div>
          {pt ? (
            <div>
              <dt>{pt.label}</dt>
              <dd>{pt.value}</dd>
            </div>
          ) : null}
          {scry?.rarity ? (
            <div>
              <dt>Rarity</dt>
              <dd>{scry.rarity}</dd>
            </div>
          ) : null}
          {scry?.set_name ? (
            <div>
              <dt>Set</dt>
              <dd>{scry.set_name}</dd>
            </div>
          ) : null}
          <div>
            <dt>Copies</dt>
            <dd>{current.quantity}</dd>
          </div>
        </dl>
        <p className={styles.oracleSide}>{oracle || (scry ? "No oracle text." : "Loading text…")}</p>
      </aside>
      <div
        className={styles.preview}
        onClick={(e) => {
          const t = e.target as HTMLElement;
          if (t.closest("img, button, a, article, p")) return;
          onClose();
        }}
      >
      <div className={styles.cardFit}>
      <CardEnlargeOverlay
        embedded
        mode="swipe"
        frontSrc={imageFor(current) || ""}
        frontName={current.name}
        nextSrc={next ? imageFor(next) : undefined}
        prevSrc={prev ? imageFor(prev) : undefined}
        faces={
          textMode
            ? { current: face(current)!, prev: face(prev), next: face(next) }
            : undefined
        }
        compact={isMobile}
        onClose={onClose}
        onSwipeUp={() => setIndex((cur) => wrap(cur + 1, length))}
        onSwipeDown={() => setIndex((cur) => wrap(cur - 1, length))}
        onSwipeLeft={onClose}
        keepOpenOnRight
        leftLabel="Close"
        hint={isMobile ? "Swipe up for the next card" : "Scroll to move · Esc closes"}
      />
      </div>
      {isMobile ? (
        <p className={styles.oracleUnder}>{oracle || (scry ? "No oracle text." : "Loading text…")}</p>
      ) : null}
      </div>
      <aside
        className={`${styles.rail} ${styles.railRight}`}
        style={isMobile ? { height: span, flex: "0 0 auto" } : undefined}
      >
        <div
          className={isMobile ? styles.resizeTop : styles.resizeEdge}
          onPointerDown={onResizeDown}
          role="separator"
          aria-orientation={isMobile ? "horizontal" : "vertical"}
          aria-label={isMobile ? "Resize inspector" : "Resize inspector"}
        />
        <CardInspectorModal
          embed
          initialTab={initialTabFromJump(jump)}
          scryfallId={current.scryfall_id}
          name={current.name}
          imageUrl={imageFor(current)}
          onClose={onClose}
          focusJump={jump}
          focusToken={jumpToken}
          deck={{
            card: current,
            deckId,
            isOwner,
            tags,
            onQty: (delta) => onQty(current, delta),
            onBoard: (board) => onBoard(current, board),
            onRemove: () => onRemove(current),
            onToggleTag: (tag) => onToggleTag(current, tag),
            onCreateTag: async (name) => {
              await onCreateTag(name);
            },
          }}
        />
      </aside>
    </div>,
    document.body
  );
}

function boardLabel(board: DeckBoard): string {
  return BOARDS.find((b) => b.id === board)?.label ?? board;
}

function statLine(card: ScryfallCard | null): { label: string; value: string } | null {
  if (!card) return null;
  if (card.power || card.toughness) {
    return { label: "Power / toughness", value: `${card.power ?? "—"}/${card.toughness ?? "—"}` };
  }
  if (card.loyalty) return { label: "Loyalty", value: card.loyalty };
  if (card.defense) return { label: "Defense", value: card.defense };
  return null;
}

function TextFace({ card, scryfall }: { card: DeckCard; scryfall: ScryfallCard | null }) {
  const pt = statLine(scryfall);
  return (
    <article className={styles.textFace}>
      <h3 className={styles.textName}>{card.name}</h3>
      <ManaCost cost={card.mana_cost} size={15} />
      <p className={styles.textType}>{card.type_line}</p>
      <p className={styles.textStats}>
        Mana value {card.cmc ?? "—"}
        {pt ? ` · ${pt.value}` : ""}
        {scryfall == null ? " · Loading text…" : ""}
      </p>
      <p className={styles.oracle}>{scryfall ? getOracleText(scryfall).trim() || "No oracle text." : ""}</p>
    </article>
  );
}
