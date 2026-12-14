import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type DragEvent as ReactDragEvent,
  type ReactNode,
  type SetStateAction,
} from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { Button } from "../components/Button";
import { useAuth } from "../auth/AuthProvider";
import { useArtPreferences } from "../auth/ArtPreferencesProvider";
import { ManaCost } from "../components/ManaCost";
import { fetchCardById, fetchCardSuggestions, fetchCollectionByIds, fetchNamedCard, fetchTokenAutocomplete, type CardSuggestion } from "../lib/scryfallApi";
import { parseExternalCardDrop } from "../lib/cardDrag";
import { getFaceImage, getOracleText, isMultiCard } from "../utils/scryfall";
import {
  getTabViewPrefs,
  setTabViewPrefs,
  getListColumnLayout,
  setLastViewedDeck,
  type BuilderTabKey,
  type CardSortKey,
  type DeckGroupMode,
  type DeckViewMode,
  type ListColumnLayout,
} from "../lib/deckPreferences";
import { ensureUserCardFromScryfall } from "../services/userCardService";
import { hydrateProfileLibrary } from "../services/profileLibrary";
import { useDeckCardHover } from "../hooks/useDeckCardHover";
import { useIsMobile } from "../hooks/useIsMobile";
import { useListColumns } from "../hooks/useListColumns";
import { useDeckCardActions } from "../hooks/useDeckCardActions";
import { CardHoverPreview } from "../components/CardHoverPreview";
import { CardInspectorModal } from "../components/CardInspectorModal";
import { CardEnlargeOverlay } from "../components/CardImage";
import {
  CardContextMenu,
  modalJumpFromState,
  initialTabFromJump,
  type ModalJump,
} from "../components/CardContextMenu";
import {
  ImageDndProvider,
  DraggableStackCard,
  DroppableRegion,
  cardDragId,
  listColDropId,
  listColNewDropId,
  boardDropId,
  groupDropId,
  stopDndPropagation,
  type DropTarget,
  type MobileDropZone,
} from "../components/ImageDeckDnd"
import { RateLimitedImg } from "../components/RateLimitedImg";
import { StackCards } from "../components/StackCards";
import { DrawerPanel } from "../components/DrawerPanel";
import { BulkCardImport, type BulkResolvedEntry } from "../components/BulkCardImport";
import { TextExportMenu } from "../components/TextExportMenu";
import type { ScryfallCard } from "../types/scryfallCard";
import { DeckStatsPanel } from "../components/DeckStatsPanel";
import {
  generateDeckTokens,
  loadDeckTokens,
  saveDeckTokens,
  tokenImage,
  type DeckToken,
  type TokenKind,
} from "../lib/deck/deckTokens";
import {
  buildGroups,
  filterCards,
  isBasicLand,
  sortCards,
  type CardFilterFacts,
  type CardGroup,
} from "../lib/deck/boardHelpers";
import type { ExportSection } from "../lib/cards/exportCardList";
import type { DrawerCardView } from "../types/drawer";
import {
  colorIdentityFromManaCost,
  normalizeColorIdentity,
  type ColorLetter,
} from "../lib/cards/cardSort";
import {
  addCardToDeck,
  addCardsToDeck,
  cloneDeck,
  createDeckTag,
  deleteDeckTag,
  renameDeckTag,
  fetchDeckDetail,
  peekDeckDetail,
  peekDeckImages,
  rememberDeckDetail,
  rememberDeckImages,
  removeCardFromDeck,
  reorderBoardCards,
  replaceDeckCards,
  setCardBoard,
  setCardQuantity,
  setCardTag,
  setDeckComplete,
  stackDeckCards,
  syncDeckColor,
  updateDeck,
} from "../services/deckService";
import { applyDrawerNameTags, ensureProfileTags } from "../services/profileTags";
import { loadSearchTargets, setTargetable } from "../services/searchTargetService";
import { branchTree, loadBranchParent, loadHistory, rememberBranchNode, rememberDeck, renameBranchLabel, saveBranchParent, type DeckSnapshot } from "../services/deckHistory";
import { CopyReadyDialog } from "../components/CopyReadyDialog";
import { ColorPips } from "../components/ColorPips";
import type { DeckBoard, DeckCard, DeckDetail, DeckTag } from "../types/deck";
import { checkDeck, type CardLegality, type LegalityIssue } from "../lib/formats/checkLegality";
import { LegalityDropdown } from "../components/LegalityDropdown";
import { PanelTabs, type PanelTab } from "../components/PanelTabs";
import { FlowPanel } from "../layout/FlowPanel";
import { DeckToolbar } from "../components/DeckToolbar";
import { AddCardRow } from "../components/AddCardRow";
import { DeckToolRow } from "../components/DeckToolRow";
import { DeckSearchDockHost } from "../components/DeckSearchDockHost";
import { DeckImageView } from "../components/DeckImageView";
import { DeckTextView } from "../components/DeckTextView";
import { DeckCardActions } from "../components/DeckCardActions";
import { DeckTagsPanel } from "../components/DeckTagsPanel";
import { DeckTitleEditor } from "../components/DeckTitleEditor";
import { DeckScrollStage } from "../components/DeckScrollStage";
import { registerSettings } from "../components/SettingsDrawer";
import { DeckPageSettings } from "../components/DeckPageSettings";
import { publishDeckPageControls } from "../lib/deckPageControls";
import { getDeckScrollText, onDeckScrollText } from "../lib/deckScrollPreference";
import { BranchManagerDialog } from "../components/BranchManagerDialog";
import { QtyControl } from "../components/QtyControl";
import { CardTagPicker } from "../components/CardTagPicker";
import { ErrorNotice } from "../components/ErrorNotice";
import { BUILTIN_FORMATS, resolveFormat, type HouseFormat } from "../lib/formats/rules";
import { loadHouseFormats, loadRemoteHouseFormats, saveHouseFormats } from "../services/houseFormatService";
import transitions from "../styles/pageTransitions.module.css";
import styles from "./DeckBuilderPage.module.css";

type GroupMode = "type" | "tag" | "none" | "grid";

const BOARDS: { id: DeckBoard; label: string }[] = [
  { id: "commander", label: "Commander" },
  { id: "main", label: "Mainboard" },
  { id: "side", label: "Sideboard" },
  { id: "maybe", label: "Maybeboard" },
];

const PANEL_TABS: { id: PanelTab; label: string }[] = [
  { id: "deck", label: "Deck" },
  { id: "stats", label: "Stats" },
  { id: "tokens", label: "Tokens" },
  { id: "tags", label: "Tags" },
];

export function DeckBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const {
    hoverCard,
    hoverSrc,
    hoverPos,
    warmCache,
  } = useDeckCardHover();
  const { resolveImageUrl, artRevision } = useArtPreferences();

  const [detail, setDetailState] = useState<DeckDetail | null>(() => (id ? peekDeckDetail(id) : null));
  const detailRef = useRef<DeckDetail | null>(detail);
  const setDetail = useCallback((value: SetStateAction<DeckDetail | null>) => {
    setDetailState((prev) => {
      const next = typeof value === "function" ? value(prev) : value;
      detailRef.current = next;
      if (next) rememberDeckDetail(next);
      return next;
    });
  }, []);
  const [houseFormats, setHouseFormats] = useState<HouseFormat[]>([]);
  const [history, setHistory] = useState<DeckSnapshot[]>([]);
  const undoStack = useRef<DeckCard[][]>([]);
  const redoStack = useRef<DeckCard[][]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [branchManagerOpen, setBranchManagerOpen] = useState(false);
  const [parentId, setParentId] = useState<string | null>(null);
  const [copyAsk, setCopyAsk] = useState<null | "clone" | "branch">(null);
  const [copyReady, setCopyReady] = useState<{ id: string; name: string; kind: "clone" | "branch" } | null>(null);
  const [copyBusy, setCopyBusy] = useState(false);
  const [legalityCards, setLegalityCards] = useState<Record<string, CardLegality>>({});
  const [filterFacts, setFilterFacts] = useState<Record<string, CardFilterFacts>>({});
  const [initialLoading, setInitialLoading] = useState(() => !id || !peekDeckDetail(id));
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<PanelTab>("deck");
  const [tabPrefs, setTabPrefs] = useState(() => ({
    deck: getTabViewPrefs("deck"),
    tokens: getTabViewPrefs("tokens"),
  }));
  const viewKey: BuilderTabKey = panel === "tokens" ? "tokens" : "deck";
  const storedGroupMode = tabPrefs[viewKey].group as GroupMode;
  const viewMode = tabPrefs[viewKey].view;
  const cardSort = tabPrefs[viewKey].sort;
  const sortDir = tabPrefs[viewKey].sortDir;
  const cardFilter = tabPrefs[viewKey].filter;
  const [deckTokens, setDeckTokens] = useState<DeckToken[]>([]);

  useEffect(() => {
    if (!id) return;
    setDeckTokens(loadDeckTokens(id));
  }, [id]);

  const [tokenBusy, setTokenBusy] = useState(false);
  const isMobile = useIsMobile();
  const compact = useIsMobile(900);
  const [mobileGroup, setMobileGroup] = useState<GroupMode | null>(null);
  const groupMode: GroupMode = compact ? (mobileGroup ?? "type") : storedGroupMode;
  const [expandedOracleId, setExpandedOracleId] = useState<string | null>(null);
  const [oracleCache, setOracleCache] = useState<Record<string, string>>({});
  const [oracleFace, setOracleFace] = useState<Record<string, "text" | "image">>({});
  const oracleSwipeRef = useRef<{ id: string; x: number } | null>(null);
  const [cardMenuId, setCardMenuId] = useState<string | null>(null);

  async function refreshTokens() {
    if (!detail) return;
    setTokenBusy(true);
    const { tokens, error: err } = await generateDeckTokens(detail.cards, deckTokens);
    if (err) setError(err);
    setDeckTokens(tokens);
    saveDeckTokens(detail.deck.id, tokens);
    setTokenBusy(false);
  }

  useEffect(() => {
    if (panel !== "tokens" || !detail?.cards.length) return;
    if (deckTokens.length) return;
    void refreshTokens();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel, detail?.deck.id]);
  const [addTargetBoard, setAddTargetBoard] = useState<DeckBoard>("main");
  const [searchOpen, setSearchOpen] = useState(false);
  const [deckSearch, setDeckSearch] = useState<{ q: string; n: number } | null>(null);
  const [fresh, setFresh] = useState<{ key: string; n: number } | null>(null);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>(() => (id ? peekDeckImages(id) : {}));
  useEffect(() => {
    if (!id) return;
    setImageUrls(peekDeckImages(id));
  }, [id]);
  const [tagMenuCardId, setTagMenuCardId] = useState<string | null>(null);
  const [scrollId, setScrollId] = useState<string | null>(null);
  const [scrollJump, setScrollJump] = useState<ModalJump>("info");
  const [scrollToken, setScrollToken] = useState(0);
  const [scrollText, setScrollText] = useState(getDeckScrollText);

  useEffect(() => onDeckScrollText(() => setScrollText(getDeckScrollText())), []);
  useEffect(() => {
    return registerSettings((pathname) => {
      if (!pathname.startsWith("/deck/")) return null;
      return {
        title: "Deck",
        content: <DeckPageSettings />,
      };
    });
  }, []);
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    card: DeckCard;
  } | null>(null);
  const [imageActionId, setImageActionId] = useState<string | null>(null);
  const [imageActionPos, setImageActionPos] = useState({ x: 0, y: 0 });
  const peekPending = useRef(false);
  const peekScroll = useRef(0);
  const [enhanceCard, setEnhanceCard] = useState<DeckCard | null>(null);
  /** stack face flip: card id → front|back */
  const [faceView, setFaceView] = useState<Record<string, "front" | "back">>({});
  /** cached back-face image URLs for multi-face cards */
  const [backUrls, setBackUrls] = useState<Record<string, string>>({});
  /** Images + List mode: freeform columns per board */
  const [listLayouts, setListLayouts] = useState<
    Partial<Record<DeckBoard, ListColumnLayout>>
  >({});

  const {
    persistListLayout,
    renameListColumn,
    addListColumn,
    placeCardInListColumn,
    removeListColumn,
    createColumnAndPlace,
  } = useListColumns(detail?.deck?.id, listLayouts, setListLayouts);

  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<CardSuggestion[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const lanes = useRef(new Map<string, Promise<void>>());
  const suggestionsRef = useRef<CardSuggestion[]>([]);
  suggestionsRef.current = suggestions;

  const [newTagName, setNewTagName] = useState("");

  const loadDeck = useCallback(async (opts?: { silent?: boolean }) => {
    if (!id) return;
    const cached = peekDeckDetail(id);
    if (!opts?.silent && !cached) setInitialLoading(true);
    const { detail: d, error: err } = await fetchDeckDetail(id);
    if (d && user && d.deck.user_id === user.id) {
      const synced = await ensureProfileTags(d.deck.id, user.id);
      if (synced) d.tags = synced;
      const tagged = await applyDrawerNameTags(user.id, d.cards, d.tags);
      if (tagged) {
        d.cards = d.cards.map((card) =>
          tagged.has(card.id) ? { ...card, tag_ids: tagged.get(card.id) } : card
        );
      }
      rememberDeckDetail(d);
    }
    if (d) setDetail(d);
    else if (!cached) setDetail(null);
    setError(err);
    setInitialLoading(false);
  }, [id, user, setDetail]);

  useEffect(() => {
    const cached = id ? peekDeckDetail(id) : null;
    if (cached) {
      setDetail(cached);
      setInitialLoading(false);
    } else if (id) {
      setInitialLoading(true);
    }
    void loadDeck({ silent: Boolean(cached) });
  }, [loadDeck, id, setDetail]);

  useEffect(() => {
    function onDoc(e: globalThis.MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) {
        setSuggestOpen(false);
      }
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = query.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      if (panel === "tokens") {
        const { names } = await fetchTokenAutocomplete(q);
        const cards = names.slice(0, 8).map((name) => ({
          id: "",
          oracle_id: "",
          name,
          mana_cost: null,
          type_line: "",
          cmc: null,
          color_identity: null,
          image: null,
          oracle_text: null,
        }));
        setSuggestions(cards);
        setSuggestOpen(cards.length > 0);
        return;
      }
      const { cards } = await fetchCardSuggestions(q);
      setSuggestions(cards.slice(0, 8));
      setSuggestOpen(cards.length > 0);
    }, 200);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, panel]);

  useEffect(() => {
    if (!fresh) return;
    const node = document.querySelector(`[data-deck-card="${fresh.key}"]`);
    node?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const timer = window.setTimeout(() => {
      setFresh((cur) => (cur?.n === fresh.n ? null : cur));
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [fresh]);


  useEffect(() => {
    if (detail?.cards?.length) warmCache(detail.cards);
  }, [detail, warmCache]);

  // Remember last opened deck for the nav dropdown
  useEffect(() => {
    if (!detail?.deck) return;
    setLastViewedDeck({ id: detail.deck.id, name: detail.deck.name });
    window.dispatchEvent(new CustomEvent("deckapp-identity", {
      detail: {
        id: detail.deck.id,
        colors: detail.deck.color_identity ?? [],
        known: detail.deck.colors_known === true || (detail.deck.color_identity?.length ?? 0) > 0,
      },
    }));
  }, [detail?.deck]);

  // Load freeform list-column layouts for this deck from the profile.
  useEffect(() => {
    if (!detail?.deck?.id) return;
    const deckId = detail.deck.id;
    let cancel = false;
    void (async () => {
      if (user) await hydrateProfileLibrary(user.id);
      if (cancel) return;
      const next: Partial<Record<DeckBoard, ListColumnLayout>> = {};
      for (const b of BOARDS) {
        next[b.id] = getListColumnLayout(deckId, b.id);
      }
      setListLayouts(next);
    })();
    return () => {
      cancel = true;
    };
  }, [detail?.deck?.id, user]);

  // Resolve preferred/custom art URLs for image view
  useEffect(() => {
    const source =
      panel === "tokens"
        ? deckTokens.map((t) => ({
            id: t.id,
            oracle_id: t.oracle_id ?? t.id,
            scryfall_id: t.id,
          }))
        : detail?.cards ?? [];
    if (!source.length || (viewMode !== "image" && viewMode !== "text")) return;
    if (detail && id && detail.deck.id !== id) return;
    let cancelled = false;
    async function load() {
      const next: Record<string, string> = {};
      await Promise.all(
        source.map(async (c) => {
          const url = await resolveImageUrl(
            c.oracle_id || c.scryfall_id,
            c.scryfall_id
          );
          if (url) next[c.id] = url;
        })
      );
      if (!cancelled) {
        setImageUrls((prev) => {
          const merged = { ...prev, ...next };
          if (id) rememberDeckImages(id, merged);
          return merged;
        });
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [detail, deckTokens, panel, viewMode, resolveImageUrl, artRevision, id]);

  function patchTab(partial: Partial<typeof tabPrefs.deck>) {
    const key = viewKey;
    const next = { ...tabPrefs[key], ...partial };
    setTabPrefs((p) => ({ ...p, [key]: next }));
    setTabViewPrefs(key, next);
  }

  function changeViewMode(mode: DeckViewMode) {
    if (mode === "text" && groupMode === "grid") patchTab({ view: "text", group: "none" });
    else patchTab({ view: mode });
  }

  function changeGroupMode(mode: GroupMode) {
    if (compact) {
      setMobileGroup(mode);
      return;
    }
    patchTab({ group: mode as DeckGroupMode });
  }

  function wrapTextList(node: ReactNode) {
    if (groupMode !== "none" || !isOwner) return node;
    return (
      <ImageDndProvider
        enabled
        isMobile={isMobile}
        mobileZones={mobileDropZones}
        desktopZones={desktopDropZones}
        onDropCard={handleImageDrop}
        overlayClassName={styles.textDragOverlay}
        renderOverlay={(cardId) => {
          const card = detail?.cards.find((c) => c.id === cardId);
          return <span>{card?.name ?? "Card"}</span>;
        }}
      >
        {node}
      </ImageDndProvider>
    );
  }

  useEffect(() => {
    if (viewMode === "text" && groupMode === "grid") patchTab({ group: "none" });
  }, [viewMode, groupMode]);


  const isOwner = Boolean(user && detail && detail.deck.user_id === user.id);

  const boardCounts = useMemo(() => {
    const counts: Record<DeckBoard, number> = {
      main: 0,
      side: 0,
      maybe: 0,
      commander: 0,
    };
    for (const c of detail?.cards ?? []) {
      counts[c.board] = (counts[c.board] ?? 0) + c.quantity;
    }
    return counts;
  }, [detail]);


  function rememberUndo() {
    const current = detailRef.current;
    if (!current) return;
    undoStack.current.push(current.cards.map((card) => ({ ...card, tag_ids: [...(card.tag_ids ?? [])] })));
    if (undoStack.current.length > 50) undoStack.current.shift();
    redoStack.current = [];
    setCanUndo(true);
    setCanRedo(false);
  }

  function snapshot(label: string) {
    const current = detailRef.current;
    if (!id || !current) return;
    rememberUndo();
    rememberDeck(id, current.cards, label);
    setHistory(loadHistory(id));
  }

  async function writeCards(next: DeckCard[]) {
    if (!id || !detailRef.current) return false;
    const previous = detailRef.current.cards;
    setDetail((prev) => (prev ? { ...prev, cards: next } : prev));
    const { cards, error: err } = await replaceDeckCards(
      id,
      next.map((card) => ({
        oracle_id: card.oracle_id,
        scryfall_id: card.scryfall_id,
        name: card.name,
        type_line: card.type_line,
        mana_cost: card.mana_cost,
        cmc: card.cmc,
        quantity: card.quantity,
        board: card.board,
        color_identity: card.color_identity,
      }))
    );
    if (err) {
      setError(err);
      setDetail((prev) => (prev ? { ...prev, cards: previous } : prev));
      return false;
    }
    const tags = new Map(next.map((card) => [`${card.oracle_id.toLowerCase()}:${card.board}`, card.tag_ids ?? []]));
    setDetail((prev) =>
      prev
        ? {
            ...prev,
            cards: sortCards(cards.map((card) => ({
              ...card,
              tag_ids: tags.get(`${card.oracle_id.toLowerCase()}:${card.board}`) ?? [],
            }))),
          }
        : prev
    );
    return true;
  }

  async function restoreSnapshot(snap: DeckSnapshot) {
    if (!id || !detailRef.current || !isOwner) return;
    snapshot("Before restore");
    const nextCards: DeckCard[] = snap.cards.map((card, index) => ({
      id: `pending:${card.oracle_id.toLowerCase()}:${card.board}:${index}`,
      deck_id: id,
      oracle_id: card.oracle_id,
      scryfall_id: card.scryfall_id,
      name: card.name,
      type_line: card.type_line,
      mana_cost: card.mana_cost,
      cmc: card.cmc,
      quantity: card.quantity,
      board: card.board,
      sort_order: index,
      notes: null,
      color_identity: null,
      created_at: "",
      updated_at: "",
      tag_ids: [],
    }));
    await writeCards(nextCards);
  }

  async function undoDeck() {
    const current = detailRef.current;
    const previous = undoStack.current.pop();
    if (!current || !previous || !isOwner) {
      if (previous) undoStack.current.push(previous);
      return;
    }
    redoStack.current.push(current.cards.map((card) => ({ ...card, tag_ids: [...(card.tag_ids ?? [])] })));
    setCanUndo(undoStack.current.length > 0);
    setCanRedo(true);
    const ok = await writeCards(previous);
    if (!ok) {
      undoStack.current.push(previous);
      redoStack.current.pop();
      setCanUndo(true);
      setCanRedo(redoStack.current.length > 0);
    }
  }

  async function redoDeck() {
    const current = detailRef.current;
    const next = redoStack.current.pop();
    if (!current || !next || !isOwner) {
      if (next) redoStack.current.push(next);
      return;
    }
    undoStack.current.push(current.cards.map((card) => ({ ...card, tag_ids: [...(card.tag_ids ?? [])] })));
    setCanUndo(true);
    setCanRedo(redoStack.current.length > 0);
    const ok = await writeCards(next);
    if (!ok) {
      redoStack.current.push(next);
      undoStack.current.pop();
      setCanUndo(undoStack.current.length > 0);
      setCanRedo(true);
    }
  }

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      event.preventDefault();
      if (event.shiftKey) void redoDeck();
      else void undoDeck();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function copyThis(branch: boolean) {
    if (!user || !id || !detail) return;
    setCopyBusy(true);
    const { deck, error: err } = await cloneDeck(id, user.id, { branch });
    setCopyBusy(false);
    if (err || !deck) {
      setError(err ?? "Could not copy deck.");
      return;
    }
    if (branch) {
      rememberBranchNode({
        id,
        name: detail.deck.name,
        parentId,
        createdAt: detail.deck.created_at,
      });
      saveBranchParent(deck.id, id, deck.name);
    }
    setCopyAsk(null);
    setCopyReady({ id: deck.id, name: deck.name, kind: branch ? "branch" : "clone" });
  }

  async function onBulkImport(entries: BulkResolvedEntry[]) {
    if (!id || !isOwner || !user || !entries.length) return;
    snapshot("Before bulk import");
    setError(null);
    const inputs = entries.map((entry) => ({
      oracle_id: (entry.card.oracle_id ?? entry.card.id).toLowerCase(),
      scryfall_id: entry.card.id,
      name: entry.card.name,
      type_line: entry.card.type_line ?? "",
      mana_cost: entry.card.mana_cost,
      cmc: entry.card.cmc,
      quantity: entry.quantity,
      board: entry.board ?? addTargetBoard,
      color_identity: entry.card.color_identity,
    }));
    setDetail((prev) => {
      if (!prev) return prev;
      let cards = [...prev.cards];
      for (const input of inputs) {
        const hit = cards.find((card) => card.oracle_id.toLowerCase() === input.oracle_id && card.board === input.board);
        if (hit) {
          cards = cards.map((card) =>
            card.id === hit.id ? { ...card, quantity: card.quantity + (input.quantity ?? 1) } : card
          );
          continue;
        }
        cards.push({
          id: `pending:${input.oracle_id}:${input.board}`,
          deck_id: id,
          oracle_id: input.oracle_id,
          scryfall_id: input.scryfall_id,
          name: input.name,
          type_line: input.type_line,
          mana_cost: input.mana_cost ?? null,
          cmc: input.cmc ?? null,
          quantity: input.quantity ?? 1,
          board: input.board ?? "main",
          sort_order: 100000,
          notes: null,
          color_identity: input.color_identity ?? null,
          created_at: "",
          updated_at: "",
          tag_ids: [],
        });
      }
      return { ...prev, cards };
    });
    for (const entry of entries) {
      if (entry.card.set) void ensureUserCardFromScryfall(user.id, entry.card);
    }
    const { cards: saved, error: addErr } = await addCardsToDeck(id, inputs);
    if (addErr) {
      setError(addErr);
      void loadDeck({ silent: true });
      return;
    }
    const savedKeys = new Set(saved.map((card) => `${card.oracle_id.toLowerCase()}:${card.board}`));
    setDetail((prev) => {
      if (!prev) return prev;
      let cards = prev.cards.filter((card) => {
        const key = `${card.oracle_id.toLowerCase()}:${card.board}`;
        return !(card.id.startsWith("pending:") && savedKeys.has(key));
      });
      for (const card of saved) {
        const index = cards.findIndex(
          (row) => row.oracle_id.toLowerCase() === card.oracle_id.toLowerCase() && row.board === card.board
        );
        if (index >= 0) {
          cards[index] = { ...cards[index], ...card, quantity: Math.max(cards[index].quantity, card.quantity), tag_ids: cards[index].tag_ids ?? [] };
        } else {
          cards.push({ ...card, tag_ids: card.tag_ids ?? [] });
        }
      }
      return { ...prev, cards: sortCards(cards) };
    });
  }

  const deckCards = useMemo(
    () => (detail?.cards ?? []).filter((c) => c.board === "main" || c.board === "commander"),
    [detail]
  );
  const totalCards = useMemo(
    () => deckCards.reduce((n, c) => n + c.quantity, 0),
    [deckCards]
  );

  /** All boards with their cards + type/tag groups — shown together on Deck panel */
  const boardSections = useMemo(() => {
    if (!detail) return [] as {
      id: DeckBoard;
      label: string;
      cards: DeckCard[];
      groups: CardGroup[];
      count: number;
    }[];
    return BOARDS.map((b) => {
      const cards = filterCards(
        sortCards(detail.cards.filter((c) => c.board === b.id), cardSort, sortDir),
        cardFilter,
        filterFacts
      );
      return {
        id: b.id,
        label: b.label,
        cards,
        groups: buildGroups(cards, groupMode, detail.tags, cardSort, sortDir),
        count: cards.reduce((n, c) => n + c.quantity, 0),
      };
    });
  }, [detail, groupMode, cardSort, sortDir, cardFilter, filterFacts]);

  const mobileDropZones = useMemo((): MobileDropZone[] => {
    const zones: MobileDropZone[] = BOARDS.map((b) => ({
      id: boardDropId(b.id),
      label: b.label,
      group: "Boards",
    }));
    if ((groupMode === "type" || groupMode === "tag") && detail) {
      for (const section of boardSections) {
        for (const g of section.groups) {
          zones.push({
            id: groupDropId(section.id, g.key),
            label: g.label,
            group: section.label,
          });
        }
      }
    }
    if (groupMode === "none" && detail) {
      for (const b of BOARDS) {
        const layout =
          listLayouts[b.id] ?? getListColumnLayout(detail.deck.id, b.id);
        for (const col of layout.columns) {
          zones.push({
            id: listColDropId(b.id, col.id),
            label: col.name,
            group: `${b.label} columns`,
          });
        }
      }
    }
    return zones;
  }, [groupMode, detail, listLayouts, boardSections]);

  const desktopDropZones = useMemo((): MobileDropZone[] => {
    const zones: MobileDropZone[] = BOARDS.map((b) => ({
      id: boardDropId(b.id),
      label: b.id === "commander" ? "Command" : b.label.replace("board", ""),
      group: "Boards",
    }));
    if (groupMode === "none") {
      for (const b of BOARDS) {
        if (b.id === "commander") continue;
        zones.push({
          id: listColNewDropId(b.id),
          label: `New ${b.id === "main" ? "main" : b.id} list`,
          group: "New list",
        });
      }
    }
    return zones;
  }, [groupMode]);

  const tokenCards: DeckCard[] = useMemo(() => {
    if (!detail) return [];
    return filterCards(
      sortCards(
    deckTokens.map((t) => ({
      id: t.id,
      deck_id: detail.deck.id,
      oracle_id: t.oracle_id ?? t.id,
      scryfall_id: t.id,
      name: t.name,
      type_line: t.type_line,
      mana_cost: null,
      cmc: 0,
      quantity: t.quantity || 1,
      board: "maybe" as const,
      sort_order: 0,
      notes: t.sources.join(", ") || null,
      created_at: "",
      updated_at: "",
      tag_ids: [],
    })),
        cardSort,
        sortDir
      ),
      cardFilter,
      filterFacts
    );
  }, [detail, deckTokens, cardSort, sortDir, cardFilter, filterFacts]);

  const displaySections = useMemo(() => {
    if (panel !== "tokens") return boardSections;
    return [
      {
        id: "main" as DeckBoard,
        label: "Tokens & extras",
        cards: tokenCards,
        groups: buildGroups(tokenCards, groupMode, detail?.tags ?? [], cardSort, sortDir),
        count: tokenCards.reduce((n, c) => n + c.quantity, 0),
      },
    ];
  }, [panel, boardSections, tokenCards, groupMode, detail?.tags, cardSort, sortDir]);

  const scrollCards = useMemo(() => {
    const columnsOf = (section: (typeof displaySections)[number]) => {
      if (section.id === "commander" || panel === "tokens" || !detail) return section.cards;
      if (groupMode === "none") {
        const layout = listLayouts[section.id] ?? getListColumnLayout(detail.deck.id, section.id);
        return layout.columns.flatMap((col, index) =>
          cardsForListColumn(section.cards, section.id, col.id, index === 0)
        );
      }
      if (groupMode === "type" || groupMode === "tag") return section.groups.flatMap((group) => group.cards);
      return section.cards;
    };
    const commander = displaySections.find((section) => section.id === "commander");
    const ordered = commander ? [...columnsOf(commander)] : [];
    for (const section of displaySections) {
      if (section.id === "commander") continue;
      ordered.push(...columnsOf(section));
    }
    return ordered;
  }, [displaySections, detail, panel, groupMode, listLayouts]);

  /** Best-effort commander identity from commander-board cards (mana cost until full CI cached). */
  const deckQtyByOracle = useMemo(() => {
    const map: Record<string, number> = {};
    if (!detail) return map;
    for (const c of detail.cards) {
      const key = (c.oracle_id ?? "").toLowerCase();
      if (!key) continue;
      map[key] = (map[key] ?? 0) + c.quantity;
    }
    return map;
  }, [detail]);

  /** Union of commander color identities already stored on those cards. */
  const commanderColorIdentity = useMemo(() => {
    const set = new Set<ColorLetter>();
    for (const cmd of detail?.cards.filter((card) => card.board === "commander") ?? []) {
      const stored = cmd.color_identity?.length ? cmd.color_identity : colorIdentityFromManaCost(cmd.mana_cost);
      for (const letter of stored) {
        const upper = letter.toUpperCase();
        if (upper === "W" || upper === "U" || upper === "B" || upper === "R" || upper === "G") set.add(upper);
      }
    }
    return normalizeColorIdentity([...set]);
  }, [detail]);

  const legalityKey = detail?.cards.map((c) => c.scryfall_id).join(",") ?? "";

  useEffect(() => {
    setHouseFormats(loadHouseFormats());
    if (user) {
      void loadRemoteHouseFormats(user.id).then((remote) => {
        if (!remote.length) return;
        setHouseFormats(remote);
        saveHouseFormats(remote);
      });
    }
    if (id) {
      setHistory(loadHistory(id));
      setParentId(loadBranchParent(id));
    }
  }, [detail?.deck.id, user]);

  const scrollRestored = useRef<string | null>(null);
  useEffect(() => {
    if (!id || initialLoading || !detail) return;
    const key = `deckapp.scroll.${id}`;
    if (scrollRestored.current !== id) {
      scrollRestored.current = id;
      const y = Number(sessionStorage.getItem(key) || 0);
      if (y > 0) requestAnimationFrame(() => window.scrollTo(0, y));
    }
    let timer = 0;
    function onScroll() {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        sessionStorage.setItem(key, String(window.scrollY));
      }, 120);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
      if (window.scrollY > 0) sessionStorage.setItem(key, String(window.scrollY));
    };
  }, [id, initialLoading, detail?.deck.id]);

  useEffect(() => {
    if (!detail) return;
    let cancelled = false;
    void fetchCollectionByIds(detail.cards.map((c) => c.scryfall_id)).then(({ cards }) => {
      if (cancelled) return;
      const next: Record<string, CardLegality> = {};
      const facts: Record<string, CardFilterFacts> = {};
      for (const card of cards) {
        const oracle = (card.oracle_id || card.id || "").toLowerCase();
        if (!oracle) continue;
        next[oracle] = {
          legalities: card.legalities,
          color_identity: card.color_identity,
          type_line: card.type_line,
          cmc: card.cmc,
          usd: card.prices?.usd ? Number(card.prices.usd) : null,
          edhrec_rank: card.edhrec_rank,
        };
        const faces = card.card_faces ?? [];
        facts[oracle] = {
          oracle: [card.oracle_text, ...faces.map((face) => face.oracle_text ?? "")].filter(Boolean).join("\n"),
          colors: card.colors ?? [],
          identity: card.color_identity ?? [],
          cmc: card.cmc,
        };
      }
      setLegalityCards(next);
      setFilterFacts(facts);
      const rows = detailRef.current?.cards ?? [];
      if (rows.length) {
        setOracleCache((prev) => {
          const seeded = { ...prev };
          for (const card of cards) {
            const oracle = (card.oracle_id || card.id || "").toLowerCase();
            const text = [card.oracle_text, ...(card.card_faces ?? []).map((face) => face.oracle_text ?? "")]
              .filter(Boolean)
              .join("\n");
            if (!oracle || !text) continue;
            for (const row of rows) {
              if (row.oracle_id.toLowerCase() === oracle && seeded[row.id] == null) seeded[row.id] = text;
            }
          }
          return seeded;
        });
        setImageUrls((prev) => {
          let changed = false;
          const seeded = { ...prev };
          for (const card of cards) {
            const oracle = (card.oracle_id || card.id || "").toLowerCase();
            const url = card.image_uris?.normal || card.image_uris?.small || card.card_faces?.[0]?.image_uris?.normal;
            if (!oracle || !url) continue;
            for (const row of rows) {
              if (row.oracle_id.toLowerCase() === oracle && !seeded[row.id]) {
                seeded[row.id] = url;
                changed = true;
              }
            }
          }
          return changed ? seeded : prev;
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [legalityKey]);

  const formatRule = resolveFormat(detail?.deck.format || "commander", houseFormats);
  const legalityIssues: LegalityIssue[] = detail
    ? checkDeck(detail.cards, formatRule, legalityCards)
    : [];
  const issuesByOracle = useMemo(() => {
    const map = new Map<string, LegalityIssue[]>();
    for (const issue of legalityIssues) {
      if (!issue.oracleId) continue;
      const list = map.get(issue.oracleId) ?? [];
      list.push(issue);
      map.set(issue.oracleId, list);
    }
    return map;
  }, [legalityIssues]);

  const listSig =
    detail?.cards.map((card) => `${card.oracle_id}:${card.board}:${card.quantity}`).join("|") ?? "";
  const seenList = useRef("");
  useEffect(() => {
    if (!id || !detail) return;
    const key = `${id}:${listSig}`;
    const changed = seenList.current !== "" && seenList.current !== key && seenList.current.startsWith(`${id}:`);
    seenList.current = key;
    if (changed) {
      setDetail((prev) =>
        prev?.deck.completed_at ? { ...prev, deck: { ...prev.deck, completed_at: null } } : prev
      );
    }
    const handle = window.setTimeout(() => {
      void syncDeckColor(id).then((next) => {
        if (!next) return;
        setDetail((prev) => (prev && prev.deck.id === id ? { ...prev, deck: { ...prev.deck, ...next } } : prev));
      });
    }, changed ? 500 : 0);
    return () => window.clearTimeout(handle);
  }, [id, listSig]);

  const exportSections = useMemo((): ExportSection[] => {
    if (!detail) return [];
    const labels: Record<string, string> = {
      commander: "Commander",
      main: "Mainboard",
      side: "Sideboard",
      maybe: "Maybeboard",
    };
    const order = ["commander", "main", "side", "maybe"] as const;
    return order.map((board) => ({
      title: labels[board],
      items: detail.cards
        .filter((c) => c.board === board)
        .map((c) => ({ name: c.name, quantity: c.quantity })),
    }));
  }, [detail]);

  function patchCard(cardId: string, patch: Partial<DeckCard> | null) {
    setDetail((prev) => {
      if (!prev) return prev;
      if (patch === null) {
        return {
          ...prev,
          cards: prev.cards.filter((c) => c.id !== cardId),
        };
      }
      return {
        ...prev,
        cards: prev.cards.map((c) =>
          c.id === cardId ? { ...c, ...patch } : c
        ),
      };
    });
  }

  function enqueueLane(key: string, job: () => Promise<void>) {
    const prev = lanes.current.get(key) ?? Promise.resolve();
    const run = prev.then(job, job);
    lanes.current.set(key, run);
    void run.finally(() => {
      if (lanes.current.get(key) === run) lanes.current.delete(key);
    });
  }

  function rowOnBoard(oracle: string, board: DeckBoard) {
    return detailRef.current?.cards.find(
      (card) => card.oracle_id.toLowerCase() === oracle && card.board === board
    );
  }

  const { applyQuantity, onQty, onQtyCommit, onRemove, moveCardToBoard } = useDeckCardActions({
    isOwner,
    panel,
    deckTokens,
    setDeckTokens,
    deckId: id,
    saveDeckTokens,
    patchCard,
    setError,
    loadDeck,
    snapshot,
    setDetail,
    onPendingSync: (card, _next) => {
      const oracle = card.oracle_id.toLowerCase();
      const key = `${id}:${oracle}:${card.board}`;
      enqueueLane(key, async () => {
        const row = rowOnBoard(oracle, card.board);
        if (!row || row.id.startsWith("pending:")) return;
        if (row.quantity <= 0) {
          await removeCardFromDeck(row.id);
          return;
        }
        const { error: err } = await setCardQuantity(row.id, row.quantity);
        if (err) setError(err);
      });
    },
    onPendingMove: (card, board) => {
      const oracle = card.oracle_id.toLowerCase();
      const key = `${id}:${oracle}:${board}`;
      enqueueLane(key, async () => {
        const { card: saved, error: addErr } = await addCardToDeck(id!, {
          oracle_id: oracle,
          scryfall_id: card.scryfall_id,
          name: card.name,
          type_line: card.type_line,
          mana_cost: card.mana_cost,
          cmc: card.cmc ?? undefined,
          quantity: card.quantity,
          board,
          color_identity: card.color_identity,
        });
        if (addErr || !saved) {
          setError(addErr ?? `Could not move ${card.name}.`);
          return;
        }
        setDetail((prev) => {
          if (!prev) return prev;
          const row = prev.cards.find((item) => item.oracle_id.toLowerCase() === oracle && item.board === board);
          if (!row) {
            void removeCardFromDeck(saved.id);
            return prev;
          }
          return {
            ...prev,
            cards: prev.cards.map((item) =>
              item.oracle_id.toLowerCase() === oracle && item.board === board
                ? { ...item, ...saved, quantity: item.quantity, tag_ids: item.tag_ids ?? [] }
                : item
            ),
          };
        });
      });
    },
  });

  async function onCreateTag(e: FormEvent) {
    e.preventDefault();
    if (!id || !isOwner || !newTagName.trim()) return;
    const { tag, error: err } = await createDeckTag(id, newTagName.trim());
    if (err || !tag) {
      setError(err ?? "Could not create tag.");
      return;
    }
    setNewTagName("");
    setDetail((prev) =>
      prev ? { ...prev, tags: [...prev.tags, tag].sort((a, b) => a.name.localeCompare(b.name)) } : prev
    );
  }

  async function onRenameTag(tag: DeckTag, name: string) {
    if (!isOwner) return;
    const next = name.trim();
    if (!next || next === tag.name) return;
    const { error: err } = await renameDeckTag(tag.id, next);
    if (err) {
      setError(err);
      return;
    }
    setDetail((prev) =>
      prev
        ? { ...prev, tags: prev.tags.map((t) => (t.id === tag.id ? { ...t, name: next } : t)).sort((a, b) => a.name.localeCompare(b.name)) }
        : prev
    );
  }

  async function onSaveIdentity(next: { name: string; description: string }) {
    if (!id) return "Missing deck.";
    const { deck, error: err } = await updateDeck(id, next);
    if (err || !deck) return err ?? "Could not update the deck.";
    setDetail((prev) => (prev ? { ...prev, deck } : prev));
    renameBranchLabel(id, deck.name);
    if (user) {
      const targets = await loadSearchTargets(user.id);
      const hit = targets.find((t) => t.kind === "deck" && t.id === id);
      if (hit && hit.name !== deck.name) await setTargetable(user.id, { ...hit, name: deck.name }, true);
    }
    return null;
  }

  async function onDeleteTag(tag: DeckTag) {
    if (!isOwner) return;
    if (!confirm(`Delete tag “${tag.name}”?`)) return;
    const { error: err } = await deleteDeckTag(tag.id);
    if (err) {
      setError(err);
      return;
    }
    setDetail((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tags: prev.tags.filter((t) => t.id !== tag.id),
        cards: prev.cards.map((c) => ({
          ...c,
          tag_ids: (c.tag_ids ?? []).filter((tid) => tid !== tag.id),
        })),
      };
    });
  }

  async function toggleTag(card: DeckCard, tag: DeckTag) {
    if (!isOwner) return;
    const has = (card.tag_ids ?? []).includes(tag.id);
    const nextIds = has
      ? (card.tag_ids ?? []).filter((t) => t !== tag.id)
      : [...(card.tag_ids ?? []), tag.id];
    patchCard(card.id, { tag_ids: nextIds });
    const { error: err } = await setCardTag(card.id, tag.id, !has);
    if (err) {
      setError(err);
      patchCard(card.id, { tag_ids: card.tag_ids });
    }
  }

  function stageCard(card: {
    id: string;
    oracle_id?: string;
    name: string;
    type_line?: string;
    mana_cost?: string | null;
    cmc?: number | null;
    color_identity?: string[] | null;
    image?: string | null;
    oracle_text?: string | null;
    image_uris?: { normal?: string; small?: string } | null;
    card_faces?: { image_uris?: { normal?: string; small?: string } | null; oracle_text?: string }[] | null;
    set?: string;
  }, board: DeckBoard = addTargetBoard, qty = 1) {
    if (!id || !isOwner || qty === 0) return;
    rememberUndo();
    const oracle = (card.oracle_id || card.id).toLowerCase();
    const key = `${id}:${oracle}:${board}`;
    const pendingId = `pending:${oracle}:${board}`;
    const identity = card.color_identity?.length ? normalizeColorIdentity(card.color_identity) : null;
    const image =
      card.image ||
      card.image_uris?.normal ||
      card.image_uris?.small ||
      card.card_faces?.[0]?.image_uris?.normal ||
      null;
    const oracleText =
      card.oracle_text ||
      card.card_faces?.map((face) => face.oracle_text).filter(Boolean).join("\n") ||
      "";
    if (image) {
      setImageUrls((prev) => (prev[pendingId] ? prev : { ...prev, [pendingId]: image }));
    }
    if (oracleText) {
      setOracleCache((prev) => (prev[pendingId] ? prev : { ...prev, [pendingId]: oracleText }));
    }
    setFresh({ key: `${oracle}:${board}`, n: Date.now() });
    setDetail((prev) => {
      if (!prev) return prev;
      const existing = prev.cards.find((row) => row.oracle_id.toLowerCase() === oracle && row.board === board);
      if (existing) {
        return {
          ...prev,
          cards: prev.cards.map((row) =>
            row.id === existing.id
              ? { ...row, quantity: row.quantity + qty, color_identity: row.color_identity ?? identity }
              : row
          ),
        };
      }
      const pending: DeckCard = {
        id: `pending:${oracle}:${board}`,
        deck_id: id,
        oracle_id: oracle,
        scryfall_id: card.id,
        name: card.name,
        type_line: card.type_line ?? "",
        mana_cost: card.mana_cost ?? null,
        cmc: card.cmc ?? null,
        quantity: qty,
        board,
        sort_order: 100000,
        notes: null,
        color_identity: identity,
        created_at: "",
        updated_at: "",
        tag_ids: [],
      };
      return { ...prev, cards: [...prev.cards, pending] };
    });
    enqueueLane(key, async () => {
      const { card: saved, error: addErr } = await addCardToDeck(id, {
        oracle_id: oracle,
        scryfall_id: card.id,
        name: card.name,
        type_line: card.type_line ?? "",
        mana_cost: card.mana_cost,
        cmc: card.cmc ?? undefined,
        quantity: qty,
        board,
        color_identity: card.color_identity,
      });
      if (addErr || !saved) {
        setError(addErr ?? `Could not add ${card.name}.`);
        setDetail((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            cards: prev.cards.flatMap((row) => {
              if (row.oracle_id.toLowerCase() !== oracle || row.board !== board) return [row];
              const next = row.quantity - qty;
              return next > 0 ? [{ ...row, quantity: next }] : [];
            }),
          };
        });
        return;
      }
      if (user && "set" in card && card.set) void ensureUserCardFromScryfall(user.id, card as ScryfallCard);
      if (image) setImageUrls((prev) => (prev[saved.id] ? prev : { ...prev, [saved.id]: prev[pendingId] || image }));
      if (oracleText) setOracleCache((prev) => (prev[saved.id] ? prev : { ...prev, [saved.id]: prev[pendingId] || oracleText }));
      setDetail((prev) => {
        if (!prev) return prev;
        const row = prev.cards.find((item) => item.oracle_id.toLowerCase() === oracle && item.board === board);
        if (!row) {
          void removeCardFromDeck(saved.id);
          return prev;
        }
        return {
          ...prev,
          cards: prev.cards.map((item) =>
            item.oracle_id.toLowerCase() === oracle && item.board === board
              ? { ...item, ...saved, quantity: item.quantity, tag_ids: item.tag_ids ?? [], color_identity: saved.color_identity ?? item.color_identity }
              : item
          ),
        };
      });
    });
  }

  function addScryfallCard(card: ScryfallCard, board: DeckBoard = addTargetBoard) {
    stageCard(card, board, 1);
  }

  async function addByName(name: string, board: DeckBoard = addTargetBoard) {
    if (!id || !isOwner || !name.trim()) return;
    const raw = name.trim();
    setQuery("");
    setSuggestOpen(false);
    setSuggestions([]);
    if (panel === "tokens") {
      const looksId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw);
      const { card, error: fetchErr } = looksId ? await fetchCardById(raw) : await fetchNamedCard(raw);
      if (fetchErr || !card) {
        setError(fetchErr ?? "Card not found.");
        return;
      }
      setDeckTokens((prev) => {
        if (prev.some((t) => t.id === card.id)) {
          return prev.map((t) => (t.id === card.id ? { ...t, included: true } : t));
        }
        const kind: TokenKind =
          (card.type_line || "").toLowerCase().includes("token") ||
          card.layout === "token" ||
          card.layout === "double_faced_token"
            ? "token"
            : "extra";
        const next = [
          ...prev,
          {
            id: card.id,
            name: card.name,
            type_line: card.type_line,
            image: tokenImage(card),
            quantity: 1,
            kind,
            sources: [],
            included: true,
            source: "manual" as const,
          },
        ];
        saveDeckTokens(id, next);
        return next;
      });
      return;
    }
    if (raw.includes(":")) {
      setDeckSearch({ q: raw, n: Date.now() });
      setSearchOpen(true);
      return;
    }
    const pool = suggestionsRef.current.filter((item) => item.id);
    const exact = pool.find((item) => item.name.toLowerCase() === raw.toLowerCase());
    const prefix = pool.find((item) => item.name.toLowerCase().startsWith(raw.toLowerCase()));
    if (exact || prefix) {
      stageCard(exact ?? prefix!, board, 1);
      return;
    }
    const hold = `lookup:${raw.toLowerCase()}:${board}`;
    setFresh({ key: hold, n: Date.now() });
    setDetail((prev) => {
      if (!prev || prev.cards.some((row) => row.id === hold)) return prev;
      const placeholder: DeckCard = {
        id: hold,
        deck_id: id,
        oracle_id: hold,
        scryfall_id: "",
        name: raw,
        type_line: "",
        mana_cost: null,
        cmc: null,
        quantity: 1,
        board,
        sort_order: 100000,
        notes: null,
        color_identity: null,
        created_at: "",
        updated_at: "",
        tag_ids: [],
      };
      return { ...prev, cards: [...prev.cards, placeholder] };
    });
    const looksId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw);
    const { card, error: fetchErr } = looksId ? await fetchCardById(raw) : await fetchNamedCard(raw);
    setDetail((prev) => (prev ? { ...prev, cards: prev.cards.filter((row) => row.id !== hold) } : prev));
    if (fetchErr || !card) {
      setError(fetchErr ?? "Card not found.");
      return;
    }
    stageCard(card, board, 1);
  }

  function pickSuggestion(card: CardSuggestion) {
    if (!card.id) {
      void addByName(card.name);
      return;
    }
    setQuery("");
    setSuggestOpen(false);
    setSuggestions([]);
    if (panel === "tokens") {
      void addByName(card.name);
      return;
    }
    stageCard(card, addTargetBoard, 1);
  }

  function looksMultiFace(card: DeckCard): boolean {
    if (backUrls[card.id]) return true;
    if (card.name.includes(" // ")) return true;
    const tl = (card.type_line ?? "").toLowerCase();
    return (
      tl.includes("transform") ||
      tl.includes("modal dfc") ||
      tl.includes("meld") ||
      tl.includes("prototype")
    );
  }

  async function toggleStackFace(card: DeckCard, e: MouseEvent) {
    e.stopPropagation();
    e.preventDefault();
    const current = faceView[card.id] ?? "front";
    if (current === "front") {
      let back = backUrls[card.id];
      if (!back) {
        const { card: sf } = await fetchCardById(card.scryfall_id);
        if (sf && isMultiCard(sf)) {
          back = getFaceImage(sf, 1) || "";
          if (back) {
            setBackUrls((prev) => ({ ...prev, [card.id]: back! }));
          }
        }
      }
      if (back) {
        setFaceView((prev) => ({ ...prev, [card.id]: "back" }));
      }
    } else {
      setFaceView((prev) => ({ ...prev, [card.id]: "front" }));
    }
  }

  function stackImageSrc(card: DeckCard): string | undefined {
    if ((faceView[card.id] ?? "front") === "back" && backUrls[card.id]) {
      return backUrls[card.id];
    }
    if (imageUrls[card.id]) return imageUrls[card.id];
    const tok = deckTokens.find((t) => t.id === card.id);
    return tok?.image;
  }

  function cardsForListColumn(
    boardCards: DeckCard[],
    board: DeckBoard,
    colId: string,
    isFirst: boolean
  ): DeckCard[] {
    const layout = listLayouts[board];
    const placement = layout?.placement ?? {};
    const colIds = new Set((layout?.columns ?? []).map((c) => c.id));
    return boardCards.filter((c) => {
      const p = placement[c.id];
      if (p && colIds.has(p)) return p === colId;
      // Unassigned → first column
      return isFirst;
    });
  }


  /** Resolve which list-column a card currently sits in (list mode). */
  function listColumnOf(board: DeckBoard, cardId: string): string | null {
    const layout =
      listLayouts[board] ??
      (detail ? getListColumnLayout(detail.deck.id, board) : null);
    if (!layout) return null;
    const placed = layout.placement[cardId];
    if (placed && layout.columns.some((c) => c.id === placed)) return placed;
    return layout.columns[0]?.id ?? null;
  }

  async function ensureBoardThen(
    source: DeckCard,
    board: DeckBoard,
    next: () => void
  ) {
    if (source.board === board) {
      next();
      return;
    }
    await moveCardToBoard(source, board);
    next();
  }

  function reorderWithinBoard(
    board: DeckBoard,
    sourceId: string,
    /** Place source in front of this card (after it in sort order / higher z-index). */
    inFrontOfCardId: string | null
  ) {
    let orderedIds: string[] = [];
    setDetail((prev) => {
      if (!prev) return prev;
      // Include source even if board field is briefly stale after a move
      const boardList = sortCards(
        prev.cards.filter(
          (c) => c.board === board || c.id === sourceId
        )
      );
      const source = boardList.find((c) => c.id === sourceId);
      if (!source) return prev;
      const without = boardList.filter((c) => c.id !== sourceId);
      let insertAt = without.length;
      if (inFrontOfCardId) {
        const idx = without.findIndex((c) => c.id === inFrontOfCardId);
        // After target → in front visually (later index = higher z-index)
        if (idx >= 0) insertAt = idx + 1;
      }
      const nextOrder = [
        ...without.slice(0, insertAt),
        { ...source, board },
        ...without.slice(insertAt),
      ];
      orderedIds = nextOrder.map((c) => c.id);
      const orderMap = new Map(orderedIds.map((id, i) => [id, i]));
      return {
        ...prev,
        cards: prev.cards.map((c) => {
          if (c.id === sourceId) {
            return {
              ...c,
              board,
              sort_order: orderMap.get(c.id) ?? c.sort_order,
            };
          }
          if (orderMap.has(c.id)) {
            return { ...c, sort_order: orderMap.get(c.id)! };
          }
          return c;
        }),
      };
    });
    if (orderedIds.length) {
      void reorderBoardCards(orderedIds).then(({ error: err }) => {
        if (err) {
          setError(err);
          void loadDeck({ silent: true });
        }
      });
    }
  }

  function handleImageDrop(sourceCardId: string, target: DropTarget) {
    if (!detail || !isOwner) return;
    const source = detail.cards.find((c) => c.id === sourceCardId);
    if (!source) return;

    if (target.kind === "card") {
      if (isMobile) return;
      const dest = detail.cards.find((c) => c.id === target.cardId);
      if (!dest) return;

      // Same printing → stack (after ensuring same board)
      if (source.scryfall_id === dest.scryfall_id && source.id !== dest.id) {
        void (async () => {
          if (source.board !== dest.board) {
            await moveCardToBoard(source, dest.board);
          }
          // Refresh source after possible board move
          const live =
            // state may lag; stackDeckCards uses ids from args
            source;
          const { card: saved, error: err } = await stackDeckCards(dest, live);
          if (err || !saved) {
            setError(err ?? "Could not stack cards.");
            void loadDeck({ silent: true });
            return;
          }
          // Keep list-column assignment with the destination card
          if (groupMode === "none") {
            const col = listColumnOf(dest.board, dest.id);
            if (col) placeCardInListColumn(dest.board, saved.id, col);
          }
          setDetail((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              cards: sortCards(
                prev.cards
                  .filter((c) => c.id !== source.id)
                  .map((c) =>
                    c.id === saved.id ? { ...c, quantity: saved.quantity } : c
                  )
              ),
            };
          });
        })();
        return;
      }

      void (async () => {
        await ensureBoardThen(source, dest.board, () => {
          // List mode: move into dest's column, then reorder before dest
          if (groupMode === "none") {
            const col = listColumnOf(dest.board, dest.id);
            if (col) placeCardInListColumn(dest.board, source.id, col);
          }
          reorderWithinBoard(dest.board, source.id, dest.id);
        });
      })();
      return;
    }

    if (target.kind === "board") {
      if (
        groupMode === "none" &&
        target.board !== "commander" &&
        source.board === target.board
      ) {
        void (async () => {
          await ensureBoardThen(source, target.board, () => {
            createColumnAndPlace(target.board, source.id);
          });
        })();
        return;
      }
      if (source.board !== target.board) {
        void moveCardToBoard(source, target.board);
      }
      return;
    }

    if (target.kind === "listcol") {
      void (async () => {
        await ensureBoardThen(source, target.board, () => {
          placeCardInListColumn(target.board, source.id, target.colId);
          // Drop on column body (full height) → treat as frontmost card
          const layout =
            listLayouts[target.board] ??
            getListColumnLayout(detail.deck.id, target.board);
          const colCards = cardsForListColumn(
            sortCards(detail.cards.filter((c) => c.board === target.board)),
            target.board,
            target.colId,
            layout.columns[0]?.id === target.colId
          ).filter((c) => c.id !== source.id);
          if (colCards.length > 0) {
            const first = colCards[0];
            // Insert before first card in the column (front of stack)
            const boardList = sortCards(
              detail.cards.filter((c) => c.board === target.board)
            );
            const without = boardList.filter((c) => c.id !== source.id);
            const firstIdx = without.findIndex((c) => c.id === first.id);
            const insertAt = firstIdx < 0 ? 0 : firstIdx;
            const src = boardList.find((c) => c.id === source.id) ?? source;
            const nextOrder = [
              ...without.slice(0, insertAt),
              src,
              ...without.slice(insertAt),
            ];
            const orderedIds = nextOrder.map((c) => c.id);
            setDetail((prev) => {
              if (!prev) return prev;
              const orderMap = new Map(orderedIds.map((id, i) => [id, i]));
              return {
                ...prev,
                cards: prev.cards.map((c) =>
                  orderMap.has(c.id)
                    ? { ...c, sort_order: orderMap.get(c.id)! }
                    : c
                ),
              };
            });
            void reorderBoardCards(orderedIds);
          } else {
          }
        });
      })();
      return;
    }

    if (target.kind === "listcol-new") {
      void (async () => {
        await ensureBoardThen(source, target.board, () => {
          createColumnAndPlace(target.board, source.id);
        });
      })();
      return;
    }

    if (target.kind === "group") {
      if (source.board !== target.board) {
        void moveCardToBoard(source, target.board);
      }
      return;
    }
  }

  async function toggleOracle(card: DeckCard) {
    if (expandedOracleId === card.id) {
      setExpandedOracleId(null);
      return;
    }
    setExpandedOracleId(card.id);
    if (oracleCache[card.id] != null) return;
    const { card: sc } = await fetchCardById(card.scryfall_id);
    const text = sc ? getOracleText(sc).trim() : "";
    setOracleCache((prev) => ({
      ...prev,
      [card.id]: text || "No oracle text.",
    }));
  }

  function openCardModal(card: DeckCard, jump: ModalJump = "deck") {
    setScrollJump(jump);
    setScrollToken((n) => n + 1);
    setScrollId(card.id);
  }

  function onCardContext(e: { preventDefault: () => void; clientX: number; clientY: number }, card: DeckCard) {
    e.preventDefault();
    setCtxMenu({ x: e.clientX, y: e.clientY, card });
  }

  function onImageCardTap(card: DeckCard, el: HTMLElement) {
    document
      .querySelectorAll("[data-action-anchor]")
      .forEach((n) => n.removeAttribute("data-action-anchor"));
    el.setAttribute("data-action-anchor", card.id);
    const r = el.getBoundingClientRect();
    setImageActionPos({
      x: Math.max(8, Math.min(r.right - 46, window.innerWidth - 50)),
      y: Math.max(8, r.top + 6),
    });
    setImageActionId(card.id);
  }

  useEffect(() => {
    if (!imageActionId) return;
    function onAway(e: PointerEvent) {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      if (t.closest("[data-action-anchor]") || t.closest("[data-image-more]")) return;
      peekPending.current = true;
      peekScroll.current = window.scrollY;
      setImageActionId(null);
      document
        .querySelectorAll("[data-action-anchor]")
        .forEach((n) => n.removeAttribute("data-action-anchor"));
    }
    document.addEventListener("pointerdown", onAway);
    return () => document.removeEventListener("pointerdown", onAway);
  }, [imageActionId]);

  useEffect(() => {
    if (imageActionId) {
      peekPending.current = false;
      return;
    }
    if (!peekPending.current) return;
    function unreveal() {
      peekPending.current = false;
      window.dispatchEvent(new Event("deckapp:unreveal"));
    }
    function onSecondTap(e: PointerEvent) {
      const t = e.target as HTMLElement | null;
      if (t?.closest("[data-stack-idx]") || t?.closest("[data-image-more]")) return;
      unreveal();
    }
    function onScroll() {
      if (Math.abs(window.scrollY - peekScroll.current) > window.innerHeight * 0.3) {
        unreveal();
      }
    }
    document.addEventListener("pointerdown", onSecondTap);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onSecondTap);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [imageActionId]);

  useEffect(() => {
    if (!imageActionId) return;
    function sync() {
      const el = document.querySelector(
        `[data-action-anchor="${imageActionId}"]`
      ) as HTMLElement | null;
      if (!el || !el.isConnected) {
        setImageActionId(null);
        return;
      }
      const r = el.getBoundingClientRect();
      const off =
        r.bottom < 8 ||
        r.top > window.innerHeight - 8 ||
        r.right < 8 ||
        r.left > window.innerWidth - 8;
      if (off) {
        setImageActionId(null);
        el.removeAttribute("data-action-anchor");
        return;
      }
      setImageActionPos({
        x: Math.max(8, Math.min(r.right - 46, window.innerWidth - 50)),
        y: Math.max(8, r.top + 6),
      });
    }
    sync();
    window.addEventListener("scroll", sync, true);
    window.addEventListener("resize", sync);
    return () => {
      window.removeEventListener("scroll", sync, true);
      window.removeEventListener("resize", sync);
    };
  }, [imageActionId]);

  function onAddFromDrawer(dc: DrawerCardView) {
    if (!id || !isOwner) return;
    if (!dc.scryfall_id) {
      setError("This drawer card is missing a Scryfall id. Open the card page first.");
      return;
    }
    stageCard({
      id: dc.scryfall_id,
      oracle_id: dc.oracle_id,
      name: dc.name,
      type_line: dc.type_line,
      mana_cost: dc.mana_cost,
      cmc: dc.cmc,
      color_identity: dc.effective_color_identity?.length ? dc.effective_color_identity : dc.color_identity,
    }, "main", 1);
  }

  async function onAdjustFromDrawer(dc: DrawerCardView, delta: number) {
    if (!detail || !isOwner || !user) return;
    const oracle = dc.oracle_id.toLowerCase();
    // Prefer mainboard row; fall back to any board
    const onMain = detail.cards.find(
      (c) => c.oracle_id.toLowerCase() === oracle && c.board === "main"
    );
    const any = detail.cards.find(
      (c) => c.oracle_id.toLowerCase() === oracle
    );
    const target = onMain ?? any;
    if (delta < 0) {
      if (!target) return;
      await onQty(target, delta);
      return;
    }
    // delta > 0 → same as add
    void onAddFromDrawer(dc);
  }

  async function onApplyDrawer(cards: DrawerCardView[]) {
    if (!id || !isOwner || cards.length === 0) return 0;
    const ready = cards.filter((card) => card.scryfall_id);
    if (!ready.length) {
      throw new Error("Those drawer cards are missing print ids.");
    }
    await onBulkImport(ready.map((card) => ({
      name: card.name,
      card: {
        id: card.scryfall_id as string,
        oracle_id: card.oracle_id,
        name: card.name,
        type_line: card.type_line,
        mana_cost: card.mana_cost ?? undefined,
        cmc: card.cmc ?? undefined,
        color_identity: card.color_identity,
        set: "",
        set_name: "",
        rarity: "",
        collector_number: "",
        layout: "normal",
      },
      quantity: 1,
      board: "main" as const,
    })));
    return ready.length;
  }

  useEffect(() => {
    if (!detail || !id) {
      publishDeckPageControls(null);
      return;
    }
    publishDeckPageControls({
      viewMode,
      groupMode,
      cardSort,
      sortDir,
      formatId: detail.deck.format,
      formats: [
        ...BUILTIN_FORMATS.map((f) => ({ id: f.id, name: f.name })),
        ...houseFormats.map((f) => ({ id: `house:${f.id}`, name: f.name })),
      ],
      isOwner,
      tools: null,
      setGroup: changeGroupMode,
      setView: changeViewMode,
      setSort: (sort) => patchTab({ sort }),
      setDir: (dir) => patchTab({ sortDir: dir }),
      setFormat: (format) => {
        void updateDeck(id, { format }).then(({ deck, error: err }) => {
          if (err || !deck) {
            setError(err ?? "Could not update format");
            return;
          }
          setDetail((prev) => (prev ? { ...prev, deck } : prev));
        });
      },
      canCopy: Boolean(user),
      isPublic: detail.deck.is_public,
      isComplete: Boolean(detail.deck.completed_at),
      parentId,
      history: history.map((snap) => ({ at: snap.at, label: snap.label })),
      onClone: () => setCopyAsk("clone"),
      onBranches: () => setBranchManagerOpen(true),
      onRestore: (at) => {
        const snap = history.find((item) => item.at === at);
        if (snap) void restoreSnapshot(snap);
      },
      onToggleComplete: () => {
        const next = !detail.deck.completed_at;
        void setDeckComplete(id, next).then(({ deck, error: err }) => {
          if (err || !deck) {
            setError(err ?? "Could not update the deck.");
            return;
          }
          setDetail((prev) => (prev ? { ...prev, deck } : prev));
        });
      },
      onTogglePublic: () => {
        const next = !detail.deck.is_public;
        void updateDeck(id, { is_public: next }).then(({ deck, error: err }) => {
          if (err || !deck) {
            setError(err ?? "Could not update visibility");
            return;
          }
          setDetail((prev) => (prev ? { ...prev, deck } : prev));
        });
      },
    });
  });

  if (!authLoading && !user) {
    return <Navigate to="/login" replace />;
  }

  const [extHover, setExtHover] = useState(false);

  function isExternalCardDrag(e: ReactDragEvent) {
    const types = [...e.dataTransfer.types];
    return (
      types.includes("text/plain") ||
      types.includes("text/uri-list") ||
      types.includes("application/x-deckapp-card")
    );
  }

  async function placeExternal(e: ReactDragEvent, board: DeckBoard) {
    const hints = parseExternalCardDrop(e.dataTransfer);
    e.preventDefault();
    e.stopPropagation();
    setExtHover(false);
    for (const h of hints) {
      await addByName(h.id || h.name, board);
    }
  }

  return (
    <div
      className={`${transitions.page} ${styles.page}`}
      onDragEnter={(e) => {
        if (isExternalCardDrag(e)) setExtHover(true);
      }}
      onDragOver={(e) => {
        if (isExternalCardDrag(e)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setExtHover(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setExtHover(false);
      }}
      onDrop={(e) => void placeExternal(e, addTargetBoard)}
    >
      {extHover && isOwner && (
        <div className={styles.extDropBar} role="dialog" aria-label="Drop card onto a board">
          <span>Drop onto</span>
          {BOARDS.map((b) => (
            <button
              key={b.id}
              type="button"
              className={styles.extDropBtn}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.dataTransfer.dropEffect = "copy";
              }}
              onDrop={(e) => void placeExternal(e, b.id)}
            >
              {b.label}
            </button>
          ))}
        </div>
      )}
      <div className={styles.topBar}>
        <Link to="/my-decks" className={styles.backLink}>
          ← My decks
        </Link>
        <div className={styles.topBarRight}>
          {legalityIssues.length > 0 && (
            <LegalityDropdown issues={legalityIssues} />
          )}
          {isOwner && (
            <div className={styles.historyBtns}>
              <button type="button" className={styles.historyBtn} disabled={!canUndo} onClick={() => void undoDeck()}>
                Undo
              </button>
              <button type="button" className={styles.historyBtn} disabled={!canRedo} onClick={() => void redoDeck()}>
                Redo
              </button>
            </div>
          )}
          {id && (
            <Button to={`/play/${id}`} level="primary" className={styles.primaryBtn}>
              Play
            </Button>
          )}
        </div>
      </div>

      {initialLoading && (
        <div className={styles.skeleton} aria-label="Loading deck">
          <div className={styles.skeletonRow} />
          <div className={styles.skeletonRow} />
          <div className={styles.skeletonRow} />
        </div>
      )}
      {error && (
        <ErrorNotice message={error} onDismiss={() => setError(null)} />
      )}

      {!initialLoading && detail && (
        <>
          <header className={styles.header}>
            <div>
              <DeckTitleEditor
                name={detail.deck.name}
                description={detail.deck.description ?? ""}
                isOwner={isOwner}
                onSave={onSaveIdentity}
              />
              <p className={styles.meta}>
                <span className={styles.format}>{formatRule.name}</span>
                {(detail.deck.colors_known || commanderColorIdentity.length > 0) && (
                  <ColorPips identity={detail.deck.colors_known ? detail.deck.color_identity : commanderColorIdentity} />
                )}
                {detail.deck.completed_at ? <span className={styles.done}>Complete</span> : null}
                <span>
                  {totalCards} card{totalCards === 1 ? "" : "s"} ·{" "}
                  {deckCards.length} unique
                </span>
              </p>
            </div>
            <PanelTabs
              tabs={PANEL_TABS}
              active={panel}
              tagCount={detail.tags.length}
              onChange={setPanel}
            />
          </header>

          <FlowPanel id={panel} order={["deck", "stats", "tokens", "tags"]} kind="tab">
          {(panel === "deck" || panel === "tokens") && (
            <>
              <div className={styles.composer}>
                {isOwner && (
                  <div className={styles.addSection}>
                    <AddCardRow
                      panel={panel}
                      query={query}
                      suggestions={suggestions}
                      suggestOpen={suggestOpen}
                      tokenBusy={tokenBusy}
                      boards={BOARDS}
                      addTargetBoard={addTargetBoard}
                      searchOpen={searchOpen}
                      wrapRef={wrapRef}
                      onQuery={setQuery}
                      onAdd={(name) => void addByName(name)}
                      onPick={pickSuggestion}
                      onSearch={(q) => {
                        setQuery("");
                        setSuggestOpen(false);
                        setDeckSearch({ q, n: Date.now() });
                        setSearchOpen(true);
                      }}
                      onSelectBoard={setAddTargetBoard}
                      onToggleSearch={() => setSearchOpen((v) => !v)}
                      onRefreshTokens={() => void refreshTokens()}
                    />
                  </div>
                )}
                <DeckToolbar
                  cardFilter={cardFilter}
                  onFilter={(filter) => patchTab({ filter })}
                  tools={panel === "deck" ? (
                    <DeckToolRow
                      isOwner={isOwner}
                      deckName={detail.deck.name}
                      cards={detail.cards}
                      deckTokens={deckTokens}
                      commanderColorIdentity={commanderColorIdentity}
                      deckQtyByOracle={deckQtyByOracle}
                      exportSections={exportSections}
                      onBulkImport={onBulkImport}
                      onAddFromDrawer={(c) => void onAddFromDrawer(c)}
                      onAdjustFromDrawer={(c, d) => void onAdjustFromDrawer(c, d)}
                      onApplyDrawer={onApplyDrawer}
                      onAddCombo={(card) =>
                        stageCard({
                          id: card.scryfall_id || card.id,
                          oracle_id: card.oracle_id,
                          name: card.name,
                          type_line: card.type_line,
                          image: card.image ?? null,
                        }, "main", 1)
                      }
                    />
                  ) : null}
                />
              </div>
              {panel === "deck" && isOwner && (
                <DeckSearchDockHost
                  open={searchOpen}
                  cards={detail?.cards ?? []}
                  colorIdentity={!!formatRule.colorIdentity}
                  commanderColorIdentity={commanderColorIdentity}
                  onAddCard={(c) => void addScryfallCard(c)}
                  onUndoAdd={(c) => {
                    const oracle = (c.oracle_id ?? c.id).toLowerCase();
                    const rows = detail?.cards.filter((x) => x.oracle_id.toLowerCase() === oracle) ?? [];
                    const live = rows.find((x) => x.board === addTargetBoard) ?? rows[0];
                    if (live) void onQty(live, -1);
                  }}
                  onClose={() => setSearchOpen(false)}
                  externalQuery={deckSearch}
                />
              )}
            </>
          )}

          {panel === "tags" && (
            <DeckTagsPanel
              tags={detail.tags}
              isOwner={isOwner}
              newTagName={newTagName}
              onNewTagName={setNewTagName}
              onCreate={onCreateTag}
              onRename={(tag, name) => void onRenameTag(tag, name)}
              onDelete={(t) => void onDeleteTag(t)}
            />
          )}

          {panel === "stats" && (
            <DeckStatsPanel
              deckId={detail.deck.id}
              cards={detail.cards}
              tags={detail.tags}
              totalCards={totalCards}
              boardCounts={boardCounts}
            />
          )}

          {(panel === "deck" || panel === "tokens") && (
            <FlowPanel id={`${viewMode}:${groupMode}`} kind="mode">
            {viewMode === "image" && (
            <DeckImageView
              panel={panel}
              isOwner={isOwner}
              isMobile={isMobile}
              groupMode={groupMode}
              addTargetBoard={addTargetBoard}
              freshKey={fresh?.key ?? null}
              displaySections={displaySections}
              listLayouts={listLayouts}
              deckId={detail.deck.id}
              issuesByOracle={issuesByOracle}
              mobileDropZones={mobileDropZones}
              desktopDropZones={desktopDropZones}
              tokenCards={tokenCards}
              stackImageSrc={stackImageSrc}
              looksMultiFace={looksMultiFace}
              onImageCardTap={onImageCardTap}
              onBoard={(c, b) => void moveCardToBoard(c, b)}
              onRemove={(c) => void onRemove(c)}
              onOpenScroll={(c) => openCardModal(c)}
              onCardContext={onCardContext}
              onQty={(c, d) => void onQty(c, d)}
              toggleStackFace={toggleStackFace}
              handleImageDrop={handleImageDrop}
              faceView={faceView}
              onRenameColumn={renameListColumn}
              onAddColumn={addListColumn}
              onRemoveColumn={removeListColumn}
            />
            )}
            {viewMode === "text" && wrapTextList(
            <DeckTextView
              displaySections={
                groupMode === "none" && detail
                  ? displaySections.map((board) => {
                      const layout =
                        listLayouts[board.id] ?? getListColumnLayout(detail.deck.id, board.id);
                      return {
                        ...board,
                        groups:
                          board.id === "commander"
                            ? [{ key: "commander", label: "", cards: board.cards }]
                            : layout.columns.map((col, i) => ({
                                key: col.id,
                                label: col.name,
                                cards: cardsForListColumn(board.cards, board.id, col.id, i === 0),
                              })),
                      };
                    })
                  : displaySections
              }
              groupMode={groupMode}
              addTargetBoard={addTargetBoard}
              freshKey={fresh?.key ?? null}
              isOwner={isOwner}
              issuesByOracle={issuesByOracle}
              expandedId={expandedOracleId}
              oracleById={oracleCache}
              imageFor={(c) => imageUrls[c.id]}
              onToggleOracle={(c) => openCardModal(c)}
              onCardContext={onCardContext}
              onQty={(c, d) => void onQty(c, d)}
              onMore={(c, x, y) => setCtxMenu({ x, y, card: c })}
              dragList={groupMode === "none" && isOwner}
              onRenameColumn={renameListColumn}
              onAddColumn={addListColumn}
              onRemoveColumn={removeListColumn}
            />
          )}
            </FlowPanel>
          )}
          </FlowPanel>
        </>
      )}

      <DeckCardActions
        imageActionId={imageActionId}
        imageActionPos={imageActionPos}
        isMobile={isMobile}
        viewMode={viewMode}
        detail={detail}
        tokenCards={tokenCards}
        ctxMenu={ctxMenu}
        enhanceCard={enhanceCard}
        isOwner={isOwner}
        panel={panel}
        groupMode={groupMode}
        listLayouts={listLayouts}
        boards={BOARDS}
        deckTokens={deckTokens}
        stackImageSrc={stackImageSrc}
        onCloseMenu={() => setCtxMenu(null)}
        onOpenMenu={(x, y, card) => setCtxMenu({ x, y, card })}
        onEnhance={(c) => setEnhanceCard(c)}
        onCloseEnhance={() => setEnhanceCard(null)}
        onOpenModal={(c, jump) => openCardModal(c, jump as never)}
        onQty={(c, d) => void onQty(c, d)}
        onRemove={(c) => void onRemove(c)}
        onApplyQuantity={(c, q) => void applyQuantity(c, q)}
        moveCardToBoard={(c, b) => void moveCardToBoard(c, b)}
        placeCardInListColumn={placeCardInListColumn}
      />
      {scrollId && (
        <DeckScrollStage
          cards={scrollCards}
          startId={scrollId}
          textMode={scrollText}
          isOwner={isOwner}
          deckId={id}
          tags={detail?.tags ?? []}
          jump={scrollJump}
          jumpToken={scrollToken}
          imageFor={(c) => stackImageSrc(c)}
          onClose={() => setScrollId(null)}
          onQty={(c, d) => void onQty(c, d)}
          onBoard={(c, b) => void moveCardToBoard(c, b)}
          onRemove={(c) => void onRemove(c)}
          onToggleTag={(c, tag) => void toggleTag(c, tag)}
          onCreateTag={async (name) => {
            if (!id || !isOwner) return null;
            const { tag, error: err } = await createDeckTag(id, name);
            if (err || !tag) { setError(err ?? "Could not create tag."); return null; }
            setDetail((prev) => prev ? { ...prev, tags: [...prev.tags, tag].sort((a, b) => a.name.localeCompare(b.name)) } : prev);
            return tag;
          }}
        />
      )}
      {id && (
        <BranchManagerDialog
          open={branchManagerOpen}
          deckId={id}
          tree={branchTree(id)}
          onClose={() => setBranchManagerOpen(false)}
          onNewBranch={() => { setBranchManagerOpen(false); setCopyAsk("branch"); }}
        />
      )}
      {copyAsk && (
        <CopyReadyDialog
          title={copyAsk === "branch" ? "Branch this deck?" : "Clone this deck?"}
          body={
            copyAsk === "branch"
              ? "This makes a private copy and links it to this deck so you can compare the branch later."
              : "This makes a private copy. Cloning does not keep a comparison link."
          }
          confirmLabel={copyAsk === "branch" ? "Branch" : "Clone"}
          cancelLabel="Cancel"
          busy={copyBusy}
          onCancel={() => setCopyAsk(null)}
          onConfirm={() => void copyThis(copyAsk === "branch")}
        />
      )}
      {copyReady && (
        <CopyReadyDialog
          title={copyReady.kind === "branch" ? "Branch ready" : "Clone ready"}
          body={`${copyReady.name} has been built.`}
          cancelLabel="Stay here"
          onCancel={() => setCopyReady(null)}
          extra={{ label: "Open new deck", onClick: () => navigate(`/deck/${copyReady.id}`) }}
        />
      )}
      <CardHoverPreview
        card={hoverCard}
        src={hoverSrc}
        x={hoverPos.x}
        y={hoverPos.y}
      />
    </div>
  );
}
