import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type CSSProperties,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { useIsMobile } from "../../hooks/useIsMobile";
import { useDraggablePanel } from "../../hooks/useDraggablePanel";
import { useNavigate } from "react-router-dom";
import { Button } from "../Button";
import { CATEGORIES, FIELD_TO_CATEGORY } from "../../lib/search/categories";
import { fieldAllowsSymbols, suggestionsFor } from "../../lib/search/autocomplete";
import {
  emptyGroup,
  parseQuery,
  serializeClause,
  serializeQuery,
  type Clause,
  type CmpOp,
  type Group,
  type Node,
  uid,
} from "../../lib/search/syntaxModel";
import { renderManaSymbol } from "../../utils/symbols";
import { useAuth } from "../../auth/AuthProvider";
import {
  loadSearchCatalog,
  loadSearchTokens,
  saveSearchCatalog,
  saveSearchTokens,
  type SavedSearch,
  type SavedToken,
} from "../../services/searchTokenService";
import { loadRemotePins, saveRemotePins } from "../../services/comboService";
import { PillSwitch } from "../PillSwitch";
import { CommanderQueryFlags } from "./CommanderQueryFlags";
import styles from "./AdvancedSearch.module.css";

const SYMBOLS = [
  { insert: "~", label: "~ name" },
  { insert: "{W}", label: "{W}" },
  { insert: "{U}", label: "{U}" },
  { insert: "{B}", label: "{B}" },
  { insert: "{R}", label: "{R}" },
  { insert: "{G}", label: "{G}" },
  { insert: "{C}", label: "{C}" },
  { insert: "{S}", label: "{S}" },
  { insert: "{X}", label: "{X}" },
  { insert: "{T}", label: "{T}" },
  { insert: "{Q}", label: "{Q}" },
  { insert: "{E}", label: "{E}" },
  { insert: "{P}", label: "{P}" },
];

const ALL_OPS: CmpOp[] = [":", "=", ">", "<", ">=", "<="];
const TEXT_OPS: CmpOp[] = [":"];
const NUM_OPS: CmpOp[] = [":", "=", ">", "<", ">=", "<="];

const SHORTCUTS: Record<string, string> = {
  n: "name",
  t: "t",
  o: "o",
  c: "c",
  i: "id",
  m: "m",
  v: "mv",
  p: "pow",
  r: "r",
  f: "f",
  a: "a",
  s: "s",
  k: "kw",
  e: "edhrec",
};

type Pin = { key: string; name: string; category?: string; docked?: boolean };
type PinLayout = "pins-first" | "board-first";
const DEFAULT_PINS: Pin[] = [
  { key: "name", name: "name", category: "name" },
  { key: "t", name: "t", category: "type", docked: true },
  { key: "c", name: "c", category: "colors" },
  { key: "id", name: "id", category: "colors", docked: true },
  { key: "o", name: "o", category: "text", docked: true },
  { key: "m", name: "m", category: "mana" },
  { key: "mv", name: "mv", category: "mana", docked: true },
];
const PIN_STORE = "deckapp.advPins";
const PIN_LAYOUT_STORE = "deckapp.advPinLayout";
const DRAWER_STORE = "deckapp.advTokenDrawer";
const CATALOG_STORE = "deckapp.searchCatalog";

function tokenKey(c: Clause): string {
  return serializeClause(c).trim().toLowerCase();
}

function loadLocalCatalog(): SavedSearch[] {
  try {
    const raw = localStorage.getItem(CATALOG_STORE);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedSearch[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadLocalDrawer(): SavedToken[] {
  try {
    const raw = localStorage.getItem(DRAWER_STORE);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedToken[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadPins(): Pin[] {
  try {
    const raw = localStorage.getItem(PIN_STORE);
    if (!raw) return DEFAULT_PINS;
    const parsed = JSON.parse(raw) as Pin[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_PINS;
    return parsed.filter((p) => p && typeof p.key === "string");
  } catch {
    return DEFAULT_PINS;
  }
}

function loadPinLayout(): PinLayout {
  try {
    const raw = localStorage.getItem(PIN_LAYOUT_STORE);
    return raw === "pins-first" ? "pins-first" : "board-first";
  } catch {
    return "board-first";
  }
}

function pinKey(p: Pin, i: number) {
  return `${p.category ?? ""}:${p.key}:${i}`;
}

function draftFromPin(p: Pin): Draft {
  return {
    category: p.category ?? "",
    field: p.key,
    op: ":",
    excluded: false,
    value: "",
  };
}
const COLORS = [
  { id: "w", sym: "{W}" },
  { id: "u", sym: "{U}" },
  { id: "b", sym: "{B}" },
  { id: "r", sym: "{R}" },
  { id: "g", sym: "{G}" },
  { id: "c", sym: "{C}" },
];

function opsFor(opt?: FieldOpt | null): CmpOp[] {
  if (!opt) return TEXT_OPS;
  if (opt.ops && opt.ops.length) return opt.ops.filter((o) => o !== "!=");
  if (
    opt.category === "stats" ||
    opt.category === "prices" ||
    opt.category === "dates" ||
    opt.category === "edhrec" ||
    opt.key === "mv"
  ) {
    return NUM_OPS;
  }
  if (opt.category === "colors" || opt.key === "produces") return NUM_OPS;
  return TEXT_OPS;
}

function isColorField(opt?: FieldOpt | null) {
  return Boolean(opt && (opt.category === "colors" || opt.key === "produces"));
}

type FieldOpt = { category: string; key: string; label: string; group: string; hint?: string; ops?: CmpOp[] };

const FIELD_OPTS: FieldOpt[] = CATEGORIES.filter((c) => c.id !== "custom").flatMap((c) =>
  c.fields.map((f) => ({
    category: c.id,
    key: f.key,
    label: f.key ? `${f.key} · ${f.label}` : f.label,
    group: c.label,
    hint: f.hint,
    ops: f.ops,
  }))
);

type Draft = {
  category: string;
  field: string;
  op: CmpOp;
  excluded: boolean;
  value: string;
  editId?: string;
};

const EMPTY: Draft = { category: "", field: "", op: ":", excluded: false, value: "" };

function findNode(root: Group, id: string): { parent: Group; index: number } | null {
  const i = root.items.findIndex((n) => n.id === id);
  if (i >= 0) return { parent: root, index: i };
  for (const n of root.items) {
    if (n.kind === "group") {
      const hit = findNode(n, id);
      if (hit) return hit;
    }
  }
  return null;
}

function removeNode(root: Group, id: string): Group {
  return {
    ...root,
    items: root.items
      .filter((n) => n.id !== id)
      .map((n) => (n.kind === "group" ? removeNode(n, id) : n)),
  };
}

function containsId(node: Node, id: string): boolean {
  if (node.id === id) return true;
  return node.kind === "group" && node.items.some((n) => containsId(n, id));
}

function cloneClause(c: Clause): Clause {
  return { ...c, id: uid() };
}

function parseDragClause(dt: DataTransfer): Clause | null {
  const raw = dt.getData("application/x-deckapp-clause");
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Clause;
    if (!parsed || parsed.kind !== "clause") return null;
    return parsed;
  } catch {
    return null;
  }
}

function insertInto(root: Group, groupId: string, node: Node): Group {
  if (node.id === groupId) return root;
  if (node.kind === "group" && containsId(node, groupId)) return root;
  if (root.id === groupId) {
    if (root.items.some((n) => n.id === node.id)) return root;
    return { ...root, items: [...root.items, node] };
  }
  return {
    ...root,
    items: root.items.map((n) => (n.kind === "group" ? insertInto(n, groupId, node) : n)),
  };
}

function replaceNode(root: Group, id: string, next: Node): Group {
  return {
    ...root,
    items: root.items.map((n) => {
      if (n.id === id) return next;
      if (n.kind === "group") return replaceNode(n, id, next);
      return n;
    }),
  };
}

const STARTER_TOKENS: { field: string; category: string; op: CmpOp; value: string }[] = [
  { field: "t", category: "type", op: ":", value: "creature" },
  { field: "t", category: "type", op: ":", value: "instant" },
  { field: "t", category: "type", op: ":", value: "sorcery" },
  { field: "t", category: "type", op: ":", value: "artifact" },
  { field: "t", category: "type", op: ":", value: "enchantment" },
  { field: "t", category: "type", op: ":", value: "land" },
  { field: "t", category: "type", op: ":", value: "planeswalker" },
  { field: "is", category: "flags", op: ":", value: "commander" },
  { field: "f", category: "format", op: ":", value: "commander" },
  { field: "o", category: "text", op: ":", value: "draw" },
  { field: "o", category: "text", op: ":", value: "destroy" },
  { field: "o", category: "text", op: ":", value: "counter" },
  { field: "mv", category: "stats", op: "<=", value: "3" },
];

function makeSaved(clause: Clause, label?: string): SavedToken {
  const c = cloneClause(clause);
  return {
    id: uid(),
    label: label || serializeClause(c),
    clause: c,
    savedAt: Date.now(),
  };
}

function withoutClauses(root: Group, pred: (c: Clause) => boolean): Group {
  const items: Node[] = [];
  for (const n of root.items) {
    if (n.kind === "clause") {
      if (!pred(n)) items.push(n);
    } else {
      items.push({ ...n, items: withoutClauses(n, pred).items });
    }
  }
  return { ...root, items };
}

function hasClause(root: Group, pred: (c: Clause) => boolean): boolean {
  for (const n of root.items) {
    if (n.kind === "clause" && pred(n)) return true;
    if (n.kind === "group" && hasClause(n, pred)) return true;
  }
  return false;
}

function ensureClause(root: Group, clause: Clause, pred: (c: Clause) => boolean): Group {
  if (hasClause(root, pred)) return root;
  return { ...root, items: [...root.items, clause] };
}

function stripToken(q: string, token: string): string {
  const esc = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return q.replace(new RegExp(`(^|\\s)${esc}(?=\\s|$)`, "ig"), " ").replace(/\s+/g, " ").trim();
}

function identityClause(token: string): Clause | null {
  const match = token.match(/^id(:|<=)(.+)$/i);
  if (!match) return null;
  return {
    kind: "clause",
    id: uid(),
    category: "colors",
    field: "id",
    op: match[1] as CmpOp,
    value: match[2],
    excluded: false,
    joinAfter: "and",
  };
}

function commanderClause(): Clause {
  return {
    kind: "clause",
    id: uid(),
    category: "flags",
    field: "is",
    op: ":",
    value: "commander",
    excluded: false,
    joinAfter: "and",
  };
}

export function AdvancedSearch({
  initialQuery = "",
  onSearch,
  compact = false,
  pinHost = null,
  inDeck = false,
  commanderIdentity,
}: {
  initialQuery?: string;
  onSearch?: (query: string) => void;
  compact?: boolean;
  pinHost?: HTMLElement | null;
  inDeck?: boolean;
  commanderIdentity?: string;
}) {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { user } = useAuth();
  const mobilePanel: CSSProperties = {
    position: "fixed",
    left: 0,
    right: 0,
    bottom: 0,
    top: "auto",
    width: "100%",
    height: "72vh",
    zIndex: 2200,
    borderRadius: "16px 16px 0 0",
    maxWidth: "100%",
  };

  const [root, setRoot] = useState<Group>(() => parseQuery(initialQuery, FIELD_TO_CATEGORY));
  const [bar, setBar] = useState(initialQuery);
  const [barDirty, setBarDirty] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const fieldBox = useRef<HTMLInputElement>(null);
  const valueBox = useRef<HTMLInputElement>(null);
  const [bench, setBench] = useState<Clause[]>([]);
  const [drawer, setDrawer] = useState<SavedToken[]>(loadLocalDrawer);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerQ, setDrawerQ] = useState("");
  const [drawerSort, setDrawerSort] = useState<"new" | "name">("new");
  const [catalog, setCatalog] = useState<SavedSearch[]>(loadLocalCatalog);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [searchName, setSearchName] = useState("");
  const [nameOpen, setNameOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [catalogEdit, setCatalogEdit] = useState(false);
  const catalogPanel = useDraggablePanel(catalogOpen, { w: 360, h: 380 });
  const drawerPanel = useDraggablePanel(drawerOpen, { w: 380, h: 420 });
  const [drawerEdit, setDrawerEdit] = useState(false);
  const [pins, setPins] = useState<Pin[]>(loadPins);
  const [pinLayout, setPinLayout] = useState<PinLayout>(loadPinLayout);
  const [pinDrafts, setPinDrafts] = useState<Record<string, Draft>>({});
  const [editPins, setEditPins] = useState(false);
  const [applyId, setApplyId] = useState(false);
  const [isCommander, setIsCommander] = useState(false);

  function syncFlag(on: boolean, token: string, make: () => Clause | null, pred: (c: Clause) => boolean) {
    if (barDirty) {
      setBar((q) => (on ? (q.toLowerCase().includes(token.toLowerCase()) ? q : `${q} ${token}`.trim()) : stripToken(q, token)));
      return;
    }
    setRoot((r) => {
      if (!on) return withoutClauses(r, pred);
      const clause = make();
      return clause ? ensureClause(r, clause, pred) : r;
    });
  }

  useEffect(() => {
    if (!user) return;
    void loadRemotePins(user.id).then((remote) => {
      if (remote && remote.length) {
        setPins(remote);
        localStorage.setItem(PIN_STORE, JSON.stringify(remote));
      } else {
        void saveRemotePins(user.id, loadPins());
      }
    });
  }, [user]);

  function savePins(next: Pin[]) {
    setPins(next);
    localStorage.setItem(PIN_STORE, JSON.stringify(next));
    void saveRemotePins(user?.id ?? null, next);
  }

  function savePinLayout(next: PinLayout) {
    setPinLayout(next);
    localStorage.setItem(PIN_LAYOUT_STORE, next);
  }

  function persistDrawer(next: SavedToken[]) {
    setDrawer(next);
    try {
      localStorage.setItem(DRAWER_STORE, JSON.stringify(next));
    } catch {
      /* ignore */
    }
    void saveSearchTokens(user?.id ?? null, next);
  }

  function addTokenToDrawer(clause: Clause) {
    const key = tokenKey(clause);
    if (!key) return;
    if (drawer.some((t) => tokenKey(t.clause) === key)) return;
    persistDrawer([makeSaved(clause), ...drawer]);
    setDrawerOpen(true);
  }

  function persistCatalog(next: SavedSearch[]) {
    setCatalog(next);
    try {
      localStorage.setItem(CATALOG_STORE, JSON.stringify(next));
    } catch {
      /* ignore */
    }
    void saveSearchCatalog(user?.id ?? null, next);
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const remote = await loadSearchTokens(user?.id ?? null);
      if (cancelled || remote.length === 0) return;
      setDrawer((local) => {
        if (local.length === 0) {
          try {
            localStorage.setItem(DRAWER_STORE, JSON.stringify(remote));
          } catch {
            /* ignore */
          }
          return remote;
        }
        const seen = new Set(local.map((t) => tokenKey(t.clause)));
        const merged = [...local];
        for (const t of remote) {
          const k = tokenKey(t.clause);
          if (!k || seen.has(k)) continue;
          seen.add(k);
          merged.push(t);
        }
        try {
          localStorage.setItem(DRAWER_STORE, JSON.stringify(merged));
        } catch {
          /* ignore */
        }
        return merged;
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const remote = await loadSearchCatalog(user?.id ?? null);
      if (cancelled || remote.length === 0) return;
      setCatalog((local) => {
        const seen = new Set(local.map((s) => s.query));
        const merged = [...local];
        for (const s of remote) {
          if (!seen.has(s.query)) merged.push(s);
        }
        try {
          localStorage.setItem(CATALOG_STORE, JSON.stringify(merged));
        } catch {
          /* ignore */
        }
        return merged;
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const serialized = useMemo(() => serializeQuery(root), [root]);

  useEffect(() => {
    if (barDirty) return;
    setBar((prev) => (prev === serialized ? prev : serialized));
  }, [serialized, barDirty]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (e.key === "/" && !typing) {
        e.preventDefault();
        fieldBox.current?.focus();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        submit(barDirty ? validateBar() : bar);
      }
      if (e.key === "Escape") {
        setDraft(EMPTY);
        (document.activeElement as HTMLElement | null)?.blur();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bar, barDirty]);

  function pickField(opt: FieldOpt) {
    setDraft((d) => ({
      ...d,
      category: opt.category,
      field: opt.key,
      op: (opt.ops?.[0] ?? ":") as CmpOp,
    }));
    requestAnimationFrame(() => valueBox.current?.focus());
  }

  function commitDraft() {
    if (!draft.category || !draft.value.trim()) return;
    const clause: Clause = {
      kind: "clause",
      id: draft.editId ?? uid(),
      category: draft.category,
      field: draft.field,
      op: draft.op,
      value: draft.value.trim(),
      excluded: draft.excluded,
      joinAfter: "and",
    };
    setBarDirty(false);
    if (draft.editId) setRoot((r) => replaceNode(r, draft.editId!, clause));
    else setRoot((r) => ({ ...r, join: "and", items: [...r.items, clause] }));
    setDraft(EMPTY);
  }

  function validateBar() {
    const next = parseQuery(bar, FIELD_TO_CATEGORY);
    const locked = { ...next, join: "and" as const };
    setRoot(locked);
    const out = serializeQuery(locked);
    setBar(out);
    setBarDirty(false);
    return out;
  }

  function submit(q: string) {
    const trimmed = q.trim();
    if (!trimmed) return;
    if (onSearch) {
      onSearch(trimmed);
      return;
    }
    navigate(`/search/results?mode=advanced&q=${encodeURIComponent(trimmed)}&n=30`);
  }

  return (
    <div className={`${styles.wrap}${compact ? ` ${styles.wrapCompact}` : ""}`}>
      {inDeck ? (
        <CommanderQueryFlags
          identity={commanderIdentity}
          applyId={applyId}
          isCommander={isCommander}
          onApplyId={(on) => {
            setApplyId(on);
            if (!commanderIdentity) return;
            syncFlag(
              on,
              commanderIdentity,
              () => identityClause(commanderIdentity),
              (c) => c.field === "id" && `${c.field}${c.op}${c.value}`.toLowerCase() === commanderIdentity.toLowerCase()
            );
          }}
          onIsCommander={(on) => {
            setIsCommander(on);
            syncFlag(
              on,
              "is:commander",
              commanderClause,
              (c) => c.field === "is" && c.value.toLowerCase() === "commander"
            );
          }}
        />
      ) : null}
      <div className={styles.liveBar}>
        <label className={styles.liveLabel} htmlFor="adv-live">
          Syntax
        </label>
        <input
          id="adv-live"
          className={styles.liveInput}
          value={bar}
          onChange={(e) => {
            setBarDirty(true);
            setBar(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            submit(barDirty ? validateBar() : bar);
          }}
          placeholder="t:creature (c:r or c:u)"
          spellCheck={false}
        />
        <button
          type="button"
          className={`${styles.iconBtn}${barDirty ? ` ${styles.iconHot}` : ""}`}
          disabled={!barDirty}
          onClick={() => validateBar()}
          title="Apply bar to board"
        >
          ✓
        </button>
        <Button type="button" level="primary" className={`${styles.primary} ${styles.submit}`} onClick={() => submit(barDirty ? validateBar() : bar)}>
          Search
        </Button>
        <Button
          type="button"
          level="quiet"
          className={styles.ghost}
          onClick={() => {
            setRoot(emptyGroup());
            setBar("");
            setBarDirty(false);
            setDraft(EMPTY);
            setApplyId(false);
            setIsCommander(false);
          }}
        >
          Clear
        </Button>
      </div>

      <div className={styles.saveRow}>
        <span ref={drawerPanel.anchorRef}>
          <button
            type="button"
            className={styles.ghost}
            onClick={() => setDrawerOpen((v) => !v)}
          >
            {drawerOpen ? "Close tokens" : `Tokens${drawer.length ? ` (${drawer.length})` : ""}`}
          </button>
        </span>
        <button
          type="button"
          className={styles.ghost}
          onClick={() => setNameOpen((v) => !v)}
          title="Search name"
        >
          {nameOpen ? "« Name" : "Name »"}
        </button>
        {nameOpen && (
          <input
            className={`${styles.value} ${styles.nameField}`}
            value={searchName}
            placeholder={editingId ? "Name (overwrite or save as new)" : "Name this search (optional)"}
            onChange={(e) => setSearchName(e.target.value)}
          />
        )}
        {editingId ? (
          <>
            <button
              type="button"
              className={styles.primary}
              disabled={!serialized.trim()}
              onClick={() => {
                const query = (barDirty ? validateBar() : serialized).trim();
                if (!query) return;
                persistCatalog(
                  catalog.map((x) =>
                    x.id === editingId
                      ? {
                          ...x,
                          name: searchName.trim() || x.name,
                          query,
                          savedAt: Date.now(),
                        }
                      : x
                  )
                );
                setEditingId(null);
              }}
            >
              Overwrite
            </button>
            <button
              type="button"
              className={styles.ghost}
              disabled={!serialized.trim()}
              onClick={() => {
                const query = (barDirty ? validateBar() : serialized).trim();
                if (!query) return;
                persistCatalog([
                  {
                    id: uid(),
                    name: searchName.trim() || query,
                    query,
                    savedAt: Date.now(),
                  },
                  ...catalog,
                ]);
                setEditingId(null);
                setSearchName("");
              }}
            >
              Save as new
            </button>
          </>
        ) : (
          <button
            type="button"
            className={styles.primary}
            disabled={!serialized.trim()}
            onClick={() => {
              const query = (barDirty ? validateBar() : serialized).trim();
              if (!query) return;
              if (catalog.some((s) => s.query === query)) return;
              persistCatalog([
                {
                  id: uid(),
                  name: searchName.trim() || query,
                  query,
                  savedAt: Date.now(),
                },
                ...catalog,
              ]);
              setSearchName("");
            }}
          >
            Save search
          </button>
        )}
        <span ref={catalogPanel.anchorRef}>
          <button
            type="button"
            className={styles.ghost}
            onClick={() => setCatalogOpen((v) => !v)}
          >
            {catalogOpen ? "Close catalog" : `Catalog${catalog.length ? ` (${catalog.length})` : ""}`}
          </button>
        </span>
      </div>

      {catalogOpen &&
        createPortal(
          <div
            className={styles.catalogPanel}
            ref={catalogPanel.panelRef}
            style={isMobile ? mobilePanel : catalogPanel.panelStyle}
          >
            <div className={styles.catalogTop}>
              <div
                className={styles.catalogHandle}
                onPointerDown={catalogPanel.onHandlePointerDown}
              >
                Search catalog
              </div>
              <button
                type="button"
                className={styles.ghost}
                data-no-drag
                onClick={() => setCatalogOpen(false)}
              >
                ×
              </button>
            </div>
            <div className={styles.drawerBar}>
              <button
                type="button"
                className={catalogEdit ? styles.primary : styles.ghost}
                onClick={() => setCatalogEdit((v) => !v)}
              >
                {catalogEdit ? "Done" : "Edit"}
              </button>
            </div>
            <p className={styles.hint}>
              {catalogEdit
                ? "Click a search to load it for overwrite. Use × to delete."
                : "Click a search to load it."}
            </p>
            <div className={styles.catalogList}>
              {catalog.length === 0 && <p className={styles.hint}>No saved searches yet.</p>}
              {catalog.map((s) => (
                <div key={s.id} className={styles.savedRow}>
                  <button
                    type="button"
                    className={`${styles.catalogItem} ${editingId === s.id ? styles.catalogItemHot : ""}`}
                    title={s.query}
                    onClick={() => {
                      const next = parseQuery(s.query, FIELD_TO_CATEGORY);
                      setRoot({ ...next, join: "and" });
                      setBar(s.query);
                      setBarDirty(false);
                      setSearchName(s.name);
                      setNameOpen(true);
                      if (catalogEdit) setEditingId(s.id);
                    }}
                  >
                    <code>{s.name}</code>
                  </button>
                  {catalogEdit && (
                    <button
                      type="button"
                      className={styles.ghost}
                      title="Delete"
                      onClick={() => {
                        persistCatalog(catalog.filter((x) => x.id !== s.id));
                        if (editingId === s.id) setEditingId(null);
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div
              className={styles.catalogResize}
              onPointerDown={catalogPanel.onResizePointerDown("se")}
            />
          </div>,
          document.body
        )}

      {drawerOpen &&
        createPortal(
          <div
            className={styles.catalogPanel}
            ref={drawerPanel.panelRef}
            style={isMobile ? mobilePanel : drawerPanel.panelStyle}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const clause = parseDragClause(e.dataTransfer);
              if (clause) addTokenToDrawer(clause);
            }}
          >
            <div className={styles.catalogTop}>
              <div
                className={styles.catalogHandle}
                onPointerDown={drawerPanel.onHandlePointerDown}
              >
                Token drawer
              </div>
              <button
                type="button"
                className={styles.ghost}
                data-no-drag
                onClick={() => setDrawerOpen(false)}
              >
                ×
              </button>
            </div>
            <div className={styles.drawerBar}>
              <button
                type="button"
                className={drawerEdit ? styles.primary : styles.ghost}
                onClick={() => setDrawerEdit((v) => !v)}
              >
                {drawerEdit ? "Done" : "Edit"}
              </button>
              <button
                type="button"
                className={styles.ghost}
                onClick={() => {
                  const extras: SavedToken[] = [];
                  const have = new Set(drawer.map((t) => serializeClause(t.clause)));
                  for (const s of STARTER_TOKENS) {
                    const clause: Clause = {
                      kind: "clause",
                      id: uid(),
                      category: s.category,
                      field: s.field,
                      op: s.op,
                      value: s.value,
                      excluded: false,
                      joinAfter: "and",
                    };
                    const label = serializeClause(clause);
                    if (have.has(label)) continue;
                    extras.push(makeSaved(clause, label));
                  }
                  if (extras.length) persistDrawer([...extras, ...drawer]);
                }}
              >
                Starter tokens
              </button>
            </div>
            <div className={styles.drawerBar}>
              <input
                className={styles.value}
                value={drawerQ}
                placeholder="Filter saved tokens"
                onChange={(e) => setDrawerQ(e.target.value)}
              />
              <button
                type="button"
                className={styles.ghost}
                onClick={() => setDrawerSort((s) => (s === "new" ? "name" : "new"))}
              >
                {drawerSort === "new" ? "Newest" : "Name"}
              </button>
            </div>
            <div className={styles.catalogList}>
              {drawer
                .filter((s) => {
                  const q = drawerQ.toLowerCase();
                  if (!q) return true;
                  return (
                    s.label.toLowerCase().includes(q) ||
                    serializeClause(s.clause).toLowerCase().includes(q)
                  );
                })
                .sort((a, b) =>
                  drawerSort === "name"
                    ? a.label.localeCompare(b.label)
                    : b.savedAt - a.savedAt
                )
                .map((s) => (
                  <div key={s.id} className={styles.savedRow}>
                    <Token
                      clause={s.clause}
                      onEdit={() =>
                        setDraft({
                          category: s.clause.category,
                          field: s.clause.field,
                          op: s.clause.op,
                          excluded: s.clause.excluded,
                          value: s.clause.value,
                        })
                      }
                      onRemove={() => persistDrawer(drawer.filter((x) => x.id !== s.id))}
                      onApply={() =>
                        setRoot((r) => ({
                          ...r,
                          items: [...r.items, cloneClause(s.clause)],
                        }))
                      }
                      dragSrc="drawer"
                    />
                    {drawerEdit && (
                      <button
                        type="button"
                        className={styles.ghost}
                        title="Delete"
                        onClick={() => persistDrawer(drawer.filter((x) => x.id !== s.id))}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
            </div>
            <div
              className={styles.catalogResize}
              onPointerDown={drawerPanel.onResizePointerDown("se")}
            />
          </div>,
          document.body
        )}

      <ClauseRow
        draft={draft}
        setDraft={setDraft}
        fieldBox={fieldBox}
        valueBox={valueBox}
        onPick={pickField}
        onSubmit={commitDraft}
        pins={pins}
        savePins={savePins}
        editPins={editPins}
        setEditPins={setEditPins}
        pinLayout={pinLayout}
        onPinLayout={savePinLayout}
      />

      <p className={styles.hint}>
        <kbd>/</kbd> field · <kbd>Enter</kbd> add token · <kbd>Ctrl</kbd>+<kbd>Enter</kbd> search · drag tokens into groups
      </p>

      {(() => {
        const docked = pins.filter((p) => p.docked);
        const pinBlock = (
          <div className={styles.dockedPins}>
            {docked.map((pin, i) => {
              const id = pinKey(pin, i);
              const d = pinDrafts[id] ?? draftFromPin(pin);
              return (
                <ClauseRow
                  key={id}
                  draft={d}
                  setDraft={(next) =>
                    setPinDrafts((prev) => ({ ...prev, [id]: next }))
                  }
                  fieldBox={{ current: null }}
                  valueBox={{ current: null }}
                  onPick={() => undefined}
                  onSubmit={() => {
                    if (!d.category || !d.value.trim()) return;
                    const clause: Clause = {
                      kind: "clause",
                      id: uid(),
                      category: d.category,
                      field: d.field,
                      op: d.op,
                      value: d.value.trim(),
                      excluded: d.excluded,
                      joinAfter: "and",
                    };
                    setRoot((r) => ({
                      ...r,
                      join: "and",
                      items: [...r.items, clause],
                    }));
                    setPinDrafts((prev) => ({
                      ...prev,
                      [id]: { ...d, value: "", editId: undefined },
                    }));
                  }}
                  locked={pin}
                />
              );
            })}
          </div>
        );
        const boardBlock = (
      <>
          <LogicBoard
            root={root}
            onChange={setRoot}
            onEdit={(c) => {
              setDraft({
                category: c.category,
                field: c.field,
                op: c.op,
                excluded: c.excluded,
                value: c.value,
                editId: c.id,
              });
              valueBox.current?.focus();
            }}
            onExtract={(c) => {
              setRoot((r) => removeNode(r, c.id));
              setBench((list) => (list.some((x) => x.id === c.id) ? list : [...list, c]));
            }}
            onSave={(c) => {
              addTokenToDrawer(c);
            }}
            onAdopt={(id, groupId, incoming) => {
              const fromBench = bench.find((x) => x.id === id);
              const fromDrawer = drawer.find((x) => x.id === id)?.clause;
              const src = fromBench || fromDrawer || incoming;
              if (!src) return;
              setRoot((r) => ({ ...insertInto(r, groupId, cloneClause(src)), join: "and" }));
            }}
          />
          <section
            className={styles.logic}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const clause = parseDragClause(e.dataTransfer);
              if (!clause) return;
              setBench((list) => [...list, cloneClause(clause)]);
            }}
          >
            <div className={styles.logicHead}>
              <h2>Bench</h2>
              <span className={styles.hint}>Held out of the query</span>
            </div>
            <div className={`${styles.bubble} ${styles.bubbleAnd}`}>
              {bench.length === 0 ? (
                <p className={styles.emptyBoard}>Drop a token here to hold it.</p>
              ) : (
              <div className={styles.tokens}>
                {bench.map((c) => (
                  <Token
                    key={c.id}
                    clause={c}
                    onEdit={() => {
                      setDraft({
                        category: c.category,
                        field: c.field,
                        op: c.op,
                        excluded: c.excluded,
                        value: c.value,
                        editId: c.id,
                      });
                    }}
                    onRemove={() => setBench((list) => list.filter((x) => x.id !== c.id))}
                    onSave={() => {
                      persistDrawer([makeSaved(c), ...drawer]);
                      setDrawerOpen(true);
                    }}
                    onApply={() => {
                      setRoot((r) => ({ ...r, items: [...r.items, cloneClause(c)] }));
                    }}
                    dragSrc="bench"
                  />
                ))}
              </div>
              )}
            </div>
          </section>
      </>
        );
        return pinLayout === "board-first" ? (
          <>
            {boardBlock}
            {pinBlock}
          </>
        ) : (
          <>
            {pinBlock}
            {boardBlock}
          </>
        );
      })()}
    </div>
  );
}

function ClauseRow({
  draft,
  setDraft,
  fieldBox,
  valueBox,
  onPick,
  onSubmit,
  pins,
  savePins,
  editPins,
  setEditPins,
  pinLayout,
  onPinLayout,
  locked,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  fieldBox: RefObject<HTMLInputElement | null>;
  valueBox: RefObject<HTMLInputElement | null>;
  onPick: (opt: FieldOpt) => void;
  onSubmit: () => void;
  pins?: Pin[];
  savePins?: (next: Pin[]) => void;
  editPins?: boolean;
  setEditPins?: (v: boolean | ((p: boolean) => boolean)) => void;
  pinLayout?: PinLayout;
  onPinLayout?: (v: PinLayout) => void;
  locked?: Pin;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const [symOpen, setSymOpen] = useState(false);
  const [valueOpen, setValueOpen] = useState(false);
  const pinPanel = useDraggablePanel(Boolean(editPins), { w: 280, h: 440 });
  const pinList = pins ?? [];

  const selected =
    FIELD_OPTS.find((f) => f.category === draft.category && f.key === draft.field) ??
    (locked
      ? FIELD_OPTS.find(
          (f) =>
            f.key === locked.key &&
            (!locked.category || f.category === locked.category)
        )
      : undefined);
  const allowed = opsFor(selected);
  const q = query.toLowerCase();
  const filtered = FIELD_OPTS.filter(
    (f) => !q || f.label.toLowerCase().includes(q) || f.key.toLowerCase().includes(q) || f.group.toLowerCase().includes(q)
  );
  const groups = useMemo(() => {
    const map = new Map<string, FieldOpt[]>();
    for (const f of filtered) {
      const list = map.get(f.group) ?? [];
      list.push(f);
      map.set(f.group, list);
    }
    return [...map.entries()];
  }, [filtered]);

  const flat = filtered;
  const hints = suggestionsFor(draft.category, draft.field);
  const vq = draft.value.toLowerCase();
  const valueHints = hints.filter((h) => !vq || h.toLowerCase().includes(vq)).slice(0, 8);
  const symbols = fieldAllowsSymbols(draft.category, draft.field);
  const colorMode = isColorField(selected);

  function cycleOp(dir: 1 | -1) {
    const i = Math.max(0, allowed.indexOf(draft.op));
    const next = allowed[(i + dir + allowed.length) % allowed.length];
    setDraft({ ...draft, op: next });
  }

  function onComposerKey(e: ReactKeyboardEvent) {
    if (e.key === "ArrowLeft" && !e.altKey) {
      e.preventDefault();
      cycleOp(-1);
    } else if (e.key === "ArrowRight" && !e.altKey) {
      e.preventDefault();
      cycleOp(1);
    } else if (e.key === "-" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      setDraft({ ...draft, excluded: !draft.excluded });
    }
  }

  return (
    <section className={styles.composer}>
      {!locked && (
      <div className={styles.pins}>
        <span ref={pinPanel.anchorRef}>
          <button
            type="button"
            className={styles.pinEditBtn}
            onClick={() => setEditPins?.((v) => !v)}
            title="Edit quick fields"
          >
            ✎
          </button>
        </span>
        {pinList.map((pin, i) => {
          const opt = FIELD_OPTS.find(
            (f) => f.key === pin.key && (!pin.category || f.category === pin.category)
          );
          if (!opt) return null;
          const on = draft.field === opt.key && draft.category === opt.category;
          return (
            <button
              key={`${pin.key}-${i}`}
              type="button"
              className={`${styles.pin}${on ? ` ${styles.opOn}` : ""}${pin.docked ? ` ${styles.opOn}` : ""}`}
              onClick={() => onPick(opt)}
            >
              {pin.name || opt.key || "n"}
            </button>
          );
        })}
      </div>
      )}
      {!locked && editPins && savePins &&
        createPortal(
          <div
            className={styles.catalogPanel}
            ref={pinPanel.panelRef}
            style={pinPanel.panelStyle}
          >
            <div className={styles.catalogTop}>
              <div className={styles.catalogHandle} onPointerDown={pinPanel.onHandlePointerDown}>
                Quick fields
              </div>
              <button type="button" className={styles.ghost} data-no-drag onClick={() => setEditPins?.(false)}>
                ×
              </button>
            </div>
            <div className={styles.layoutPick}>
              <span>Board position</span>
              <button
                type="button"
                data-on={pinLayout === "board-first"}
                onClick={() => onPinLayout?.("board-first")}
              >
                Board above pin rows
              </button>
              <button
                type="button"
                data-on={pinLayout !== "board-first"}
                onClick={() => onPinLayout?.("pins-first")}
              >
                Board below pin rows
              </button>
            </div>
            <div className={styles.catalogList}>
              {pinList.map((pin, i) => (
                <div key={`${pin.key}-${i}`} className={styles.pinEdit}>
                  <select
                    value={`${pin.category ?? ""}:${pin.key}`}
                    onChange={(e) => {
                      const [category, key] = e.target.value.split(":");
                      const found = FIELD_OPTS.find(
                        (f) => f.key === key && f.category === category
                      );
                      savePins(
                        pinList.map((p, j) =>
                          j === i
                            ? {
                                ...p,
                                key,
                                category,
                                name: found?.key || found?.label || key,
                              }
                            : p
                        )
                      );
                    }}
                  >
                    {FIELD_OPTS.map((f) => (
                      <option
                        key={`${f.category}:${f.key}`}
                        value={`${f.category}:${f.key}`}
                      >
                        {f.group} — {f.label}
                      </option>
                    ))}
                  </select>
                  <div className={styles.pinEditRow}>
                    <input
                      value={pin.name}
                      onChange={(e) =>
                        savePins(pinList.map((p, j) => (j === i ? { ...p, name: e.target.value } : p)))
                      }
                    />
                    <button
                      type="button"
                      disabled={i === 0}
                      onClick={() => {
                        const next = [...pinList];
                        [next[i - 1], next[i]] = [next[i], next[i - 1]];
                        savePins(next);
                      }}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={i === pinList.length - 1}
                      onClick={() => {
                        const next = [...pinList];
                        [next[i + 1], next[i]] = [next[i], next[i + 1]];
                        savePins(next);
                      }}
                    >
                      ↓
                    </button>
                    <button type="button" onClick={() => savePins(pinList.filter((_, j) => j !== i))}>
                      ×
                    </button>
                  </div>
                  <PillSwitch
                    checked={Boolean(pin.docked)}
                    onChange={() =>
                      savePins(
                        pinList.map((p, j) =>
                          j === i ? { ...p, docked: !p.docked } : p
                        )
                      )
                    }
                    label="Dedicated row"
                  />
                </div>
              ))}
              <button
                type="button"
                className={styles.pin}
                onClick={() => savePins([...pinList, { key: "t", name: "t", category: "type" }])}
              >
                +
              </button>
            </div>
            <div className={styles.catalogResize} onPointerDown={pinPanel.onResizePointerDown("se")} />
          </div>,
          document.body
        )}
      <div className={styles.row}>
        {locked ? (
          <span className={styles.pin}>{selected?.label || locked.name}</span>
        ) : (
        <div className={styles.fieldPick}>
          <input
            ref={fieldBox}
            className={styles.fieldInput}
            value={open ? query : selected?.label ?? query}
            placeholder="Field…  (type to filter)"
            onFocus={() => {
              setOpen(true);
              setQuery("");
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
              setHi(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Tab") {
                if (flat.length === 1) {
                  e.preventDefault();
                  onPick(flat[0]);
                  setOpen(false);
                  setQuery("");
                  requestAnimationFrame(() => valueBox.current?.focus());
                  return;
                }
                const code = (query || "").trim().toLowerCase();
                const mapped = SHORTCUTS[code];
                const hit =
                  (mapped && FIELD_OPTS.find((f) => f.key === mapped)) ||
                  FIELD_OPTS.find((f) => f.key === code);
                if (hit) {
                  e.preventDefault();
                  onPick(hit);
                  setOpen(false);
                  setQuery("");
                  requestAnimationFrame(() => valueBox.current?.focus());
                  return;
                }
                setOpen(false);
                return;
              }
              onComposerKey(e);
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setHi((i) => Math.min(i + 1, Math.max(flat.length - 1, 0)));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setHi((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter" && open && flat[hi]) {
                e.preventDefault();
                onPick(flat[hi]);
                setOpen(false);
                setQuery("");
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
            onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          />
          {open && (
            <div className={styles.menu} role="listbox">
              {groups.map(([group, items]) => (
                <div key={group}>
                  <div className={styles.menuGroup}>{group}</div>
                  {items.map((item) => {
                    const idx = flat.indexOf(item);
                    return (
                      <button
                        key={`${item.category}:${item.key}`}
                        type="button"
                        className={`${styles.menuItem}${idx === hi ? ` ${styles.menuOn}` : ""}`}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          onPick(item);
                          setOpen(false);
                          setQuery("");
                        }}
                      >
                        <code>{item.key || "name"}</code>
                        <span>{item.label.split(" · ").slice(-1)[0]}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
        )}

        <button
          type="button"
          tabIndex={-1}
          className={`${styles.op}${draft.excluded ? ` ${styles.opOn}` : ""}`}
          onClick={() => setDraft({ ...draft, excluded: !draft.excluded })}
          title="Negate (Ctrl+-)"
        >
          −
        </button>

        <div className={styles.ops}>
          {ALL_OPS.map((o) => {
            const ok = allowed.includes(o);
            return (
              <button
                key={o}
                type="button"
                tabIndex={-1}
                disabled={!ok}
                className={`${styles.op}${draft.op === o ? ` ${styles.opOn}` : ""}${!ok ? ` ${styles.opOff}` : ""}`}
                onClick={() => ok && setDraft({ ...draft, op: o })}
              >
                {o}
              </button>
            );
          })}
        </div>

        <div className={styles.valueWrap}>
          {colorMode ? (
            <div className={styles.colorPick}>
              {COLORS.map((c) => {
                const on = draft.value.toLowerCase().includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`${styles.colorBtn}${on ? ` ${styles.opOn}` : ""}`}
                    onClick={() => {
                      const letters = COLORS.map((x) => x.id).filter((id) =>
                        id === c.id ? !on : draft.value.toLowerCase().includes(id)
                      );
                      setDraft({ ...draft, value: letters.join("") });
                    }}
                  >
                    {renderManaSymbol(c.sym, 18)}
                  </button>
                );
              })}
            </div>
          ) : (
            <input
              ref={valueBox}
              className={styles.value}
              value={draft.value}
              placeholder={selected?.hint ?? "value"}
              onFocus={() => setValueOpen(true)}
              onChange={(e) => {
                setDraft({ ...draft, value: e.target.value });
                setValueOpen(true);
              }}
              onKeyDown={(e) => {
                onComposerKey(e);
                if (e.key === "Tab" && valueHints.length === 1) {
                  e.preventDefault();
                  setDraft({ ...draft, value: valueHints[0] });
                  setValueOpen(false);
                  return;
                }
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (valueHints.length === 1) {
                    setDraft({ ...draft, value: valueHints[0] });
                    setValueOpen(false);
                    return;
                  }
                  onSubmit();
                }
              }}
              onBlur={() => window.setTimeout(() => setValueOpen(false), 120)}
            />
          )}
          {symbols && !colorMode && (
            <button type="button" tabIndex={-1} className={styles.symBtn} onClick={() => setSymOpen((v) => !v)}>
              {"{ }"}
            </button>
          )}
          {symOpen && (
            <div className={styles.menu}>
              <button
                type="button"
                className={styles.menuItem}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setDraft({ ...draft, value: `${draft.value}~` });
                  setSymOpen(false);
                }}
              >
                ~ this name
              </button>
              {SYMBOLS.filter((s) => s.insert !== "~").map((s) => (
                <button
                  key={s.insert}
                  type="button"
                  className={styles.menuItem}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setDraft({ ...draft, value: `${draft.value}${s.insert}` });
                    setSymOpen(false);
                    valueBox.current?.focus();
                  }}
                >
                  {renderManaSymbol(s.insert, 18)}
                  <span>{s.insert}</span>
                </button>
              ))}
            </div>
          )}
          {valueOpen && valueHints.length > 0 && (
            <div className={styles.menu}>
              {valueHints.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={styles.menuItem}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setDraft({ ...draft, value: s });
                    setValueOpen(false);
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>

        <button type="button" className={styles.primary} disabled={!draft.value.trim()} onClick={onSubmit}>
          {draft.editId ? "Update" : "Add"}
        </button>
      </div>
    </section>
  );
}

function LogicBoard({
  root,
  onChange,
  onEdit,
  onExtract,
  onSave,
  onAdopt,
}: {
  root: Group;
  onChange: (g: Group | ((prev: Group) => Group)) => void;
  onEdit: (c: Clause) => void;
  onExtract: (c: Clause) => void;
  onSave: (c: Clause) => void;
  onAdopt?: (id: string, groupId: string, incoming?: Clause | null) => void;
}) {
  function patch(mut: (g: Group) => Group) {
    onChange((prev) => ({ ...mut(prev), join: "and" }));
  }
  function move(id: string, target: string, incoming?: Clause | null, src?: string) {
    if (id === target) return;
    onChange((prev) => {
      const loc = findNode(prev, id);
      if (!loc || src === "bench" || src === "drawer") {
        if (incoming) {
          return { ...insertInto(prev, target, cloneClause(incoming)), join: "and" };
        }
        onAdopt?.(id, target, incoming);
        return prev;
      }
      const node = loc.parent.items[loc.index];
      if (node.kind === "group" && containsId(node, target)) return prev;
      if (src === "board") {
        return { ...insertInto(removeNode(prev, id), target, node), join: "and" };
      }
      return { ...insertInto(prev, target, node.kind === "clause" ? cloneClause(node) : node), join: "and" };
    });
  }

  return (
    <section className={styles.logic}>
      <div className={styles.logicHead}>
        <h2>Board</h2>
      </div>
      <Bubble
        group={root}
        onEdit={onEdit}
        onMove={move}
        onPatch={patch}
        onExtract={onExtract}
        onSave={onSave}
        isRoot
      />
    </section>
  );
}

function Bubble({
  group,
  onEdit,
  onMove,
  onPatch,
  onExtract,
  onSave,
  isRoot,
}: {
  group: Group;
  onEdit: (c: Clause) => void;
  onMove: (id: string, groupId: string, incoming?: Clause | null, src?: string) => void;
  onPatch: (mut: (g: Group) => Group) => void;
  onExtract: (c: Clause) => void;
  onSave: (c: Clause) => void;
  isRoot?: boolean;
}) {
  return (
    <div
      className={`${styles.bubble} ${group.join === "or" ? styles.bubbleOr : styles.bubbleAnd}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = e.dataTransfer.getData("text/token");
        const src = e.dataTransfer.getData("text/token-src");
        const incoming = parseDragClause(e.dataTransfer);
        if (id) onMove(id, group.id, incoming, src);
      }}
    >
      <div className={styles.bubbleBar}>
        {isRoot ? (
          <span className={styles.joinLabel}>Match all</span>
        ) : (
          <span className={styles.joinSwitch} role="group" aria-label="Group match">
            <button
              type="button"
              data-on={group.join === "and"}
              onClick={() => {
                if (group.join === "and") return;
                onPatch((tree) => replaceNode(tree, group.id, { ...group, join: "and" }));
              }}
            >
              AND
            </button>
            <button
              type="button"
              data-on={group.join === "or"}
              onClick={() => {
                if (group.join === "or") return;
                onPatch((tree) => replaceNode(tree, group.id, { ...group, join: "or" }));
              }}
            >
              OR
            </button>
          </span>
        )}
        <button
          type="button"
          className={styles.ghost}
          onClick={() =>
            onPatch((tree) => {
              if (isRoot || tree.id === group.id) {
                return { ...tree, items: [...tree.items, emptyGroup("or")] };
              }
              const loc = findNode(tree, group.id);
              const cur =
                loc && loc.parent.items[loc.index].kind === "group"
                  ? (loc.parent.items[loc.index] as Group)
                  : group;
              return replaceNode(tree, group.id, {
                ...cur,
                items: [...cur.items, emptyGroup("or")],
              });
            })
          }
        >
          Add group
        </button>
        {!isRoot && (
          <button type="button" className={styles.ghost} onClick={() => onPatch((tree) => removeNode(tree, group.id))}>
            Remove
          </button>
        )}
      </div>
      {group.items.length === 0 ? (
        <p className={styles.emptyBoard}>Drop a token here, or add one from the field above.</p>
      ) : (
      <div className={styles.tokens}>
        {group.items.map((n) =>
          n.kind === "clause" ? (
            <Token
              key={n.id}
              clause={n}
              onEdit={() => onEdit(n)}
              onRemove={() => onPatch((tree) => removeNode(tree, n.id))}
              onExtract={() => onExtract(n)}
              onSave={() => onSave(n)}
              dragSrc="board"
            />
          ) : (
            <div
              key={n.id}
              className={styles.groupDrag}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/token", n.id);
                e.stopPropagation();
              }}
            >
              <Bubble
                group={n}
                onEdit={onEdit}
                onMove={onMove}
                onPatch={onPatch}
                onExtract={onExtract}
                onSave={onSave}
              />
            </div>
          )
        )}
      </div>
      )}
    </div>
  );
}

function Token({
  clause,
  onEdit,
  onRemove,
  onExtract,
  onSave,
  onApply,
  dragSrc = "board",
}: {
  clause: Clause;
  onEdit: () => void;
  onRemove: () => void;
  onExtract?: () => void;
  onSave?: () => void;
  onApply?: () => void;
  dragSrc?: "board" | "bench" | "drawer";
}) {
  const syntax = serializeClause(clause);
  const opt = FIELD_OPTS.find(
    (f) => f.category === clause.category && f.key === clause.field
  );
  const raw = opt?.label || clause.field || "Text";
  const label = raw.includes(" · ") ? raw.split(" · ").slice(1).join(" · ") : raw;
  return (
    <div className={styles.tokenWrap}>
      <div
        className={`${styles.token}${clause.excluded ? ` ${styles.tokenNot}` : ""}`}
        draggable
        title={syntax || label}
        onDragStart={(e) => {
          e.dataTransfer.setData("text/token", clause.id);
          e.dataTransfer.setData("text/token-src", dragSrc);
          e.dataTransfer.setData("application/x-deckapp-clause", JSON.stringify(clause));
          e.dataTransfer.effectAllowed = "copy";
        }}
      >
        {clause.excluded ? <span className={styles.tokenNotFlag}>Not</span> : null}
        <span className={styles.tokenMain}>
          {clause.field ? <span className={styles.tokenField}>{label}</span> : null}
          {clause.field && clause.op !== ":" ? <span className={styles.tokenOp}>{clause.op}</span> : null}
          <span className={styles.tokenValue}>{clause.value || syntax || "—"}</span>
        </span>
        <span className={styles.tokenActs}>
          {onApply && (
            <button type="button" onClick={onApply} aria-label="Add to query" title="Add to query">
              +
            </button>
          )}
          {onExtract && (
            <button type="button" onClick={onExtract} aria-label="Move to bench" title="Move to bench">
              ▴
            </button>
          )}
          {onSave && (
            <button type="button" onClick={onSave} aria-label="Save token" title="Save token">
              ☆
            </button>
          )}
          <button type="button" onClick={onEdit} aria-label="Edit token" title="Edit">
            ✎
          </button>
          <button type="button" onClick={onRemove} aria-label="Remove token" title="Remove">
            ×
          </button>
        </span>
      </div>
    </div>
  );
}
