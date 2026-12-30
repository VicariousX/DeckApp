import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CardEnlargeOverlay } from "./CardImage";
import { CardInspectorModal } from "./CardInspectorModal";
import { ManaCost } from "./ManaCost";
import { useIsMobile } from "../hooks/useIsMobile";
import { readInspectorSpan, writeInspectorSpan } from "../lib/inspectorPrefs";
import { fetchCardById } from "../lib/scryfallApi";
import { getOracleText, getFaceImage, isMultiCard } from "../utils/scryfall";
import { renderTextWithSymbols } from "../utils/symbols";
import type { ScryfallCard } from "../types/scryfallCard";
import type { DeckBoard, DeckCard, DeckTag } from "../types/deck";
import { initialTabFromJump, type ModalJump } from "./CardContextMenu";
import { haptic } from "../lib/haptics";
import { useArtPicker } from "../hooks/useArtPicker";
import styles from "./DeckScrollStage.module.css";
import artStyles from "./ArtPicker.module.css";

type ReaderMode = "card" | "read" | "name";

function readerSlots(viewH: number, docked = false) {
  if (docked) {
    const nameStrip = 108;
    const readBand = Math.round(Math.min(300, Math.max(210, viewH * 0.38)));
    const nameCeiling = Math.max(120, viewH - nameStrip);
    const readSlot = Math.max(120, Math.min(nameCeiling - 128, viewH - readBand));
    return { nameCeiling, readSlot };
  }
  const chrome = 64;
  const nameStrip = 82;
  const readPreview = Math.round(Math.min(320, Math.max(236, viewH * 0.34)));
  const nameCeiling = Math.max(160, viewH - chrome - nameStrip);
  const readSlot = Math.max(160, Math.min(nameCeiling - 150, viewH - chrome - readPreview));
  return { nameCeiling, readSlot };
}

function stageHeight(docked: boolean) {
  if (!docked || typeof window === "undefined") return window?.innerHeight ?? 800;
  const css = getComputedStyle(document.documentElement);
  const header = parseFloat(css.getPropertyValue("--app-header-h")) || 0;
  const tab = parseFloat(css.getPropertyValue("--app-tab-h")) || 0;
  return Math.max(320, window.innerHeight - header - tab);
}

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
  toolbar?: ReactNode;
  labelFor?: (card: DeckCard) => string;
  onNearEnd?: () => void;
  onIndex?: (index: number) => void;
  focusId?: string | null;
  focusToken?: number;
  ended?: boolean;
  seenCount?: number;
  /** Sit under the site nav so page settings stay reachable. */
  dock?: boolean;
  /** Explore feed: no oracle under the art, and sideways swipes toggle the panel or the target. */
  explore?: boolean;
  inTarget?: (card: DeckCard) => boolean;
  onToggleTarget?: (card: DeckCard) => void;
  onTargetSwipe?: (card: DeckCard, dir: "add" | "remove") => void;
  onArtBridge?: (api: ScrollArtBridge | null) => void;
  /** Opens the card's menu. */
  onContext?: (e: ReactMouseEvent, card: DeckCard) => void;
};

export type ScrollArtBridge = {
  on: boolean;
  setOn: (on: boolean) => void;
  label: string;
  step: (dir: 1 | -1) => void;
  use: () => void;
  saving: boolean;
  saved: boolean;
  signedIn: boolean;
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
  toolbar,
  labelFor,
  onNearEnd,
  onIndex,
  focusId,
  focusToken = 0,
  ended = false,
  seenCount = 0,
  dock = false,
  explore = false,
  inTarget,
  onToggleTarget,
  onTargetSwipe,
  onArtBridge,
  onContext,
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
  const openHeight = useRef(span > 80 ? span : Math.round(window.innerHeight * 0.42));
  const suppressClick = useRef(false);
  const sideSwipe = useRef<{ x: number; y: number; locked: boolean } | null>(null);
  const oracleRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLDivElement>(null);
  const readerMode = useRef<ReaderMode>("card");
  const [oracleBox, setOracleBox] = useState({ needed: 0, line: 18 });
  const [nameNeeded, setNameNeeded] = useState(92);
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
  const indexRef = useRef(index);
  const cardIdRef = useRef<string | undefined>(cards[index]?.id);
  const orderRef = useRef<{ id: string; oracle: string }[] | null>(null);
  const primed = useRef(false);
  const list = useMemo(() => {
    if (explore) return cards;
    if (!orderRef.current) {
      orderRef.current = cards.map((card) => ({ id: card.id, oracle: card.oracle_id.toLowerCase() }));
      return cards;
    }
    const unused = cards.slice();
    const next: DeckCard[] = [];
    const slots: { id: string; oracle: string }[] = [];
    for (const slot of orderRef.current) {
      let at = unused.findIndex((card) => card.id === slot.id);
      if (at < 0) {
        const matches = unused.filter((card) => card.oracle_id.toLowerCase() === slot.oracle);
        if (matches.length === 1) at = unused.indexOf(matches[0]);
      }
      if (at < 0) continue;
      const card = unused.splice(at, 1)[0];
      next.push(card);
      slots.push({ id: card.id, oracle: card.oracle_id.toLowerCase() });
    }
    orderRef.current = slots;
    return next;
  }, [cards, explore]);
  const [holding, setHolding] = useState(false);
  const exploreRef = useRef(explore);
  const nearRef = useRef(onNearEnd);
  const lengthRef = useRef(list.length);
  exploreRef.current = explore;
  nearRef.current = onNearEnd;
  lengthRef.current = list.length;
  const [faceIndex, setFaceIndex] = useState(0);
  const [oracleOpen, setOracleOpen] = useState(false);
  const [sliding, setSliding] = useState(false);
  const [snapPulse, setSnapPulse] = useState(false);
  const [details, setDetails] = useState<Record<string, ScryfallCard | null>>({});

  const length = list.length;
  const current = explore ? list[index] : list[wrap(index, length)];
  const art = useArtPicker(current?.oracle_id);

  useEffect(() => {
    if (!explore || !onArtBridge) return;
    onArtBridge({
      on: art.on,
      setOn: art.setOn,
      label: art.frame ? `${art.index + 1} of ${art.frames.length} · ${art.frame.label}` : "Loading prints…",
      step: art.step,
      use: () => void art.useCurrent(),
      saving: art.saving,
      saved: art.saved,
      signedIn: art.signedIn,
    });
  }, [explore, art.on, art.index, art.frames.length, art.frame?.key, art.frame?.label, art.saving, art.saved, art.signedIn, onArtBridge]);

  useEffect(() => {
    if (!onArtBridge) return;
    return () => onArtBridge(null);
  }, [onArtBridge]);

  useEffect(() => {
    if (!dock) return;
    const max = readerSlots(stageHeight(true), true).nameCeiling;
    if (spanRef.current > max) {
      const next = Math.round(max * 0.42);
      spanRef.current = next;
      setSpan(next);
    }
  }, [dock]);
  const prev = explore ? list[index - 1] : length > 1 ? list[wrap(index - 1, length)] : undefined;
  const next = explore ? list[index + 1] : length > 1 ? list[wrap(index + 1, length)] : undefined;

  useEffect(() => {
    setFaceIndex(0);
  }, [current?.id]);

  useLayoutEffect(() => {
    const name = nameRef.current;
    let nameH = nameNeeded;
    if (name && name.offsetHeight > 48) {
      nameH = name.offsetHeight;
      setNameNeeded((cur) => (cur === nameH ? cur : nameH));
    }
    const el = oracleRef.current;
    if (el) {
      const prevMax = el.style.maxHeight;
      const prevFlex = el.style.flex;
      el.style.maxHeight = "none";
      el.style.flex = "0 0 auto";
      const line = parseFloat(getComputedStyle(el).lineHeight) || 18;
      const needed = el.scrollHeight;
      el.style.maxHeight = prevMax;
      el.style.flex = prevFlex;
      setOracleBox((cur) => (cur.needed === needed && cur.line === line ? cur : { needed, line }));
    }
  });

  useEffect(() => {
    if (explore) return;
    if (length === 0 || index < length - 3) return;
    onNearEnd?.();
  }, [index, length, onNearEnd, explore]);

  useEffect(() => {
    if (primed.current) return;
    const found = list.findIndex((c) => c.id === startId);
    if (found >= 0) {
      primed.current = true;
      setIndex(found);
    }
  }, [startId, list]);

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
    const card = list[index];
    if (!card) return;
    const tracked = cardIdRef.current;
    if (tracked && tracked !== card.id && list.some((item) => item.id === tracked)) return;
    indexRef.current = index;
    cardIdRef.current = card.id;
    if (explore) onIndex?.(index);
  }, [index, list, explore, onIndex]);

  useLayoutEffect(() => {
    if (explore || !primed.current) return;
    const tracked = cardIdRef.current;
    if (!tracked) return;
    const found = list.findIndex((card) => card.id === tracked);
    if (found >= 0 && found !== index) setIndex(found);
  }, [list, explore, index]);

  useEffect(() => {
    if (!explore) return;
    const id = cardIdRef.current;
    if (!id) return;
    const found = list.findIndex((card) => card.id === id);
    if (found >= 0 && found !== indexRef.current) {
      indexRef.current = found;
      setIndex(found);
    }
  }, [list, explore]);

  useEffect(() => {
    if (!explore || !holding) return;
    if (indexRef.current < list.length - 1) {
      const nextIndex = indexRef.current + 1;
      indexRef.current = nextIndex;
      cardIdRef.current = list[nextIndex]?.id;
      setHolding(false);
      setIndex(nextIndex);
    } else if (ended) {
      setHolding(false);
    }
  }, [list, holding, explore, ended]);

  const appliedFocus = useRef(0);
  useEffect(() => {
    if (!explore || !focusToken || !focusId || appliedFocus.current === focusToken) return;
    const found = list.findIndex((card) => card.id === focusId || card.oracle_id === focusId);
    if (found < 0) return;
    appliedFocus.current = focusToken;
    indexRef.current = found;
    cardIdRef.current = list[found]?.id;
    setHolding(false);
    setIndex(found);
  }, [focusToken, focusId, list, explore]);

  const moveRef = useRef<(delta: number) => void>(() => {});
  moveRef.current = (delta: number) => {
    const count = lengthRef.current;
    const cur = indexRef.current;
    haptic(10);
    if (!exploreRef.current) {
      if (count < 2) return;
      const nextIndex = wrap(cur + delta, count);
      indexRef.current = nextIndex;
      cardIdRef.current = list[nextIndex]?.id;
      setIndex(nextIndex);
      return;
    }
    const nextIndex = cur + delta;
    if (nextIndex < 0) return;
    if (nextIndex >= count) {
      setHolding(true);
      nearRef.current?.();
      return;
    }
    setHolding(false);
    indexRef.current = nextIndex;
    cardIdRef.current = list[nextIndex]?.id;
    setIndex(nextIndex);
  };

  useEffect(() => {
    let lock = false;
    function go(delta: number) {
      if (lock) return;
      if (!exploreRef.current && lengthRef.current < 2) return;
      lock = true;
      window.setTimeout(() => {
        lock = false;
      }, 180);
      moveRef.current(delta);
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
      if (target?.closest("[data-panel-scroll], [data-inspector], input, textarea, select")) return;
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
  }, [onClose]);

  if (!current) return null;

  const viewH = stageHeight(dock);
  const hidden = isMobile && span < 24;
  const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
  const line = oracleBox.line || 18;
  const visibleCap = Math.round(line * 2);
  const oracleFits = oracleBox.needed > 0 && oracleBox.needed <= visibleCap + 4;
  const oracleClipPx = oracleBox.needed > 0 ? Math.min(oracleBox.needed, visibleCap) : Math.round(line * 2);
  const slots = readerSlots(viewH, dock);
  const nameCeiling = slots.nameCeiling;
  const readSlot = slots.readSlot;
  const fadeBand = 40;
  const collapsing = isMobile ? clamp01((span - (readSlot - fadeBand)) / fadeBand) : 0;
  const imageOpacity = isMobile ? 1 - collapsing : 1;
  const nameOpacity = isMobile ? collapsing : 0;
  const towardName = isMobile ? clamp01((span - readSlot) / Math.max(48, nameCeiling - readSlot)) : 0;
  const oracleOpacity = isMobile ? (collapsing < 0.05 ? 1 : 1 - towardName) : 0;
  const collapsed = isMobile && nameOpacity > 0.55;
  const reading = collapsed && towardName < 0.45;
  const centerOracle = reading && (oracleBox.needed === 0 || oracleBox.needed < 170);

  function step(delta: number) {
    moveRef.current(delta);
  }

  function showPanel() {
    const next = openHeight.current > 80 ? openHeight.current : Math.round(viewH * 0.42);
    spanRef.current = next;
    setSpan(next);
    writeInspectorSpan("height", next);
  }

  function hidePanel() {
    if (spanRef.current > 80) openHeight.current = spanRef.current;
    spanRef.current = 0;
    setSpan(0);
    writeInspectorSpan("height", 0);
  }

  function togglePanel() {
    if (spanRef.current < 24) showPanel();
    else hidePanel();
  }

  function onResizeDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    suppressClick.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    setSliding(true);
    const start = isMobile ? e.clientY : e.clientX;
    const startSize = spanRef.current;
    if (startSize > 80 && startSize < readSlot - 36) openHeight.current = startSize;
    const kind = isMobile ? "height" : "width";
    const modeAtStart: ReaderMode =
      startSize >= nameCeiling - 20 ? "name" : startSize >= readSlot - 20 ? "read" : "card";
    readerMode.current = modeAtStart;
    const travel = 36;
    function cardHeight() {
      const saved = openHeight.current;
      const ceiling = readSlot - 72;
      if (saved > 80 && saved < ceiling) return saved;
      return Math.min(Math.round(viewH * 0.42), ceiling);
    }
    function pulse() {
      haptic(16);
      setSnapPulse(true);
      window.setTimeout(() => setSnapPulse(false), 320);
    }
    const blockTouch = (ev: TouchEvent) => {
      ev.preventDefault();
    };
    window.addEventListener("touchmove", blockTouch, { capture: true, passive: false });
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    function move(ev: PointerEvent) {
      ev.preventDefault();
      const delta = (isMobile ? ev.clientY : ev.clientX) - start;
      if (!isMobile) {
        const raw = startSize - delta;
        const max = Math.min(760, window.innerWidth * 0.52);
        const next = Math.max(320, Math.min(max, raw));
        spanRef.current = next;
        setSpan(next);
        return;
      }
      const raw = startSize - delta;
      const next = Math.max(0, Math.min(nameCeiling, raw));
      spanRef.current = next;
      setSpan(next);
    }
    function finish(mode: ReaderMode, next: number) {
      readerMode.current = mode;
      spanRef.current = next;
      writeInspectorSpan(kind, next);
      if (mode !== modeAtStart) pulse();
      window.requestAnimationFrame(() => setSpan(next));
    }
    function up() {
      window.removeEventListener("touchmove", blockTouch, true);
      document.documentElement.style.overflow = prevOverflow;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (isMobile) {
        const current = spanRef.current;
        const upward = current - startSize;
        const mid = (readSlot + nameCeiling) / 2;
        if (current < 48) {
          if (startSize > 96) openHeight.current = startSize;
          finish("card", 0);
        } else if (modeAtStart === "name") {
          if (current <= readSlot - 64) finish("card", cardHeight());
          else if (upward < -travel || current <= mid) finish("read", readSlot);
          else finish("name", nameCeiling);
        } else if (modeAtStart === "read") {
          if (upward > travel || current >= mid) finish("name", nameCeiling);
          else if (upward < -travel) finish("card", cardHeight());
          else finish("read", readSlot);
        } else if (current >= mid) {
          if (startSize > 80) openHeight.current = startSize;
          finish("name", nameCeiling);
        } else if (current >= readSlot - 16) {
          if (startSize > 80) openHeight.current = startSize;
          finish("read", readSlot);
        } else {
          openHeight.current = current;
          finish("card", current);
        }
      }
      setSliding(false);
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 350);
    }
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  const face = (card: DeckCard | undefined) => {
    if (!card) return undefined;
    if (!textMode) return undefined;
    return <TextFace card={card} scryfall={details[card.scryfall_id] ?? null} />;
  };

  const scry = details[current.scryfall_id] ?? null;
  const shownFace = scry && isMultiCard(scry) ? scry.card_faces[faceIndex] ?? scry.card_faces[0] : null;
  const backImage = scry && isMultiCard(scry) ? getFaceImage(scry, 1) : "";
  const frontImage = imageFor(current) || (scry ? getFaceImage(scry, 0) : "");
  const canFlip = Boolean(backImage && frontImage && backImage !== frontImage);
  const shownImage = faceIndex > 0 && backImage ? backImage : frontImage;
  const pt = statLine(shownFace ?? scry);
  const oracle = (shownFace?.oracle_text ?? scry?.oracle_text ?? "").trim();
  const displayName = shownFace?.name ?? current.name;
  const displayType = shownFace?.type_line ?? current.type_line;
  const displayCost = shownFace?.mana_cost ?? current.mana_cost;

  return createPortal(
    <div
      className={[styles.stage, sliding ? styles.sliding : "", dock ? styles.stageDocked : ""].filter(Boolean).join(" ")}
      style={isMobile ? undefined : { gridTemplateColumns: `minmax(200px, 240px) minmax(0, 1fr) ${span}px` }}
      onClickCapture={(e) => {
        if (!suppressClick.current) return;
        e.preventDefault();
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (suppressClick.current) return;
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {toolbar ? <div className={styles.topBar}>{toolbar}</div> : null}
      <aside className={styles.rail}>
        <p className={explore ? `${styles.place} ${styles.placeStack}` : styles.place}>
          {explore ? `Seen ${seenCount}` : `${wrap(index, length) + 1} of ${length}`}
          <span>{labelFor?.(current) || (explore ? "" : boardLabel(current.board))}</span>
        </p>
        <h2 className={styles.name}>{displayName}</h2>
        <ManaCost cost={displayCost} size={16} />
        <p className={styles.type}>{displayType}</p>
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
        <p className={styles.oracleSide}>
          {oracle ? renderTextWithSymbols(oracle, 15) : scry ? "No oracle text." : "Loading text…"}
        </p>
      </aside>
      <div
        className={`${styles.preview}${collapsed ? ` ${styles.previewText}` : ""}`}
        style={reading ? { justifyContent: "flex-start" } : undefined}
        onClick={(e) => {
          if (suppressClick.current) return;
          const t = e.target as HTMLElement;
          if (t.closest("img, button, a, article, h2, [data-keep], [data-oracle]")) return;
          e.stopPropagation();
          onClose();
        }}
        onPointerDown={(e) => {
          if (!collapsed) return;
          if ((e.target as HTMLElement).closest("button, a")) return;
          sideSwipe.current = { x: e.clientX, y: e.clientY, locked: false };
        }}
        onPointerMove={(e) => {
          const start = sideSwipe.current;
          if (!start || start.locked) return;
          const dx = e.clientX - start.x;
          const dy = e.clientY - start.y;
          if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
          if (Math.abs(dx) > Math.abs(dy)) {
            start.locked = true;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              /* ignore */
            }
          } else {
            sideSwipe.current = null;
          }
        }}
        onPointerUp={(e) => {
          const start = sideSwipe.current;
          sideSwipe.current = null;
          if (!start || !collapsed) return;
          const dx = e.clientX - start.x;
          const dy = e.clientY - start.y;
          if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
          e.preventDefault();
          e.stopPropagation();
          suppressClick.current = true;
          window.setTimeout(() => {
            suppressClick.current = false;
          }, 300);
          if (explore) {
            if (dx < 0) togglePanel();
            else onToggleTarget?.(current);
            return;
          }
          if (art.on) art.step(dx < 0 ? 1 : -1);
          else step(dx < 0 ? 1 : -1);
        }}
      >
      {explore ? null : (
      <button
        type="button"
        className={artStyles.toggle}
        aria-pressed={art.on}
        onClick={(e) => {
          e.stopPropagation();
          art.setOn((value) => !value);
        }}
      >
        Art
      </button>
      )}
      {nameOpacity > 0.04 && (
        <div
          className={styles.nameHead}
          data-keep=""
          ref={nameRef}
          style={{
            opacity: nameOpacity,
            paddingRight: canFlip && oracleOpacity > 0.25 ? "2.75rem" : undefined,
          }}
        >
          <p className={styles.place}>{explore ? `Seen ${seenCount}` : `${wrap(index, length) + 1} of ${length}`}</p>
          <h2 className={styles.name}>{displayName}</h2>
          <ManaCost cost={displayCost} size={16} />
          <p className={styles.type}>{displayType}</p>
          {canFlip && oracleOpacity > 0.25 && (
            <button
              type="button"
              className={`${styles.flip} ${styles.flipText}`}
              aria-label={faceIndex === 0 ? "Show the other side" : "Show the front"}
              onClick={(e) => {
                e.stopPropagation();
                setFaceIndex((n) => (n === 0 ? 1 : 0));
              }}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 8a8 8 0 0 1 13.7-2.4M20 4v5h-5M20 16a8 8 0 0 1-13.7 2.4M4 20v-5h5"
                />
              </svg>
            </button>
          )}
        </div>
      )}
      {imageOpacity > 0.04 && (
        <div
          className={styles.cardFit}
          onContextMenu={onContext && current ? (e) => onContext(e, current) : undefined}
          style={{
            opacity: imageOpacity,
            flex: "1 1 auto",
            pointerEvents: imageOpacity < 0.45 ? "none" : "auto",
          }}
        >
      {explore && holding && !ended && <div className={styles.incoming} aria-hidden="true" />}
      <CardEnlargeOverlay
        embedded
        mode="swipe"
        frontSrc={(art.on && art.frame ? art.frame.front : shownImage) || ""}
        frontName={displayName}
        nextSrc={next ? imageFor(next) : undefined}
        prevSrc={prev ? imageFor(prev) : undefined}
        faces={
          art.on
            ? undefined
            : textMode
              ? { current: face(current)!, prev: face(prev), next: face(next) }
              : undefined
        }
        compact={isMobile}
        onClose={onClose}
        onSwipeUp={() => step(1)}
        onSwipeDown={() => step(-1)}
        onSwipeRight={
          explore
            ? () => (isMobile ? onToggleTarget?.(current) : onTargetSwipe?.(current, "add"))
            : isMobile
              ? showPanel
              : undefined
        }
        onSwipeLeft={
          explore
            ? () => (isMobile ? togglePanel() : onTargetSwipe?.(current, "remove"))
            : isMobile
              ? hidePanel
              : undefined
        }
        onArtStep={!explore && art.on ? art.step : undefined}
        keepOpenOnRight
        rightLabel={explore ? (isMobile ? (inTarget?.(current) ? "Remove" : "Add") : "Add") : "Open"}
        leftLabel={explore ? (isMobile ? (hidden ? "Open" : "Hide") : "Remove") : "Hide"}
        hint={
          explore
            ? isMobile
              ? "Swipe left to show or hide the panel · right to add or remove"
              : "Drag right to add · left to remove"
            : art.on && art.frame
              ? `${art.index + 1} of ${art.frames.length} · ${art.frame.label}`
              : ""
        }
        corner={
          <>
            {!explore && art.on && art.frame && (
              <button
                type="button"
                className={artStyles.use}
                disabled={!art.signedIn || art.saving}
                onClick={(e) => {
                  e.stopPropagation();
                  void art.useCurrent();
                }}
              >
                {art.saved ? "Saved" : art.saving ? "Saving…" : "Use this art"}
              </button>
            )}
            {canFlip && !art.on ? (
            <button
              type="button"
              className={styles.flip}
              aria-label={faceIndex === 0 ? "Show the other side" : "Show the front"}
              onClick={(e) => {
                e.stopPropagation();
                setFaceIndex((n) => (n === 0 ? 1 : 0));
              }}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 8a8 8 0 0 1 13.7-2.4M20 4v5h-5M20 16a8 8 0 0 1-13.7 2.4M4 20v-5h5"
                />
              </svg>
            </button>
            ) : null}
          </>
        }
      />
        </div>
      )}
      {isMobile && oracleOpacity > 0.04 && (!explore || collapsing > 0.35) && (
        <div
          ref={oracleRef}
          className={`${styles.oracleUnder}${!collapsed && !oracleFits && !oracleOpen ? ` ${styles.oracleClip}` : ""}`}
          data-oracle=""
          data-panel-scroll=""
          data-keep=""
          style={{
            opacity: oracleOpacity,
            flex: reading ? "1 1 auto" : "0 1 auto",
            display: reading ? "flex" : undefined,
            flexDirection: reading ? "column" : undefined,
            justifyContent: centerOracle ? "center" : undefined,
            minHeight: 0,
            maxHeight: !collapsed
              ? oracleOpen && !oracleFits
                ? Math.min(oracleBox.needed || visibleCap, Math.round(viewH * 0.42))
                : oracleClipPx
              : towardName > 0.82
                ? 0
                : undefined,
            overflow: !collapsed && !oracleFits && !oracleOpen ? "hidden" : "auto",
            cursor: !collapsed && !oracleFits ? "pointer" : undefined,
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (collapsed || oracleFits) return;
            setOracleOpen((open) => !open);
          }}
        >
          <div className={styles.oracleBody}>
            {oracle ? renderTextWithSymbols(oracle, 15) : scry ? "No oracle text." : "Loading text…"}
          </div>
        </div>
      )}
      </div>
      <aside
        className={`${styles.rail} ${styles.railRight}${hidden ? ` ${styles.panelShut}` : ""}`}
        data-inspector=""
        style={
          !isMobile
            ? undefined
            : { height: Math.max(span, 0), flex: "0 0 auto" }
        }
      >
        <div
          className={`${isMobile ? styles.resizeTop : styles.resizeEdge}${snapPulse ? ` ${styles.handlePulse}` : ""}`}
          data-no-haptic=""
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
          deck={
            deckId
              ? {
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
                }
              : undefined
          }
        />
      </aside>
    </div>,
    dock ? document.getElementById("root") ?? document.body : document.body
  );
}

function boardLabel(board: DeckBoard): string {
  return BOARDS.find((b) => b.id === board)?.label ?? board;
}

function statLine(card: { power?: string; toughness?: string; loyalty?: string; defense?: string } | null): { label: string; value: string } | null {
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
      <p className={styles.oracle}>
        {scryfall ? renderTextWithSymbols(getOracleText(scryfall).trim() || "No oracle text.", 15) : ""}
      </p>
    </article>
  );
}
