import {
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Link } from "react-router-dom";
import { useArtPreferences } from "../auth/ArtPreferencesProvider";
import { fetchCardById, fetchRulings, peekCard, type ScryfallRuling } from "../lib/scryfallApi";
import { cardArtPublicUrl } from "../services/cardArtService";
import type { ScryfallCard } from "../types/scryfallCard";
import { getFaceImage, isMultiCard } from "../utils/scryfall";
import { CardImage } from "./CardImage";
import { CardTools, type TileTools } from "./CardTools";
import { WithAddTools } from "./inspector/ModalAdd";
import { Modal } from "./Modal";
import { readImageShown, writeImageShown } from "../lib/inspectorPrefs";
import { isTopOverlay } from "../lib/overlayManager";
import { useIsMobile } from "../hooks/useIsMobile";
import {
  ArtworkTab,
  ART_SUBS,
  CollectionsTab,
  DeckTab,
  DrawersTab,
  InfoTab,
  INFO_SUBS,
  MechanicsTab,
  SubTabRail,
  type CardInspectorCollectionControls,
  type CardInspectorDeckControls,
  type CardInspectorDrawerControls,
  type InspectorTab,
  type InspectorTabId,
} from "./inspector";
import { initialTabFromJump, type ModalJump } from "./CardContextMenu";
import styles from "./CardInspectorModal.module.css";

export type {
  CardInspectorDeckControls,
  CardInspectorDrawerControls,
  CardInspectorCollectionControls,
  InspectorTabId,
} from "./inspector";

type TabId = InspectorTabId;

const NO_TAGS: string[] = [];

type Props = {
  scryfallId: string;
  name?: string;
  imageUrl?: string;
  imageUrlBack?: string;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  deck?: CardInspectorDeckControls;
  drawer?: CardInspectorDrawerControls;
  collection?: CardInspectorCollectionControls;
  initialTab?: TabId;
  initialInfoSub?: "details" | "rulings";
  initialArtSub?: "upload" | "prints" | "proxy";
  onTabChange?: (
    tab: TabId,
    infoSub: "details" | "rulings",
    artSub: "upload" | "prints" | "proxy"
  ) => void;
  /** The page's own add tools. Without them the modal asks where the card should go. */
  tools?: TileTools;
  /** Wide deck page: panel on the right instead of a covering dialog. */
  dock?: boolean;
  /** Render the tabs in place. The parent owns the card, the scrim, and closing. */
  embed?: boolean;
  /** Changes when the parent asks for a specific tab. Scrolling cards does not. */
  focusJump?: ModalJump;
  focusToken?: number;
};

export function CardInspectorModal({
  scryfallId,
  name,
  imageUrl,
  imageUrlBack,
  onClose,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
  deck,
  drawer,
  collection,
  initialTab = "info",
  initialInfoSub = "details",
  initialArtSub = "prints",
  onTabChange,
  tools,
  dock = false,
  embed = false,
  focusJump,
  focusToken,
}: Props) {
  const isMobile = useIsMobile();
  // A touch screen has nothing to hover with, so there the tools stay out.
  const [canHover] = useState(() => window.matchMedia("(hover: hover)").matches);
  const [onCard, setOnCard] = useState(false);
  const leaving = useRef(0);
  useEffect(() => () => window.clearTimeout(leaving.current), []);
  const wakeTools = () => {
    window.clearTimeout(leaving.current);
    setOnCard(true);
  };
  const restTools = () => {
    window.clearTimeout(leaving.current);
    leaving.current = window.setTimeout(() => setOnCard(false), 160);
  };
  const docked = dock && !isMobile;
  useEffect(() => {
    if (!docked) return;
    document.body.classList.add("deck-inspector-dock");
    return () => document.body.classList.remove("deck-inspector-dock");
  }, [docked]);
  const { artByOracleId, preferredPrintings, artRevision } = useArtPreferences();
  const [failed, setFailed] = useState<{ id: string; message: string } | null>(null);
  const [, readAgain] = useReducer((n: number) => n + 1, 0);
  // Read during render, so moving to another card never shows the last one's details.
  const baseCard = peekCard(scryfallId);
  const art = baseCard ? artByOracleId.get((baseCard.oracle_id ?? baseCard.id).toLowerCase()) : undefined;
  const preferredId = art?.preferred_scryfall_id ? String(art.preferred_scryfall_id).toLowerCase() : null;
  const preferred: ScryfallCard | null =
    !baseCard || !preferredId || preferredId === baseCard.id.toLowerCase()
      ? baseCard
      : preferredPrintings.get(preferredId) ?? peekCard(preferredId);
  const displayCard = preferred ?? baseCard;
  const error = !baseCard && failed?.id === scryfallId ? failed.message : null;
  const loading = !baseCard && !error;
  // Custom art first, then the preferred printing, then the picture the page already shows.
  const customFront = art?.custom_front_path ? cardArtPublicUrl(art.custom_front_path) : "";
  const customBack = art?.custom_back_path ? cardArtPublicUrl(art.custom_back_path) : "";
  const frontSrc =
    customFront || (preferred && getFaceImage(preferred, 0)) || imageUrl || (baseCard && getFaceImage(baseCard, 0)) || undefined;
  const backSrc =
    customBack || (displayCard && isMultiCard(displayCard) && getFaceImage(displayCard, 1)) || imageUrlBack || undefined;
  const [active, setActive] = useState<TabId>(initialTab);
  const [subByTab, setSubByTab] = useState<Record<string, string>>({
    info: initialInfoSub,
    artwork: initialArtSub,
  });
  const infoSub = (subByTab.info ?? "details") as "details" | "rulings";
  const artSub = (subByTab.artwork ?? "prints") as "upload" | "prints" | "proxy";
  const [imageOpen, setImageOpen] = useState(readImageShown);
  const tabSwipe = useRef<{ x: number; y: number } | null>(null);
  const panelSwipe = useRef<{ x: number; y: number; axis: "x" | "y" | null } | null>(null);
  const cardNatural = useRef<HTMLDivElement | null>(null);
  const barDrag = useRef<{ y: number; h: number; max: number } | null>(null);
  const [cardReveal, setCardReveal] = useState<number | null>(null);

  function setSub(tabId: string, subId: string) {
    setSubByTab((prev) => (prev[tabId] === subId ? prev : { ...prev, [tabId]: subId }));
  }

  useEffect(() => {
    onTabChange?.(active, infoSub, artSub);
  }, [active, infoSub, artSub, onTabChange]);
  const [rulings, setRulings] = useState<ScryfallRuling[]>([]);
  const [rulingsError, setRulingsError] = useState<string | null>(null);
  const [rulingsLoading, setRulingsLoading] = useState(false);
  const [usefulIn, setUsefulIn] = useState<{ oracle: string; tags: string[] } | null>(null);
  const panelMotion = useRef<HTMLDivElement>(null);
  const panelMotionSeen = useRef<string | null>(null);
  const DEFAULT_MODAL_SIZE = { w: 860, h: 700 };
  /** Fixed until the user drags the resize handle. */
  const [modalSize, setModalSize] = useState(DEFAULT_MODAL_SIZE);
  const resizing = useRef<null | {
    startX: number;
    startY: number;
    startW: number;
    startH: number;
  }>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);

  const card = displayCard;
  const oracle = card ? (card.oracle_id ?? card.id).toLowerCase() : null;
  const usefulInTags = usefulIn && usefulIn.oracle === oracle ? usefulIn.tags : NO_TAGS;
  /** The Drawers tab reads nothing until it is opened, then keeps its place for that card. */
  const [drawersFor, setDrawersFor] = useState<string | null>(null);
  if (active === "drawers" && drawersFor !== scryfallId) setDrawersFor(scryfallId);
  const drawersOpened = drawersFor === scryfallId;
  const twoFaced = Boolean(displayCard && isMultiCard(displayCard) && frontSrc && backSrc && frontSrc !== backSrc);
  const [flippedId, setFlippedId] = useState<string | null>(null);
  const flipped = flippedId === scryfallId;
  const displayName = card?.name ?? name ?? "Card";

  const tabs = useMemo<InspectorTab[]>(() => {
    return [
      {
        id: "info",
        label: "Info",
        subTabs: INFO_SUBS,
        render: (subId) => (
          <InfoTab
            subId={subId ?? "details"}
            onSelectSub={(id) => setSub("info", id)}
            displayCard={displayCard}
            displayName={displayName}
            scryfallId={scryfallId}
            frontSrc={frontSrc}
            loading={loading}
            error={error}
            onClose={onClose}
            rulings={rulings}
            rulingsLoading={rulingsLoading}
            rulingsError={rulingsError}
          />
        ),
      },
      {
        id: "deck",
        label: "Deck",
        render: () => (
          <DeckTab
            deck={deck}
            scryfallId={scryfallId}
            oracleId={card?.oracle_id}
            name={displayName}
            typeLine={card?.type_line}
            onRemove={handleRemove}
          />
        ),
      },
      {
        id: "drawers",
        label: "Drawers",
        keepMounted: true,
        titleExtra: (
          <Link to="/drawers" className={styles.manageLink} onClick={onClose}>
            Manage drawers →
          </Link>
        ),
        render: () => (
          <DrawersTab
            card={card}
            usefulInTags={usefulInTags}
            onUsefulInChange={(tags) => oracle && setUsefulIn({ oracle, tags })}
            drawer={drawer}
          />
        ),
      },
      {
        id: "collections",
        label: "Collections",
        titleExtra: (
          <Link to="/collections" className={styles.manageLink} onClick={onClose}>
            Manage collections →
          </Link>
        ),
        render: () => (
          <CollectionsTab
            card={card}
            name={displayName}
            collection={collection}
          />
        ),
      },
      {
        id: "mechanics",
        label: "Mechanics",
        render: () => <MechanicsTab card={card} />,
      },
      {
        id: "artwork",
        label: "Artwork",
        subTabs: ART_SUBS,
        render: (subId) => (
          <ArtworkTab
            subId={subId ?? "prints"}
            onSelectSub={(id) => setSub("artwork", id)}
            card={card}
          />
        ),
      },
    ];
    // handleRemove is stable enough for this list; card identity drives content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    displayCard,
    displayName,
    scryfallId,
    frontSrc,
    loading,
    error,
    onClose,
    rulings,
    rulingsLoading,
    rulingsError,
    deck,
    drawer,
    collection,
    card,
    usefulInTags,
  ]);

  const activeIndex = Math.max(
    0,
    tabs.findIndex((t) => t.id === active)
  );
  const activeTab = tabs[activeIndex];
  const activeSub = activeTab?.subTabs
    ? subByTab[activeTab.id] ?? activeTab.subTabs[0]?.id ?? ""
    : "";

  useEffect(() => {
    const el = panelMotion.current;
    const next = `${active}:${activeSub}`;
    const prev = panelMotionSeen.current;
    panelMotionSeen.current = next;
    if (!el || prev == null || prev === next) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const [prevTab, prevSub] = prev.split(":");
    const tabIds = tabs.map((t) => String(t.id));
    const tabChange = prevTab !== active;
    const dir = tabChange
      ? tabIds.indexOf(active) < tabIds.indexOf(prevTab) ? -1 : 1
      : (activeTab?.subTabs?.map((s) => s.id).indexOf(activeSub) ?? 0) <
          (activeTab?.subTabs?.map((s) => s.id).indexOf(prevSub) ?? 0)
        ? -1
        : 1;
    const frames: Keyframe[] = tabChange
      ? [
          { opacity: 0, transform: `translateX(${dir * 12}%)` },
          { opacity: 1, transform: "translateX(0)" },
        ]
      : [
          { opacity: 0, transform: `translateY(${dir * 42}px)` },
          { opacity: 1, transform: "translateY(0)" },
        ];
    el.animate(frames, {
      duration: tabChange ? 820 : 700,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)",
    });
  }, [active, activeSub, activeTab, tabs]);

  useEffect(() => {
    if (!tabs.some((t) => t.id === active)) setActive("info");
  }, [tabs, active]);

  useEffect(() => {
    setRulings([]);
    setRulingsError(null);
  }, [scryfallId]);

  useEffect(() => {
    if (active !== "info" || infoSub !== "rulings") return;
    const id = (displayCard ?? baseCard)?.id ?? scryfallId;
    if (!id) return;
    let cancelled = false;
    setRulingsLoading(true);
    setRulingsError(null);
    const oracle =
      (displayCard ?? baseCard)?.oracle_id ??
      (displayCard ?? baseCard)?.id ??
      id;
    void fetchRulings(id, oracle).then(({ rulings: list, error: err }) => {
      if (cancelled) return;
      setRulingsLoading(false);
      if (err) {
        setRulingsError(err);
        setRulings([]);
        return;
      }
      setRulings(list);
    });
    return () => {
      cancelled = true;
    };
  }, [active, infoSub, scryfallId, displayCard, baseCard]);

  // Each answer lands in the card cache, which the render above reads from.
  useEffect(() => {
    const missing = !baseCard ? scryfallId : !preferred ? preferredId : null;
    if (!missing) return;
    let cancelled = false;
    void fetchCardById(missing).then(({ card: found, error: err }) => {
      if (cancelled) return;
      if (found) readAgain();
      else if (missing === scryfallId) setFailed({ id: scryfallId, message: err ?? "Could not load card details." });
    });
    return () => {
      cancelled = true;
    };
  }, [scryfallId, baseCard, preferred, preferredId]);

  // Load Useful-in tags for the Drawers tab
  useEffect(() => {
    if (!oracle || !drawersOpened) return;
    let cancelled = false;
    (async () => {
      const { supabase } = await import("../lib/supabaseClient");
      const { data } = await supabase
        .from("user_cards")
        .select("useful_in")
        .eq("oracle_id", oracle)
        .maybeSingle();
      if (cancelled) return;
      setUsefulIn({ oracle, tags: (data as { useful_in?: string[] | null } | null)?.useful_in ?? [] });
    })();
    return () => {
      cancelled = true;
    };
  }, [oracle, drawersOpened]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable)
      );
      if (typing) return;
      const side = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      // Beside a deck's cards, up and down already change the card, so left and right take the tabs.
      if (embed) {
        if (!side) return;
        e.preventDefault();
        const next = Math.min(tabs.length - 1, Math.max(0, activeIndex + side));
        if (next !== activeIndex) setActive(tabs[next].id);
        return;
      }
      if (!isTopOverlay(shellRef.current)) return;
      if (side) {
        e.preventDefault();
        if (side < 0 && hasPrev) onPrev?.();
        if (side > 0 && hasNext) onNext?.();
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        shiftVertical(-1);
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        shiftVertical(1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    hasPrev,
    hasNext,
    onPrev,
    onNext,
    onClose,
    activeIndex,
    tabs,
    active,
    artSub,
    infoSub,
    embed,
  ]);

  useEffect(() => {
    if (!embed || focusToken == null) return;
    const jump = focusJump ?? "info";
    selectTab(initialTabFromJump(jump));
    if (jump === "info:rulings") setSub("info", "rulings");
    if (jump === "artwork:upload") setSub("artwork", "upload");
    else if (jump === "artwork:proxy") setSub("artwork", "proxy");
    else if (jump === "artwork" || jump === "artwork:prints") setSub("artwork", "prints");
  }, [embed, focusToken, focusJump]);

  // Mobile back and Escape are handled by the overlay manager (via Modal).
  // Desktop mouse back/forward moves cards.
  useEffect(() => {
    if (isMobile || embed) return;
    function onMouseButton(e: MouseEvent) {
      if (e.button !== 3 && e.button !== 4) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.button === 3 && hasPrev && onPrev) onPrev();
      if (e.button === 4 && hasNext && onNext) onNext();
    }
    window.addEventListener("mouseup", onMouseButton, true);
    window.addEventListener("auxclick", onMouseButton, true);
    return () => {
      window.removeEventListener("mouseup", onMouseButton, true);
      window.removeEventListener("auxclick", onMouseButton, true);
    };
  }, [isMobile, hasPrev, hasNext, onPrev, onNext]);

  function selectTab(id: TabId) {
    if (id === active) return;
    setActive(id);
  }

  function onResizePointerDown(e: ReactPointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const el = shellRef.current?.parentElement; // .modal
    const rect = (el ?? shellRef.current)?.getBoundingClientRect();
    if (!rect) return;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    resizing.current = {
      startX: e.clientX,
      startY: e.clientY,
      startW: modalSize.w,
      startH: modalSize.h,
    };
  }

  useEffect(() => {
    function onMove(e: PointerEvent) {
      if (!resizing.current) return;
      const r = resizing.current;
      const w = Math.max(520, Math.min(window.innerWidth - 24, r.startW + (e.clientX - r.startX)));
      const h = Math.max(420, Math.min(window.innerHeight - 24, r.startH + (e.clientY - r.startY)));
      setModalSize({ w, h });
    }
    function onUp() {
      resizing.current = null;
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, []);

  function handleRemove() {
    if (!deck) return;
    deck.onRemove();
    if (hasNext && onNext) onNext();
    else onClose();
  }

  function shiftVertical(dir: -1 | 1) {
    const tab = tabs[activeIndex];
    const subs = tab?.subTabs;
    if (subs && subs.length) {
      const cur = subByTab[tab.id] ?? subs[0].id;
      const idx = Math.max(0, subs.findIndex((s) => s.id === cur));
      const nextIdx = idx + dir;
      if (nextIdx >= 0 && nextIdx < subs.length) {
        setSub(tab.id, subs[nextIdx].id);
        return;
      }
    }
    const next = Math.min(tabs.length - 1, Math.max(0, activeIndex + dir));
    selectTab(tabs[next].id);
  }

  /** Escape leaves the field being typed in, and only then the card. */
  function onFieldEscape(e: ReactKeyboardEvent) {
    if (e.key !== "Escape" || !(e.target instanceof HTMLElement) || !e.currentTarget.contains(e.target)) return;
    e.stopPropagation();
    e.target.blur();
  }

  const several = hasPrev || hasNext;
  const prevButton = (
    <button type="button" className={styles.navBtn} disabled={!hasPrev} onClick={onPrev} aria-label="Previous card">
      ← Prev
    </button>
  );
  const nextButton = (
    <button type="button" className={styles.navBtn} disabled={!hasNext} onClick={onNext} aria-label="Next card">
      Next →
    </button>
  );
  /** The same tools as on a card in search. Always the rail: the space beside the card is free. */
  const cardTools = (own: TileTools) => (
    <CardTools
      tools={own}
      name={displayName}
      open={!canHover || onCard}
      layout="rail"
      side="right"
      onFlip={isMobile && twoFaced ? () => setFlippedId(flipped ? null : scryfallId) : undefined}
    />
  );

  const shell = (
      <div
        className={`${styles.shell}${embed ? ` ${styles.embed}` : ""}`}
        ref={shellRef}
        data-own-escape=""
        onKeyDown={onFieldEscape}
      >
        {embed ? null : isMobile ? (
          <div className={styles.mobileNav}>
            {prevButton}
            <button type="button" className={styles.closeText} onClick={onClose}>
              Close
            </button>
            {nextButton}
          </div>
        ) : (
          <div className={styles.navRow}>
            <span className={styles.navHint}>{several ? "← → cards · ↑ ↓ tabs · Esc" : "↑ ↓ tabs · Esc"}</span>
            {several ? prevButton : null}
            {several ? nextButton : null}
            <button type="button" className={styles.navClose} onClick={onClose} aria-label="Close">
              ✕
            </button>
          </div>
        )}

        <div className={styles.layout}>
          {embed ? null : (
          <div
            className={`${styles.visual}${
              !isMobile && !imageOpen ? ` ${styles.visualCollapsed}` : ""
            }`}
          >
            <div
              className={styles.cardClip}
              style={isMobile && cardReveal != null ? { height: cardReveal } : undefined}
            >
              <div className={styles.cardRow} ref={cardNatural}>
                <div
                  className={`${styles.cardFace}${twoFaced && !isMobile ? ` ${styles.cardFacePair}` : ""}`}
                  // Reaching the card with Tab brings its tools out too, so the keyboard can use them.
                  tabIndex={canHover ? 0 : undefined}
                  role="group"
                  aria-label={displayName}
                  onPointerEnter={wakeTools}
                  onPointerLeave={restTools}
                  onFocus={wakeTools}
                  onBlur={restTools}
                >
                  <div className={styles.cardArt}>
                  {displayCard ? (
                    <CardImage
                      key={`${displayCard.id}:${artRevision}`}
                      card={displayCard}
                      overrideFrontSrc={frontSrc}
                      overrideBackSrc={backSrc}
                      bothLayout="stack"
                      view={isMobile || !twoFaced ? (flipped ? "back" : "front") : undefined}
                      tilt
                      hideFaceBadge
                      hideControls
                    />
                  ) : frontSrc ? (
                    <img src={frontSrc} alt={displayName} className={styles.image} />
                  ) : (
                    <div className={styles.imagePlaceholder}>{loading ? "Loading…" : displayName}</div>
                  )}
                  </div>
                  {displayCard ? (
                    tools ? cardTools(tools) : <WithAddTools card={displayCard}>{cardTools}</WithAddTools>
                  ) : null}
                </div>
              </div>
            </div>
            {isMobile ? (
              <div
                className={`${styles.dragBar}${cardReveal === 0 ? ` ${styles.dragBarClosed}` : ""}`}
                role="separator"
                aria-orientation="horizontal"
                aria-label={cardReveal === 0 ? "Show card" : "Resize card"}
                onPointerDown={(e) => {
                  const max = cardNatural.current?.offsetHeight ?? 0;
                  const current = cardReveal ?? max;
                  barDrag.current = { y: e.clientY, h: current, max };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  const start = barDrag.current;
                  if (!start) return;
                  const next = Math.max(0, Math.min(start.max, start.h + (e.clientY - start.y)));
                  setCardReveal(next);
                }}
                onPointerUp={() => {
                  const start = barDrag.current;
                  barDrag.current = null;
                  if (!start) return;
                  setCardReveal((cur) => {
                    if (cur == null) return null;
                    if (cur <= 28) return 0;
                    if (start.max - cur <= 28) return null;
                    return cur;
                  });
                }}
                onPointerCancel={() => {
                  barDrag.current = null;
                }}
              >
                {cardReveal === 0 ? (
                  <em className={styles.dragName}>{displayName}</em>
                ) : (
                  <span />
                )}
              </div>
            ) : null}
          </div>
          )}

          {embed || isMobile ? null : (
            <button
              type="button"
              className={`btn-icon ${styles.seam}`}
              onClick={() => {
                const next = !imageOpen;
                setImageOpen(next);
                writeImageShown(next);
              }}
              aria-label={imageOpen ? "Hide card" : "Show card"}
              title={imageOpen ? "Hide card" : "Show card"}
            >
              {imageOpen ? "‹" : "›"}
            </button>
          )}

          <div className={styles.body}>
            <div
              className={styles.tabBar}
              role="tablist"
              onPointerDown={(e) => {
                if (!isMobile || embed) return;
                tabSwipe.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerUp={(e) => {
                const start = tabSwipe.current;
                tabSwipe.current = null;
                if (!isMobile || !start) return;
                const dx = e.clientX - start.x;
                const dy = e.clientY - start.y;
                if (dy < -64 && Math.abs(dy) > Math.abs(dx) + 8) onClose();
              }}
              onPointerCancel={() => {
                tabSwipe.current = null;
              }}
            >
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={t.id === active}
                  className={t.id === active ? styles.tabBtnOn : styles.tabBtn}
                  onClick={() => selectTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div
              className={styles.tabPanel}
              role="tabpanel"
              onPointerDown={(e) => {
                if (!isMobile) return;
                const t = e.target as HTMLElement;
                if (t.closest("input, textarea, select, button, a")) return;
                panelSwipe.current = { x: e.clientX, y: e.clientY, axis: null };
              }}
              onPointerMove={(e) => {
                const start = panelSwipe.current;
                if (!start || start.axis) return;
                const dx = e.clientX - start.x;
                const dy = e.clientY - start.y;
                if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
                start.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
              }}
              onPointerUp={(e) => {
                const start = panelSwipe.current;
                panelSwipe.current = null;
                if (!start || start.axis !== "x") return;
                const dx = e.clientX - start.x;
                if (Math.abs(dx) < 48) return;
                const dir = dx < 0 ? 1 : -1;
                const next = Math.min(tabs.length - 1, Math.max(0, activeIndex + dir));
                if (next !== activeIndex) selectTab(tabs[next].id);
              }}
              onPointerCancel={() => {
                panelSwipe.current = null;
              }}
            >
              <div className={styles.tabPanelTitle}>
                <span>{activeTab?.label}</span>
                {activeTab?.titleExtra}
              </div>
              {activeTab?.subTabs && activeTab.subTabs.length > 0 && (
                <SubTabRail
                  subTabs={activeTab.subTabs}
                  active={subByTab[activeTab.id] ?? activeTab.subTabs[0].id}
                  onSelect={(id) => setSub(activeTab.id, id)}
                />
              )}

              {tabs.map((tab) => {
                if (tab.id !== active && !(tab.keepMounted && drawersOpened)) return null;
                const subId = tab.subTabs
                  ? subByTab[tab.id] ?? tab.subTabs[0]?.id ?? null
                  : null;
                const hidden = tab.keepMounted && tab.id !== active;
                return (
                  <div
                    // A new card starts at the top with empty fields. Beside a deck the panel stays as it was.
                    key={embed ? tab.id : `${tab.id}:${scryfallId}`}
                    ref={tab.id === active ? panelMotion : undefined}
                    className={styles.panelScroll}
                    data-panel-scroll=""
                    hidden={hidden || undefined}
                    style={hidden ? { display: "none" } : undefined}
                  >
                    {tab.render(subId)}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        {embed ? null : (
          <div
            className={styles.resizeHandle}
            onPointerDown={onResizePointerDown}
            title="Drag to resize"
          />
        )}
      </div>
  );

  if (embed) return shell;
  return (
    <Modal
      onClose={onClose}
      hideClose
      dock={docked}
      style={
        isMobile || docked
          ? undefined
          : {
              width: modalSize.w,
              height: modalSize.h,
              maxWidth: "none",
              maxHeight: "none",
            }
      }
    >
      {shell}
    </Modal>
  );
}
