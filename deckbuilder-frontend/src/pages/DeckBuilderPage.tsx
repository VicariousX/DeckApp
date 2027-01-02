import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type DragEvent as ReactDragEvent,
  type ReactNode,
} from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "../components/Button";
import { useAuth } from "../auth/AuthProvider";
import { useArtPreferences } from "../auth/ArtPreferencesProvider";
import { ManaCost } from "../components/ManaCost";
import { scryfallCdnImage } from "../utils/scryfall";
import { fetchCardById, fetchCardSuggestions, fetchDeckFacts, fetchNamedCard, fetchTokenAutocomplete, type CardSuggestion } from "../lib/scryfallApi";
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
} from "../lib/deckPreferences";
import { ensureUserCardFromScryfall } from "../services/userCardService";
import { hydrateProfileLibrary } from "../services/profileLibrary";
import { useDeckCardHover } from "../hooks/useDeckCardHover";
import { useIsMobile } from "../hooks/useIsMobile";
import { intoColumn, intoNewColumn, useListColumns } from "../hooks/useListColumns";
import { useDeckCardActions } from "../hooks/useDeckCardActions";
import { useDeckSession } from "../hooks/useDeckSession";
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
  UNTAGGED,
  boardDropId,
  dropCards,
  groupDropId,
  inOrder,
  listColDropId,
  listColNewDropId,
  planDrop,
  type DropPlan,
} from "../lib/deck/cardDrop";
import type { CardSpot } from "../lib/deck/dropSpot";
import { TYPE_GROUP_ORDER } from "../lib/cards/cardTypes";
import { CardDragLayer, type DropPlace, type PickHow } from "../components/CardDragLayer";
import { SelectionBar } from "../components/SelectionBar";
import { BOARD_SHORT } from "../components/boardNames";
import { RateLimitedImg } from "../components/RateLimitedImg";
import { StackCards } from "../components/StackCards";
import { DrawerPanel } from "../components/DrawerPanel";
import type { BulkResolvedEntry } from "../lib/cards/importList";
import { TextExportMenu } from "../components/TextExportMenu";
import type { ScryfallCard } from "../types/scryfallCard";
import { suggestionId } from "../lib/suggest";
import { DeckStatsPanel } from "../components/DeckStatsPanel";
import {
  generateDeckTokens,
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
import { addCards, cardKey, findCard, restoreCards, setQuantity, toggleTag as toggleCardTag } from "../lib/deck/deckState";
import type { ExportSection } from "../lib/cards/exportCardList";
import type { DrawerCardView } from "../types/drawer";
import {
  colorIdentityFromManaCost,
  normalizeColorIdentity,
  type ColorLetter,
} from "../lib/cards/cardSort";
import {
  cloneDeck,
  peekDeckImages,
  rememberDeckImages,
  setDeckComplete,
  syncDeckColor,
  updateDeck,
} from "../services/deckService";
import { loadHistory, openHistory, rememberDeck, type DeckSnapshot } from "../services/deckHistory";
import { branchesFor, branchTree, openBranches, renameBranchLabel, saveBranch, type BranchNode } from "../services/deckBranches";
import { loadDeckTokens, openDeckTokens, saveDeckTokens } from "../services/deckTokenStore";
import { CopyReadyDialog } from "../components/CopyReadyDialog";
import { ColorPips } from "../components/ColorPips";
import type { DeckBoard, DeckCard, DeckDetail, DeckTag } from "../types/deck";
import { checkDeck, type CardLegality, type LegalityIssue } from "../lib/formats/checkLegality";
import { legalityFacts } from "../lib/formats/deckFacts";
import { useThemeUnlocks } from "../components/ThemeUnlockNotice";
import { LegalityDropdown } from "../components/LegalityDropdown";
import { PanelTabs, type PanelTab } from "../components/PanelTabs";
import { FlowPanel } from "../layout/FlowPanel";
import { usePageTitle } from "../lib/pageTitle";
import { CommandZone } from "../components/CommandZone";
import { CommanderArt } from "../components/CommanderArt";
import { CommanderHelp } from "../components/CommanderHelp";
import { DeckBar } from "../components/DeckBar";
import { DeckComboPanel } from "../components/DeckComboPanel";
import type { ComboCard } from "../lib/combos";
import { LinkMaker } from "../components/LinkMaker";
import { linkCardOf } from "../utils/linkCard";
import { LinkPickingContext, useDeckLinks, type LinkPicking } from "../hooks/useDeckLinks";
import { LibraryTool, type DeckTool } from "../components/LibraryTool";
import { DeckSearchDockHost } from "../components/DeckSearchDockHost";
import { DeckImageView } from "../components/DeckImageView";
import { DeckTextView } from "../components/DeckTextView";
import { DeckCardActions } from "../components/DeckCardActions";
import { DeckTagsPanel } from "../components/DeckTagsPanel";
import { canViewDeck } from "../lib/deck/deckAccess";
import { NewCardsReview } from "../components/NewCardsReview";
import { useCardPrefs } from "../lib/cardPrefs";
import { useNewCards } from "../hooks/useNewCards";
import { DeckUnavailable } from "../components/DeckUnavailable";
import { DeckTitleEditor } from "../components/DeckTitleEditor";
import { DeckScrollStage } from "../components/DeckScrollStage";
import { getDeckScrollText, onDeckScrollText } from "../lib/deckScrollPreference";
import { BranchManagerDialog } from "../components/BranchManagerDialog";
import { QtyControl } from "../components/QtyControl";
import { CardTagPicker } from "../components/CardTagPicker";
import { ErrorNotice } from "../components/ErrorNotice";
import { BUILTIN_FORMATS, resolveFormat, type HouseFormat } from "../lib/formats/rules";
import { loadHouseFormats, loadRemoteHouseFormats, saveHouseFormats } from "../services/houseFormatService";
import transitions from "../styles/pageTransitions.module.css";
import styles from "./DeckBuilderPage.module.css";

const NO_CARDS: DeckCard[] = [];
const NO_IDS: ReadonlySet<string> = new Set();

type GroupMode = "type" | "tag" | "none" | "grid";

const BOARDS: { id: DeckBoard; label: string }[] = [
  { id: "commander", label: "Commander" },
  { id: "main", label: "Mainboard" },
  { id: "side", label: "Sideboard" },
  { id: "maybe", label: "Maybeboard" },
];

const PANEL_TABS: { id: PanelTab; label: string }[] = [
  { id: "deck", label: "Cards" },
  { id: "stats", label: "Stats" },
  { id: "combos", label: "Combos" },
  { id: "tokens", label: "Tokens" },
  { id: "tags", label: "Tags" },
];

export function DeckBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const themeUnlocks = useThemeUnlocks();
  const {
    hoverCard,
    hoverSrc,
    hoverPos,
    warmCache,
  } = useDeckCardHover();
  const { resolveImageUrl, artRevision } = useArtPreferences();

  const {
    session,
    detail: openDetail,
    loading: deckLoading,
    problem,
    missing,
    canUndo,
    canRedo,
  } = useDeckSession(id, user?.id ?? null, !authLoading);
  // A deck opened before signing out is still in memory. Only show it to someone who may read it.
  const savedDetail = openDetail && canViewDeck(openDetail.deck, user?.id ?? null) ? openDetail : null;
  const initialLoading = deckLoading || Boolean(openDetail && !savedDetail);
  /** Cards typed by name that are still being looked up. They are shown, but are not part of the deck yet. */
  const [lookups, setLookups] = useState<DeckCard[]>([]);
  const detail = useMemo<DeckDetail | null>(
    () =>
      savedDetail && lookups.length
        ? { ...savedDetail, cards: [...savedDetail.cards, ...lookups.filter((row) => row.deck_id === id)] }
        : savedDetail,
    [savedDetail, lookups, id]
  );
  const [houseFormats, setHouseFormats] = useState<HouseFormat[]>([]);
  const [history, setHistory] = useState<DeckSnapshot[]>([]);
  const [branchManagerOpen, setBranchManagerOpen] = useState(false);
  const [branches, setBranches] = useState<BranchNode[]>([]);
  const parentId = branches.find((node) => node.id === id)?.parentId ?? null;
  const [copyAsk, setCopyAsk] = useState<null | "clone" | "branch">(null);
  const [copyReady, setCopyReady] = useState<{ id: string; name: string; kind: "clone" | "branch" } | null>(null);
  const [copyBusy, setCopyBusy] = useState(false);
  const [legalityCards, setLegalityCards] = useState<Record<string, CardLegality>>({});
  const [filterFacts, setFilterFacts] = useState<Record<string, CardFilterFacts>>({});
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

  /** The deck whose saved tokens have arrived. Until then, making new ones could replace them. */
  const [tokensFor, setTokensFor] = useState<string | null>(null);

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

  const shownDeck = useRef(id);
  useEffect(() => {
    shownDeck.current = id;
  }, [id]);

  async function refreshTokens() {
    if (!detail) return;
    setTokenBusy(true);
    const deckId = detail.deck.id;
    const { tokens, error: err } = await generateDeckTokens(detail.cards, deckTokens);
    setTokenBusy(false);
    saveDeckTokens(deckId, tokens, isOwner);
    // Another deck may have opened meanwhile.
    if (shownDeck.current !== deckId) return;
    if (err) setError(err);
    setDeckTokens(tokens);
  }

  useEffect(() => {
    if (panel !== "tokens" || !detail?.cards.length || tokensFor !== detail.deck.id) return;
    if (deckTokens.length) return;
    void refreshTokens();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel, detail?.deck.id, tokensFor]);
  const [addTargetBoard, setAddTargetBoard] = useState<DeckBoard>("main");
  const [searchOpen, setSearchOpen] = useState(false);
  const [tool, setTool] = useState<DeckTool | null>(null);
  const [extHover, setExtHover] = useState(false);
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
  const {
    listLayouts,
    reloadLayouts,
    editWithLayouts,
    renameListColumn,
    addListColumn,
    removeListColumn,
    moveListColumn,
    moveGroupColumn,
  } = useListColumns(detail?.deck?.id, session);
  /** Cards picked to act on together. `asked` stays on with none picked, until the person is done. */
  const [picks, setPicks] = useState<{ ids: ReadonlySet<string>; asked: boolean; last: number } | null>(null);
  useEffect(() => setPicks(null), [id, panel]);

  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<CardSuggestion[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [looking, setLooking] = useState(false);
  const [focusCall, setFocusCall] = useState(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const suggestionsRef = useRef<CardSuggestion[]>([]);
  suggestionsRef.current = suggestions;

  const [newTagName, setNewTagName] = useState("");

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
      setLooking(false);
      return;
    }
    // A slow answer to an earlier spelling must not replace a newer one.
    let stale = false;
    debounceRef.current = setTimeout(async () => {
      if (panel === "tokens") {
        setLooking(true);
        const { names } = await fetchTokenAutocomplete(q);
        if (stale) return;
        setLooking(false);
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
      setLooking(true);
      const { cards } = await fetchCardSuggestions(q);
      if (stale) return;
      setLooking(false);
      setSuggestions(cards.slice(0, 8));
      setSuggestOpen(cards.length > 0);
    }, 200);
    return () => {
      stale = true;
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
      if (!cancel) reloadLayouts(deckId);
    })();
    return () => {
      cancel = true;
    };
  }, [detail?.deck?.id, user, reloadLayouts]);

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

  const { commandZone: commandLook } = useCardPrefs();
  const [artEditing, setArtEditing] = useState(false);

  useEffect(() => {
    if (viewMode === "text" && groupMode === "grid") patchTab({ group: "none" });
  }, [viewMode, groupMode]);


  const isOwner = Boolean(user && detail && detail.deck.user_id === user.id);

  const openDeckId = detail?.deck.id;
  useEffect(() => {
    if (!openDeckId) return;
    setDeckTokens(loadDeckTokens(openDeckId));
    setHistory(loadHistory(openDeckId));
    if (!isOwner) {
      setTokensFor(openDeckId);
      return;
    }
    let left = false;
    void openDeckTokens(openDeckId).then((tokens) => {
      if (left) return;
      setDeckTokens(tokens);
      setTokensFor(openDeckId);
    });
    void openHistory(openDeckId).then((versions) => {
      if (!left) setHistory(versions);
    });
    return () => {
      left = true;
    };
  }, [openDeckId, isOwner]);

  const userId = user?.id ?? null;
  useEffect(() => {
    if (!openDeckId) return;
    branchesFor(userId);
    setBranches(branchTree(openDeckId));
    if (!userId) return;
    let left = false;
    void openBranches(userId).catch(() => {}).then(() => {
      if (!left) setBranches(branchTree(openDeckId));
    });
    return () => {
      left = true;
    };
  }, [openDeckId, userId]);

  const newCards = useNewCards(detail?.deck.id ?? null, isOwner && user ? user.id : null, detail?.cards ?? NO_CARDS);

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


  function snapshot(label: string) {
    if (!id || !session) return;
    rememberDeck(id, session.cards, label);
    setHistory(loadHistory(id));
  }

  function restoreSnapshot(snap: DeckSnapshot) {
    if (!id || !session || !isOwner) return;
    snapshot("Before restore");
    session.edit((cards) => restoreCards(cards, id, snap.cards));
  }

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      event.preventDefault();
      if (!isOwner) return;
      if (event.shiftKey) session?.redo();
      else session?.undo();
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
      await saveBranch(user.id, deck, { id, name: detail.deck.name, parentId, createdAt: detail.deck.created_at });
      setBranches(branchTree(id));
    }
    setCopyAsk(null);
    setCopyReady({ id: deck.id, name: deck.name, kind: branch ? "branch" : "clone" });
  }

  function onBulkImport(entries: BulkResolvedEntry[]) {
    if (!id || !session || !isOwner || !user || !entries.length) return;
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
    session.edit((cards) => addCards(cards, id, inputs, { usePrinting: true }));
    for (const entry of entries) {
      if (entry.card.set) void ensureUserCardFromScryfall(user.id, entry.card);
    }
  }

  const deckCards = useMemo(
    () => (detail?.cards ?? []).filter((c) => c.board === "main" || c.board === "commander"),
    [detail]
  );
  const totalCards = useMemo(
    () => deckCards.reduce((n, c) => n + c.quantity, 0),
    [deckCards]
  );

  const groupOrder = useMemo(
    () =>
      groupMode === "tag" || groupMode === "type"
        ? (listLayouts[`order:${groupMode}`]?.columns ?? []).map((column) => column.id)
        : [],
    [groupMode, listLayouts]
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
        groups: buildGroups(cards, groupMode, detail.tags, cardSort, sortDir, groupOrder),
        count: cards.reduce((n, c) => n + c.quantity, 0),
      };
    });
  }, [detail, groupMode, cardSort, sortDir, cardFilter, filterFacts, groupOrder]);

  /** The bar shown while cards are dragged: every board, then every tag or list, also ones that are far away or empty. */
  const dropPlaces = useMemo((): DropPlace[][] => {
    if (!detail) return [];
    const rows: DropPlace[][] = [BOARDS.map((b) => ({ id: boardDropId(b.id), label: isMobile ? BOARD_SHORT[b.id] : b.label }))];
    if (groupMode === "tag" && detail.tags.length) {
      const tags = [...detail.tags.map((tag) => ({ key: tag.id, label: tag.name })), { key: UNTAGGED, label: "Untagged" }];
      rows.push(inOrder(tags, groupOrder, (tag) => tag.key).map((tag) => ({ id: groupDropId("main", tag.key), label: tag.label })));
    }
    if (groupMode === "none") {
      const lists = BOARDS.flatMap((b) => {
        const columns = b.id === "commander" ? [] : listLayouts[b.id]?.columns ?? [];
        const where = b.id === "main" ? "" : `${BOARD_SHORT[b.id]}: `;
        return columns.length < 2 ? [] : columns.map((col) => ({ id: listColDropId(b.id, col.id), label: where + col.name }));
      });
      rows.push([...lists, { id: listColNewDropId("main"), label: "+ New list" }]);
    }
    return rows;
  }, [groupMode, detail, listLayouts, groupOrder, isMobile]);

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

  const formatRule = resolveFormat(detail?.deck.format || "commander", houseFormats);
  const pricesMatter = (formatRule.rules ?? []).some((rule) => rule.kind === "maxCardPrice" || rule.kind === "maxDeckPrice");
  useEffect(() => {
    if (!detail) return;
    let cancelled = false;
    void fetchDeckFacts(detail.cards, pricesMatter).then(({ cards }) => {
      if (cancelled) return;
      const facts: Record<string, CardFilterFacts> = {};
      for (const card of cards) {
        const oracle = (card.oracle_id || card.id || "").toLowerCase();
        if (!oracle) continue;
        const faces = card.card_faces ?? [];
        facts[oracle] = {
          oracle: [card.oracle_text, ...faces.map((face) => face.oracle_text ?? "")].filter(Boolean).join("\n"),
          colors: card.colors ?? [],
          identity: card.color_identity ?? [],
          cmc: card.cmc,
        };
      }
      setLegalityCards(legalityFacts(cards));
      setFilterFacts(facts);
      const rows = session?.cards ?? [];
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
                // The facts can come from another printing. The picture can't.
                seeded[row.id] = row.scryfall_id === card.id ? url : scryfallCdnImage(row.scryfall_id);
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
  }, [legalityKey, pricesMatter]);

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
    if (!id || !detail || !isOwner) return;
    const key = `${id}:${listSig}`;
    const changed = seenList.current !== "" && seenList.current !== key && seenList.current.startsWith(`${id}:`);
    seenList.current = key;
    let cancelled = false;
    const handle = window.setTimeout(() => {
      void (async () => {
        await session?.settled();
        if (cancelled || session?.unsaved) return;
        const next = await syncDeckColor(id);
        if (next && !cancelled) session?.patchDeck(next);
      })();
    }, changed ? 500 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [id, listSig, session, isOwner]);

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

  const { applyQuantity, onQty, onRemove, moveCardToBoard } = useDeckCardActions({
    session,
    isOwner,
    panel,
    deckTokens,
    setDeckTokens,
    deckId: id,
    saveDeckTokens,
    snapshot,
  });

  function onCreateTag(e: FormEvent) {
    e.preventDefault();
    if (!isOwner) return;
    if (session?.createTag(newTagName)) setNewTagName("");
  }

  function onRenameTag(tag: DeckTag, name: string) {
    if (isOwner) session?.renameTag(tag.id, name);
  }

  async function onSaveIdentity(next: { name: string; description: string }) {
    if (!id) return "Missing deck.";
    const { deck, error: err } = await updateDeck(id, next);
    if (err || !deck) return err ?? "Could not update the deck.";
    session?.patchDeck({ name: deck.name, description: deck.description, updated_at: deck.updated_at });
    renameBranchLabel(id, deck.name);
    setBranches(branchTree(id));
    return null;
  }

  function onDeleteTag(tag: DeckTag) {
    if (!isOwner) return;
    if (!confirm(`Delete tag “${tag.name}”?`)) return;
    session?.deleteTag(tag.id);
  }

  function toggleTag(card: DeckCard, tag: DeckTag) {
    const row = session && findCard(session.cards, card);
    if (isOwner && row) session.edit((cards) => toggleCardTag(cards, row.id, tag.id));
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
    if (!id || !session || !isOwner || qty <= 0) return;
    const oracle = (card.oracle_id || card.id).toLowerCase();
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
    session.edit((cards) =>
      addCards(cards, id, [
        {
          oracle_id: oracle,
          scryfall_id: card.id,
          name: card.name,
          type_line: card.type_line ?? "",
          mana_cost: card.mana_cost ?? null,
          cmc: card.cmc ?? null,
          quantity: qty,
          board,
          color_identity: identity,
        },
      ])
    );
    const row = session.cards.find((item) => cardKey(item) === cardKey({ oracle_id: oracle, board }));
    if (row && image) setImageUrls((prev) => (prev[row.id] ? prev : { ...prev, [row.id]: image }));
    if (row && oracleText) setOracleCache((prev) => (prev[row.id] ? prev : { ...prev, [row.id]: oracleText }));
    setFresh({ key: `${oracle}:${board}`, n: Date.now() });
    // One commander is the usual number, so the next card goes back to the main deck.
    if (board === "commander") setAddTargetBoard("main");
    if (user && "set" in card && card.set) void ensureUserCardFromScryfall(user.id, card as ScryfallCard);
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
      if (isOwner && tokensFor !== id) setDeckTokens(await openDeckTokens(id));
      setDeckTokens((prev) => {
        if (prev.some((t) => t.id === card.id)) {
          const back = prev.map((t) => (t.id === card.id ? { ...t, included: true } : t));
          saveDeckTokens(id, back, isOwner);
          return back;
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
        saveDeckTokens(id, next, isOwner);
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
    setLookups((prev) => {
      if (prev.some((row) => row.id === hold)) return prev;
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
      return [...prev, placeholder];
    });
    const looksId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw);
    const { card, error: fetchErr } = looksId ? await fetchCardById(raw) : await fetchNamedCard(raw);
    setLookups((prev) => prev.filter((row) => row.id !== hold));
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

  function planCardDrop(ids: string[], { target, anchor, zone }: CardSpot) {
    if (!session || !detail) return null;
    const cards = ids.flatMap((cardId) => session.cards.find((card) => card.id === cardId) ?? []);
    return planDrop(cards, target, anchor, {
      groupMode,
      tags: detail.tags,
      ownOrder: cardSort === "default",
      tagOnly: target.kind === "group" && zone.closest("[data-drop-bar]") !== null,
      columnOf: (card) => listColumnOf(card.board, card.id),
      columnName: (board, colId) => listLayouts[board]?.columns.find((col) => col.id === colId)?.name || "Cards",
    });
  }

  /** One edit, and one undo step, however many cards and whatever changes about them. */
  function applyDrop(ids: string[], plan: Omit<DropPlan, "says">): string | null {
    if (!session || !isOwner) return null;
    const { cards, landed } = dropCards(session.cards, ids, plan, sortDir === "desc");
    const moving = plan.board && ids.some((cardId) => session.cards.find((card) => card.id === cardId)?.board !== plan.board);
    if (moving) snapshot(ids.length > 1 ? `Moved ${ids.length} cards` : "Moved card");
    const lists = !plan.column || !plan.board
      ? []
      : [plan.column === "new" ? intoNewColumn(plan.board, landed) : intoColumn(plan.board, landed, plan.column.id)];
    editWithLayouts(lists, () => cards);
    return landed[0] ?? null;
  }

  function onCardsDropped(ids: string[], plan: DropPlan) {
    const landed = applyDrop(ids, plan);
    if (ids.some((cardId) => pickedIds?.has(cardId))) endPicking();
    return landed;
  }

  function onMoveColumn(board: DeckBoard, from: string, to: string) {
    if (groupMode === "none") moveListColumn(board, from, to);
    if (groupMode !== "tag" && groupMode !== "type") return;
    const all = groupMode === "type" ? [...TYPE_GROUP_ORDER] : [...(detail?.tags.map((tag) => tag.id) ?? []), UNTAGGED];
    moveGroupColumn(groupMode, inOrder<string>(all, groupOrder, (key) => key), from, to);
  }

  // --- picking several cards ---

  const pickedCards = picks && session ? session.cards.filter((card) => picks.ids.has(card.id)) : [];
  const pickedIds = picks && new Set(pickedCards.map((card) => card.id));

  /** After something is done with the picked cards, picking stays on only if it was asked for. */
  function endPicking() {
    setPicks((now) => (now?.asked ? { ids: new Set(), asked: true, last: -1 } : null));
  }

  function onPickCard(cardId: string, { shown, at, range, held }: PickHow) {
    setPicks((now) => {
      const ids = new Set(now?.ids);
      if (range && now && now.last >= 0) {
        for (const other of shown.slice(Math.min(now.last, at), Math.max(now.last, at) + 1)) ids.add(other);
      } else if (ids.has(cardId) && !held) ids.delete(cardId);
      else ids.add(cardId);
      const asked = held || Boolean(now?.asked);
      return ids.size || asked ? { ids, asked, last: at } : null;
    });
  }

  function tagPicked(tagId: string, add: boolean) {
    session?.edit((cards) =>
      cards.map((card) => {
        const tags = card.tag_ids ?? [];
        if (!pickedIds?.has(card.id) || tags.includes(tagId) === add) return card;
        return { ...card, tag_ids: add ? [...tags, tagId] : tags.filter((item) => item !== tagId) };
      })
    );
  }

  function removePicked() {
    if (!session || !pickedCards.length) return;
    snapshot(`Removed ${pickedCards.length} card${pickedCards.length === 1 ? "" : "s"}`);
    session.edit((cards) => pickedCards.reduce((list, card) => setQuantity(list, card.id, 0), cards));
    endPicking();
  }

  useEffect(() => {
    if (!picks) return;
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) setPicks(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picks]);

  function openCardModal(card: DeckCard, jump: ModalJump = "places") {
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

  function onAdjustFromDrawer(dc: DrawerCardView, delta: number) {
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
      onQty(target, delta);
      return;
    }
    // delta > 0 → same as add
    onAddFromDrawer(dc);
  }

  async function onApplyDrawer(cards: DrawerCardView[]) {
    if (!id || !isOwner || cards.length === 0) return 0;
    const ready = cards.filter((card) => card.scryfall_id);
    if (!ready.length) {
      throw new Error("Those drawer cards are missing print ids.");
    }
    onBulkImport(ready.map((card) => ({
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

  function changeFormat(format: string) {
    if (!id) return;
    void updateDeck(id, { format }).then(({ deck, error: err }) => {
      if (err || !deck) {
        setError(err ?? "Could not update format");
        return;
      }
      session?.patchDeck({ format: deck.format, updated_at: deck.updated_at });
    });
  }

  function toggleComplete() {
    if (!id || !detail) return;
    const next = !detail.deck.completed_at;
    void session?.afterSaving(() => setDeckComplete(id, next)).then(({ deck, error: err }) => {
      if (err || !deck) {
        setError(err ?? "Could not update the deck.");
        return;
      }
      if (!session.unsaved) session.patchDeck({ completed_at: deck.completed_at, updated_at: deck.updated_at });
      if (deck.completed_at) void themeUnlocks.check(deck);
      else themeUnlocks.dismiss();
    });
  }

  function togglePublic() {
    if (!id || !detail) return;
    void updateDeck(id, { is_public: !detail.deck.is_public }).then(({ deck, error: err }) => {
      if (err || !deck) {
        setError(err ?? "Could not update visibility");
        return;
      }
      session?.patchDeck({ is_public: deck.is_public, updated_at: deck.updated_at });
    });
  }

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

  const links = useDeckLinks(isOwner && user ? user.id : null, detail?.cards ?? NO_CARDS, commanderColorIdentity, { deckId: detail?.deck.id ?? null, open: panel === "combos" });
  const linking = isOwner && panel === "deck";
  const dragging = linking;
  const picking = useMemo<LinkPicking | null>(
    () =>
      linking && links.draft
        ? { picked: new Set(links.draft.parts.flatMap((part) => part.cards).map((card) => card.oracle_id.toLowerCase())), onPick: links.pick }
        : null,
    [linking, links.draft, links.pick]
  );
  const addPiece = (card: ComboCard) =>
    stageCard({
      id: card.scryfall_id || card.id,
      oracle_id: card.oracle_id,
      name: card.name,
      type_line: card.type_line,
      image: card.image ?? null,
    }, "main", 1);

  usePageTitle(detail?.deck.name);
  const titleEditor = detail && (
    <DeckTitleEditor
      name={detail.deck.name}
      description={detail.deck.description ?? ""}
      isOwner={isOwner}
      onSave={onSaveIdentity}
    />
  );
  const commanderHelp = (
    <CommanderHelp
      cards={detail?.cards ?? []}
      onChoose={() => {
        setAddTargetBoard("commander");
        setFocusCall((n) => n + 1);
      }}
      onUse={(card) => moveCardToBoard(card, "commander")}
    />
  );
  const commanders = detail?.cards.filter((card) => card.board === "commander") ?? [];
  // A format without commanders keeps no empty place for one.
  const hasZone = commanders.length > 0 || formatRule.commanderRequired;
  const commandGroup =
    commandLook === "group" &&
    (commanders.length === 0
      ? formatRule.commanderRequired
      : boardSections.some((board) => board.id === "commander" && board.cards.length > 0));
  const commandZone = commandLook !== "group" && hasZone && (
    <CommandZone
      look={commandLook}
      cards={commanders}
      empty={isOwner ? commanderHelp : <span>No commander.</span>}
      imageFor={(card) => imageUrls[card.id]}
      illegal={(card) => issuesByOracle.has(card.oracle_id.toLowerCase())}
      onOpen={(card) => (picking ? links.pick(card) : openCardModal(card))}
      onMenu={(card, x, y) => setCtxMenu({ x, y, card })}
      editing={artEditing}
      onAdjust={isOwner ? () => setArtEditing(true) : undefined}
      onDone={() => setArtEditing(false)}
      drag={dragging}
      picked={pickedIds}
    />
  );
  const headerZone = commandLook === "header" && !missing ? commandZone : null;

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
      <div className={styles.masthead}>
      {headerZone && !initialLoading && (
        <CommanderArt
          cards={commanders}
          look="header"
          imageFor={(card) => imageUrls[card.id]}
          editing={artEditing}
          onDone={() => setArtEditing(false)}
        />
      )}
      <div className={styles.topBar}>
        <Link
          to={user || authLoading ? "/my-decks" : "/decks"}
          className={`btn-menu ${styles.backLink}`}
          aria-label={user || authLoading ? "Back to My decks" : "Back to Public decks"}
        >
          ←<span className={styles.backText}>{user || authLoading ? " My decks" : " Public decks"}</span>
        </Link>
        {isMobile && !initialLoading && detail && titleEditor}
        <div className={styles.topBarRight}>
          {!isMobile && <LegalityDropdown issues={legalityIssues} />}
          {id && !missing && (
            <Button to={`/play/${id}`} kind="main" className={styles.primaryBtn}>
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
      {problem && !missing && <ErrorNotice message={problem} onDismiss={() => session?.dismissProblem()} />}
      {missing && <DeckUnavailable signedIn={Boolean(user)} />}

      {!initialLoading && detail && isMobile && headerZone}
      {!initialLoading && detail && (
          <header className={styles.header}>
            <div>
              {!isMobile && titleEditor}
              {!isMobile && headerZone}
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
              {isMobile && <LegalityDropdown issues={legalityIssues} />}
            </div>
            <PanelTabs
              tabs={isOwner ? PANEL_TABS : PANEL_TABS.filter((tab) => tab.id !== "combos")}
              active={panel}
              tagCount={detail.tags.length}
              onChange={setPanel}
            />
          </header>
      )}
      </div>

      {!initialLoading && detail && (
        <>
          <DeckBar
            panel={panel}
            add={isOwner ? {
              query,
              suggestions,
              suggestOpen,
              wrapRef,
              board: addTargetBoard,
              searchOpen,
              tokenBusy,
              looking,
              startOpen: detail.cards.length === 0,
              focusCall,
              onQuery: setQuery,
              onAdd: (name) => void addByName(name),
              onPick: pickSuggestion,
              onSearch: (q) => {
                setQuery("");
                setSuggestOpen(false);
                setDeckSearch({ q, n: Date.now() });
                setSearchOpen(true);
              },
              onBoard: setAddTargetBoard,
              onToggleSearch: () => setSearchOpen((v) => !v),
              onDrawers: () => setTool("drawers"),
              onRefreshTokens: () => void refreshTokens(),
            } : null}
            filter={cardFilter}
            onFilter={(filter) => patchTab({ filter })}
            view={{
              viewMode,
              groupMode,
              cardSort,
              sortDir,
              onView: changeViewMode,
              onGroup: changeGroupMode,
              onSort: (sort) => patchTab({ sort }),
              onDir: (dir) => patchTab({ sortDir: dir }),
            }}
            deck={{
              isOwner,
              canCopy: Boolean(user),
              formatId: detail.deck.format,
              formats: [
                ...BUILTIN_FORMATS.map((f) => ({ id: f.id as string, name: f.name })),
                ...houseFormats.map((f) => ({ id: `house:${f.id}`, name: f.name })),
              ],
              isPublic: detail.deck.is_public,
              isComplete: Boolean(detail.deck.completed_at),
              parentId,
              history,
              onFormat: changeFormat,
              onToggleComplete: toggleComplete,
              onTogglePublic: togglePublic,
              onImport: () => setTool("import"),
              onExport: () => setTool("export"),
              onClone: () => setCopyAsk("clone"),
              onBranches: () => setBranchManagerOpen(true),
              onRestore: (at) => {
                const snap = history.find((item) => item.at === at);
                if (snap) restoreSnapshot(snap);
              },
            }}
            picking={
              dragging && !links.draft
                ? { on: Boolean(picks), onToggle: () => setPicks((now) => (now ? null : { ids: new Set(), asked: true, last: -1 })) }
                : undefined
            }
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={() => session?.undo()}
            onRedo={() => session?.redo()}
          />
          <LibraryTool
            tool={tool}
            onClose={() => setTool(null)}
            isOwner={isOwner}
            deckName={detail.deck.name}
            cards={detail.cards}
            deckTokens={deckTokens}
            commanderColorIdentity={commanderColorIdentity}
            deckQtyByOracle={deckQtyByOracle}
            exportSections={exportSections}
            onBulkImport={onBulkImport}
            onAddFromDrawer={(c) => onAddFromDrawer(c)}
            onAdjustFromDrawer={(c, d) => onAdjustFromDrawer(c, d)}
            onApplyDrawer={onApplyDrawer}
          />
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
                if (live) onQty(live, -1);
              }}
              onClose={() => setSearchOpen(false)}
              externalQuery={deckSearch}
              boards={BOARDS}
              board={addTargetBoard}
              onBoard={setAddTargetBoard}
            />
          )}

          <LinkPickingContext.Provider value={picking}>
          <div className={links.draft && isOwner ? styles.withMaker : undefined}>
          <div className={`${styles.besideMaker}${picks ? ` ${styles.withPicks}` : ""}`}>
          <FlowPanel id={panel} order={["deck", "stats", "combos", "tokens", "tags"]} kind="tab">
          {panel === "tags" && (
            <DeckTagsPanel
              tags={detail.tags}
              isOwner={isOwner}
              newTagName={newTagName}
              onNewTagName={setNewTagName}
              onCreate={onCreateTag}
              onRename={onRenameTag}
              onDelete={onDeleteTag}
            />
          )}

          {panel === "combos" && isOwner && (
            <DeckComboPanel deckId={detail.deck.id} links={links} onAdd={addPiece} />
          )}

          {panel === "stats" && (
            <DeckStatsPanel
              deckId={detail.deck.id}
              cards={detail.cards}
              tags={detail.tags}
              totalCards={totalCards}
              boardCounts={boardCounts}
              links={links.combos}
              plan={isOwner ? { userId: user?.id ?? null, near: links.links.map((link) => link.combo), onUpdate: links.update } : undefined}
              onOpenCard={(card) => {
                const mine = detail.cards.find((item) => item.oracle_id === card.oracle_id);
                if (mine) openCardModal(mine);
              }}
              onWeb={
                isOwner
                  ? (theme) => {
                      links.look(theme ? { link: suggestionId(theme) } : null);
                      setPanel("combos");
                    }
                  : undefined
              }
              onCombo={(id) => {
                links.look({ link: id });
                setPanel("combos");
              }}
            />
          )}

          {panel === "deck" && commandLook === "banner" && commandZone}
          {(panel === "deck" || panel === "tokens") && (
            <FlowPanel id={`${viewMode}:${groupMode}`} kind="mode">
            {viewMode === "image" && (
            <DeckImageView
              panel={panel}
              isOwner={isOwner}
              commandGroup={commandGroup}
              commanderHelp={commanderHelp}
              isMobile={isMobile}
              groupMode={groupMode}
              addTargetBoard={addTargetBoard}
              freshKey={fresh?.key ?? null}
              newKeys={newCards.keys}
              displaySections={displaySections}
              listLayouts={listLayouts}
              deckId={detail.deck.id}
              issuesByOracle={issuesByOracle}
              stackImageSrc={stackImageSrc}
              looksMultiFace={looksMultiFace}
              onImageCardTap={onImageCardTap}
              onBoard={(c, b) => moveCardToBoard(c, b)}
              onRemove={(c) => onRemove(c)}
              onOpenScroll={(c) => openCardModal(c)}
              onCardContext={onCardContext}
              onQty={(c, d) => onQty(c, d)}
              toggleStackFace={toggleStackFace}
              drag={dragging}
              picked={pickedIds}
              onMoveColumn={onMoveColumn}
              faceView={faceView}
              onRenameColumn={renameListColumn}
              onAddColumn={addListColumn}
              onRemoveColumn={removeListColumn}
            />
            )}
            {viewMode === "text" && (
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
              newKeys={newCards.keys}
              isOwner={isOwner}
              commandGroup={commandGroup}
              commanderHelp={commanderHelp}
              issuesByOracle={issuesByOracle}
              expandedId={expandedOracleId}
              oracleById={oracleCache}
              imageFor={(c) => imageUrls[c.id]}
              onToggleOracle={(c) => openCardModal(c)}
              onCardContext={onCardContext}
              onQty={(c, d) => onQty(c, d)}
              onMore={(c, x, y) => setCtxMenu({ x, y, card: c })}
              drag={dragging}
              picked={pickedIds}
              onMoveColumn={onMoveColumn}
              onRenameColumn={renameListColumn}
              onAddColumn={addListColumn}
              onRemoveColumn={removeListColumn}
            />
          )}
            </FlowPanel>
          )}
          </FlowPanel>
          </div>
          {links.draft && isOwner && (
            <LinkMaker
              draft={links.draft}
              onChange={links.change}
              onSave={links.save}
              onClose={links.close}
              hint="Tap cards or type a name"
              nearby={detail.cards.map(linkCardOf)}
            />
          )}
          </div>
          </LinkPickingContext.Provider>
        </>
      )}

      {dragging && detail && (
        <CardDragLayer
          cards={detail.cards}
          picked={pickedIds ?? NO_IDS}
          picking={Boolean(picks)}
          canPick={!links.draft}
          asPictures={viewMode === "image"}
          places={dropPlaces}
          imageFor={stackImageSrc}
          plan={planCardDrop}
          onDrop={onCardsDropped}
          onMoveColumn={onMoveColumn}
          onPick={onPickCard}
        />
      )}
      {dragging && detail && picks && !links.draft && (
        <SelectionBar
          cards={pickedCards}
          tags={detail.tags}
          lists={
            groupMode === "none"
              ? BOARDS.flatMap((b) =>
                  b.id === "commander" ? [] : (listLayouts[b.id]?.columns ?? []).map((col) => ({ board: b.id, id: col.id, name: col.name || "Cards" }))
                )
              : []
          }
          onAll={() => setPicks({ ids: new Set(scrollCards.map((card) => card.id)), asked: true, last: -1 })}
          onBoard={(board) => {
            applyDrop(pickedCards.map((card) => card.id), { board });
            endPicking();
          }}
          onList={(board, colId) => {
            applyDrop(pickedCards.map((card) => card.id), { board, column: { id: colId } });
            endPicking();
          }}
          onTag={tagPicked}
          onRemove={removePicked}
          onDone={() => setPicks(null)}
        />
      )}

      {newCards.review.length > 0 && (
        <NewCardsReview
          key={detail?.deck.id}
          items={newCards.review}
          imageFor={(c) => imageUrls[c.id]}
          onQty={onQty}
          onBoard={moveCardToBoard}
          onDone={newCards.finish}
        />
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
        onLink={linking ? (c) => { setScrollId(null); links.start([linkCardOf(c)]); } : undefined}
        links={linking ? {
          counts: links.counts,
          onShow: (c) => {
            setScrollId(null);
            links.look({ card: c.oracle_id.toLowerCase() });
            setPanel("combos");
          },
        } : undefined}
        onQty={(c, d) => onQty(c, d)}
        onRemove={(c) => onRemove(c)}
        onApplyQuantity={(c, q) => applyQuantity(c, q)}
        moveCardToBoard={(c, b) => moveCardToBoard(c, b)}
        moveToList={(c, board, colId) => {
          const row = session && findCard(session.cards, c);
          if (row) applyDrop([row.id], { board, column: { id: colId } });
        }}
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
          onContext={onCardContext}
          onQty={(c, d) => onQty(c, d)}
          onBoard={(c, b) => moveCardToBoard(c, b)}
          onRemove={(c) => onRemove(c)}
          onToggleTag={(c, tag) => toggleTag(c, tag)}
          onCreateTag={async (name) => {
            return (isOwner && session?.createTag(name)) || null;
          }}
        />
      )}
      {id && (
        <BranchManagerDialog
          open={branchManagerOpen}
          deckId={id}
          tree={branches}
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
      {themeUnlocks.notice}
    </div>
  );
}
