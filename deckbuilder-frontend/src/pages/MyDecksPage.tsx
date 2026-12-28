import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { ColorPips } from "../components/ColorPips";
import { Button } from "../components/Button";
import { useThemeUnlocks } from "../components/ThemeUnlockNotice";
import { colorIdentitySortKey } from "../lib/cards/cardSort";
import { scryfallCdnImage } from "../utils/scryfall";
import {
  createDeck,
  deleteDeck,
  listCommandersForDecks,
  listMyDecks,
  setDeckComplete,
  syncDeckColor,
  updateDeck,
  type DeckCover,
} from "../services/deckService";
import { setTargetable } from "../services/searchTargetService";
import { hasBranches, pruneBranches } from "../services/deckHistory";
import {
  deleteFolder,
  loadFolderAssignments,
  loadFolders,
  renameFolder,
  saveFolders,
  setDeckFolder,
  type DeckFolder,
} from "../services/deckFolders";
import { hydrateProfileLibrary } from "../services/profileLibrary";
import { BUILTIN_FORMATS, type HouseFormat } from "../lib/formats/rules";
import { loadHouseFormats } from "../services/houseFormatService";
import type { Deck } from "../types/deck";
import transitions from "../styles/pageTransitions.module.css";
import styles from "./MyDecksPage.module.css";

const VIEW_KEY = "deckapp.deckLibrary.view";
const SORT_KEY = "deckapp.deckLibrary.sort";

type View = "covers" | "rows";
type Sort = "updated" | "name" | "color";

type LibrarySnap = {
  userId: string;
  decks: Deck[];
  covers: Record<string, DeckCover[]>;
  folders: DeckFolder[];
  assignments: Record<string, string>;
};

let librarySnap: LibrarySnap | null = null;

function stored(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function artCrop(scryfallId: string) {
  return scryfallCdnImage(scryfallId, "art_crop");
}

function formatLabel(format: string, houses: HouseFormat[]) {
  if (format.startsWith("house:")) {
    return houses.find((h) => h.id === format.slice(6))?.name ?? "House";
  }
  return BUILTIN_FORMATS.find((f) => f.id === format)?.name ?? format;
}

function when(iso?: string) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function folderIdsAt(folders: DeckFolder[], folderId: string) {
  const ids = new Set<string>([folderId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const folder of folders) {
      if (folder.parentId && ids.has(folder.parentId) && !ids.has(folder.id)) {
        ids.add(folder.id);
        grew = true;
      }
    }
  }
  return ids;
}

function ancestorsOf(folders: DeckFolder[], folderId: string) {
  const path: DeckFolder[] = [];
  let current = folders.find((f) => f.id === folderId);
  const guard = new Set<string>();
  while (current && !guard.has(current.id)) {
    guard.add(current.id);
    path.unshift(current);
    current = current.parentId ? folders.find((f) => f.id === current!.parentId) : undefined;
  }
  return path;
}

async function fillColors(
  ids: string[],
  apply: (id: string, next: { color_identity: string[]; colors_known: boolean }) => void
) {
  let cursor = 0;
  async function worker() {
    while (cursor < ids.length) {
      const deckId = ids[cursor++];
      const next = await syncDeckColor(deckId);
      if (next) apply(deckId, next);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
}

function flattenFolders(folders: DeckFolder[], parentId: string | null, depth: number): { folder: DeckFolder; depth: number }[] {
  const out: { folder: DeckFolder; depth: number }[] = [];
  for (const folder of folders.filter((f) => (f.parentId ?? null) === parentId)) {
    out.push({ folder, depth });
    out.push(...flattenFolders(folders, folder.id, depth + 1));
  }
  return out;
}

export function MyDecksPage() {
  const { user, loading: authLoading } = useAuth();
  const themeUnlocks = useThemeUnlocks();
  const navigate = useNavigate();
  const [decks, setDecks] = useState<Deck[]>(() => librarySnap?.decks ?? []);
  const [covers, setCovers] = useState<Record<string, DeckCover[]>>(() => librarySnap?.covers ?? {});
  const [folders, setFolders] = useState<DeckFolder[]>(() => librarySnap?.folders ?? []);
  const [assignments, setAssignments] = useState<Record<string, string>>(() => librarySnap?.assignments ?? {});
  const [activeFolder, setActiveFolder] = useState<string>("all");
  const [loading, setLoading] = useState(() => !librarySnap);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [format, setFormat] = useState("commander");
  const [houseFormats, setHouseFormats] = useState(loadHouseFormats());
  const [busy, setBusy] = useState(false);
  const [composer, setComposer] = useState<"deck" | "folder" | null>(null);
  const [folderName, setFolderName] = useState("");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>(() => (stored(VIEW_KEY, "covers") === "rows" ? "rows" : "covers"));
  const [sort, setSort] = useState<Sort>(() => {
    const value = stored(SORT_KEY, "updated");
    return value === "name" || value === "color" ? value : "updated";
  });
  const [menuId, setMenuId] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renamingFolder, setRenamingFolder] = useState(false);
  const [folderDraft, setFolderDraft] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  const reload = useCallback(async () => {
    if (!user) return;
    const warm = librarySnap?.userId === user.id;
    if (!warm) setLoading(true);
    const { decks: list, error: err } = await listMyDecks(user.id);
    setDecks(list);
    pruneBranches(new Set(list.map((d) => d.id)));
    const nextCovers = await listCommandersForDecks(list.map((d) => d.id));
    setCovers(nextCovers);
    const library = await hydrateProfileLibrary(user.id);
    setFolders(library.folders);
    setAssignments(library.assignments);
    librarySnap = {
      userId: user.id,
      decks: list,
      covers: nextCovers,
      folders: library.folders,
      assignments: library.assignments,
    };
    setError(err);
    setLoading(false);
    const missing = list.filter((deck) => !deck.colors_known).map((deck) => deck.id);
    void fillColors(missing, (deckId, next) => {
      setDecks((prev) => {
        const updated = prev.map((deck) => (deck.id === deckId ? { ...deck, ...next } : deck));
        if (librarySnap?.userId === user.id) librarySnap = { ...librarySnap, decks: updated };
        return updated;
      });
    });
  }, [user]);

  useEffect(() => {
    void reload();
    setHouseFormats(loadHouseFormats());
  }, [reload]);

  useEffect(() => {
    if (!menuId) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuId(null);
    }
    function onDown(e: PointerEvent) {
      if (menuRef.current?.contains(e.target as Node)) return;
      setMenuId(null);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [menuId]);

  const inside = activeFolder !== "all" && activeFolder !== "unfiled";
  const path = inside ? ancestorsOf(folders, activeFolder) : [];
  const currentFolder = path[path.length - 1];
  const roots = folders.filter((f) => !f.parentId);
  const children = inside ? folders.filter((f) => f.parentId === activeFolder) : [];
  const flat = useMemo(() => flattenFolders(folders, null, 0), [folders]);

  function countIn(folderId: string) {
    const ids = folderIdsAt(folders, folderId);
    return decks.filter((d) => ids.has(assignments[d.id] ?? "")).length;
  }
  const unfiledCount = decks.filter((d) => !assignments[d.id]).length;

  useEffect(() => {
    setFolderDraft(currentFolder?.name ?? "");
    setRenamingFolder(false);
  }, [currentFolder?.id, currentFolder?.name]);

  const visibleDecks = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = decks.filter((d) => {
      if (activeFolder === "all") return true;
      if (activeFolder === "unfiled") return !assignments[d.id];
      return folderIdsAt(folders, activeFolder).has(assignments[d.id] ?? "");
    });
    if (q) {
      list = list.filter((d) => {
        const commanders = covers[d.id] ?? [];
        return (
          d.name.toLowerCase().includes(q) ||
          formatLabel(d.format, houseFormats).toLowerCase().includes(q) ||
          commanders.some((c) => c.name.toLowerCase().includes(q))
        );
      });
    }
    return [...list].sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "color") {
        const [rankA, keyA] = colorIdentitySortKey(a.color_identity);
        const [rankB, keyB] = colorIdentitySortKey(b.color_identity);
        return rankA - rankB || keyA.localeCompare(keyB) || a.name.localeCompare(b.name);
      }
      return b.updated_at.localeCompare(a.updated_at);
    });
  }, [activeFolder, assignments, covers, decks, folders, houseFormats, query, sort]);

  if (!authLoading && !user) {
    return <Navigate to="/login" replace />;
  }

  function openMenu(id: string) {
    setMoving(false);
    setMenuId((cur) => (cur === id ? null : id));
  }

  function rememberView(next: View) {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      /* ignore */
    }
  }

  function rememberSort(next: Sort) {
    setSort(next);
    try {
      localStorage.setItem(SORT_KEY, next);
    } catch {
      /* ignore */
    }
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!user || !name.trim()) return;
    setBusy(true);
    setError(null);
    const { deck, error: err } = await createDeck(user.id, { name: name.trim(), format });
    setBusy(false);
    if (err || !deck) {
      setError(err ?? "Could not create deck.");
      return;
    }
    if (inside) setDeckFolder(user.id, deck.id, activeFolder);
    setName("");
    setComposer(null);
    navigate(`/deck/${deck.id}`);
  }

  function onCreateFolder(e: FormEvent) {
    e.preventDefault();
    if (!user || !folderName.trim()) return;
    const parentId = inside ? activeFolder : null;
    const next = [...folders, { id: crypto.randomUUID(), name: folderName.trim(), parentId }];
    saveFolders(user.id, next);
    setFolders(next);
    setFolderName("");
    setComposer(null);
  }

  function onRemoveFolder(folder: DeckFolder) {
    if (!user || !confirm(`Delete folder “${folder.name}”? Decks stay in Unfiled.`)) return;
    deleteFolder(user.id, folder.id);
    setFolders(loadFolders(user.id));
    setAssignments(loadFolderAssignments(user.id));
    setActiveFolder(folder.parentId || "all");
    setMenuId(null);
  }

  function onRenameFolder(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentFolder) return;
    const next = folderDraft.trim();
    if (!next || next === currentFolder.name) {
      setRenamingFolder(false);
      return;
    }
    renameFolder(user.id, currentFolder.id, next);
    setFolders(loadFolders(user.id));
    setRenamingFolder(false);
  }

  async function onRenameDeck(deck: Deck) {
    const next = renameValue.trim();
    if (!next || next === deck.name) {
      setRenamingId(null);
      return;
    }
    const { deck: updated, error: err } = await updateDeck(deck.id, { name: next });
    if (err || !updated) {
      setError(err ?? "Could not rename deck.");
      return;
    }
    setDecks((prev) => prev.map((d) => (d.id === deck.id ? updated : d)));
    setRenamingId(null);
  }

  function onMove(deckId: string, folderId: string) {
    if (!user) return;
    setDeckFolder(user.id, deckId, folderId || null);
    setAssignments(loadFolderAssignments(user.id));
    setMenuId(null);
  }

  async function onComplete(deck: Deck) {
    const { deck: updated, error: err } = await setDeckComplete(deck.id, !deck.completed_at);
    if (err || !updated) {
      setError(err ?? "Could not update the deck.");
      return;
    }
    setDecks((prev) => prev.map((item) => (item.id === deck.id ? updated : item)));
    setMenuId(null);
    if (updated.completed_at) void themeUnlocks.check(updated);
    else themeUnlocks.dismiss();
  }

  async function onDelete(id: string, deckName: string) {
    if (!confirm(`Delete deck “${deckName}”? This cannot be undone.`)) return;
    const { error: err } = await deleteDeck(id);
    if (err) setError(err);
    else void reload();
    setMenuId(null);
  }

  function commanderLine(deckId: string) {
    const list = covers[deckId] ?? [];
    if (list.length === 0) return "";
    return list.map((c) => c.name).join(" & ");
  }

  function DeckMenu({ deck }: { deck: Deck }) {
    const id = `deck:${deck.id}`;
    const open = menuId === id;
    return (
      <div className={styles.menuWrap} ref={open ? menuRef : undefined}>
        <button
          type="button"
          className={styles.iconBtn}
          aria-label={`Options for ${deck.name}`}
          aria-expanded={open}
          aria-haspopup="menu"
          onClick={() => openMenu(id)}
        >
          ⋯
        </button>
        {open && (
          <div className={styles.menu} role="menu">
            {moving ? (
              <div className={styles.menuSheet}>
                <Button type="button" level="plain" className={styles.menuLink} onClick={() => onMove(deck.id, "")}>
                  Unfiled
                </Button>
                {flat.map(({ folder, depth }) => (
                  <Button
                    key={folder.id}
                    type="button"
                    level="plain"
                    className={styles.menuLink}
                    style={{ paddingLeft: `${0.55 + depth * 0.75}rem` }}
                    onClick={() => onMove(deck.id, folder.id)}
                  >
                    {folder.name}
                  </Button>
                ))}
              </div>
            ) : (
              <>
                <Button type="button" level="plain" className={styles.menuLink} role="menuitem" onClick={() => setMoving(true)}>
                  Move to
                </Button>
                <Button type="button" level="plain" className={styles.menuLink} role="menuitem" onClick={() => void onComplete(deck)}>
                  {deck.completed_at ? "Clear complete" : "Mark complete"}
                </Button>
                {hasBranches(deck.id) && (
                  <Link to={`/deck/${deck.id}/branches`} className={styles.menuLink} role="menuitem">
                    View branches
                  </Link>
                )}
                <Button
                  type="button"
                  level="plain"
                  className={styles.menuLink}
                  role="menuitem"
                  onClick={() => {
                    setRenameValue(deck.name);
                    setRenamingId(deck.id);
                    setMenuId(null);
                  }}
                >
                  Rename
                </Button>
                <Button
                  type="button"
                  level="plain"
                  className={styles.menuLink}
                  role="menuitem"
                  onClick={() => {
                    if (!user) return;
                    void setTargetable(user.id, { kind: "deck", id: deck.id, name: deck.name }, true);
                    setMenuId(null);
                  }}
                >
                  Make search target
                </Button>
                <Button type="button" level="plain" className={styles.menuDanger} role="menuitem" onClick={() => onDelete(deck.id, deck.name)}>
                  Delete
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  function DeckFacts({ deck }: { deck: Deck }) {
    const commander = commanderLine(deck.id);
    return (
      <>
        {(deck.colors_known || deck.completed_at) && (
          <span className={styles.identityRow}>
            {deck.colors_known ? <ColorPips identity={deck.color_identity} /> : null}
            {deck.completed_at ? <span className={styles.done}>Complete</span> : null}
          </span>
        )}
        <span className={styles.deckName}>{deck.name}</span>
        {commander ? <span className={styles.commander}>{commander}</span> : null}
        <span className={styles.deckMeta}>
          {formatLabel(deck.format, houseFormats)}
          {deck.is_public ? " · Public" : " · Private"}
          {deck.updated_at ? ` · ${when(deck.updated_at)}` : ""}
        </span>
      </>
    );
  }

  const chips = inside ? children : roots;

  return (
    <div className={`${transitions.page} ${styles.page}`}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>My decks</h1>
          <p className={styles.subtitle}>
            {decks.length === 0 ? "Your lists will live here." : `${decks.length} deck${decks.length === 1 ? "" : "s"}`}
          </p>
        </div>
        <div className={styles.headerActions}>
          <Button type="button" level="quiet" className={styles.ghostBtn} onClick={() => setComposer((c) => (c === "folder" ? null : "folder"))}>
            New folder
          </Button>
          <Button type="button" level="primary" className={styles.primaryBtn} onClick={() => setComposer((c) => (c === "deck" ? null : "deck"))}>
            New deck
          </Button>
        </div>
      </header>

      {composer === "deck" && (
        <form className={styles.composer} onSubmit={onCreate}>
          <input className={styles.input} placeholder="Deck name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required autoFocus />
          <select className={styles.select} value={format} onChange={(e) => setFormat(e.target.value)} aria-label="Format">
            <option value="commander">Commander</option>
            {BUILTIN_FORMATS.filter((f) => f.id !== "commander").map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
            {houseFormats.map((f) => (
              <option key={f.id} value={`house:${f.id}`}>{f.name}</option>
            ))}
          </select>
          <Button type="submit" level="primary" className={styles.primaryBtn} disabled={busy}>{busy ? "Creating…" : "Create"}</Button>
        </form>
      )}

      {composer === "folder" && (
        <form className={styles.composer} onSubmit={onCreateFolder}>
          <input
            className={styles.input}
            placeholder={inside && currentFolder ? `Folder inside ${currentFolder.name}` : "Folder name"}
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            maxLength={60}
            required
            autoFocus
          />
          <Button type="submit" level="primary" className={styles.primaryBtn}>Add folder</Button>
        </form>
      )}

      <div className={styles.toolbar}>
        <input
          className={styles.search}
          value={query}
          placeholder="Search decks"
          aria-label="Search decks"
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className={styles.select} aria-label="Sort decks" value={sort} onChange={(e) => rememberSort(e.target.value as Sort)}>
          <option value="updated">Updated</option>
          <option value="name">Name</option>
          <option value="color">Color</option>
        </select>
        <div className={styles.viewToggle} role="group" aria-label="Library density">
          <Button type="button" level="plain" data-selected={view === "covers" ? "" : undefined} className={view === "covers" ? styles.viewOn : styles.viewBtn} aria-pressed={view === "covers"} onClick={() => rememberView("covers")}>
            Covers
          </Button>
          <Button type="button" level="plain" data-selected={view === "rows" ? "" : undefined} className={view === "rows" ? styles.viewOn : styles.viewBtn} aria-pressed={view === "rows"} onClick={() => rememberView("rows")}>
            Rows
          </Button>
        </div>
      </div>

      {path.length > 0 && (
        <nav className={styles.crumb} aria-label="Folder">
          <Button type="button" level="plain" className={styles.crumbBtn} onClick={() => setActiveFolder("all")}>All</Button>
          {path.map((folder, i) => {
            const last = i === path.length - 1;
            return (
              <span key={folder.id} className={styles.crumbPart}>
                <span aria-hidden="true">/</span>
                {last && renamingFolder ? (
                  <form onSubmit={onRenameFolder} className={styles.crumbForm}>
                    <input
                      className={styles.input}
                      aria-label="Folder name"
                      value={folderDraft}
                      maxLength={60}
                      autoFocus
                      onChange={(e) => setFolderDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setRenamingFolder(false);
                      }}
                    />
                  </form>
                ) : (
                  <Button type="button" level="plain" className={last ? styles.crumbCurrent : styles.crumbBtn} onClick={() => setActiveFolder(folder.id)}>
                    {folder.name}
                  </Button>
                )}
              </span>
            );
          })}
          {currentFolder && (
            <div className={styles.menuWrap} ref={menuId === `folder:${currentFolder.id}` ? menuRef : undefined}>
              <button
                type="button"
                className={styles.iconBtn}
                aria-label={`Options for ${currentFolder.name}`}
                aria-expanded={menuId === `folder:${currentFolder.id}`}
                onClick={() => openMenu(`folder:${currentFolder.id}`)}
              >
                ⋯
              </button>
              {menuId === `folder:${currentFolder.id}` && (
                <div className={styles.menu} role="menu">
                  <Button
                    type="button"
                    level="plain"
                    className={styles.menuLink}
                    onClick={() => {
                      setFolderDraft(currentFolder.name);
                      setRenamingFolder(true);
                      setMenuId(null);
                    }}
                  >
                    Rename
                  </Button>
                  <Button type="button" level="plain" className={styles.menuDanger} onClick={() => onRemoveFolder(currentFolder)}>
                    Delete folder
                  </Button>
                </div>
              )}
            </div>
          )}
        </nav>
      )}

      {( !inside || chips.length > 0) && (
      <div className={styles.filters} role="group" aria-label="Folders">
        {!inside && (
          <>
            <Button type="button" level="plain" data-selected={activeFolder === "all" ? "" : undefined} className={activeFolder === "all" ? styles.chipOn : styles.chip} aria-pressed={activeFolder === "all"} onClick={() => setActiveFolder("all")}>
              All <span className={styles.count}>{decks.length}</span>
            </Button>
            <Button type="button" level="plain" data-selected={activeFolder === "unfiled" ? "" : undefined} className={activeFolder === "unfiled" ? styles.chipOn : styles.chip} aria-pressed={activeFolder === "unfiled"} onClick={() => setActiveFolder("unfiled")}>
              Unfiled <span className={styles.count}>{unfiledCount}</span>
            </Button>
          </>
        )}
        {chips.map((folder) => (
          <Button
            key={folder.id}
            type="button"
            level="plain"
            data-selected={activeFolder === folder.id ? "" : undefined}
            className={activeFolder === folder.id ? styles.chipOn : styles.chip}
            aria-pressed={activeFolder === folder.id}
            onClick={() => setActiveFolder(folder.id)}
          >
            {folder.name} <span className={styles.count}>{countIn(folder.id)}</span>
          </Button>
        ))}
      </div>
      )}

      {error && <p className={styles.error} role="alert">{error}</p>}
      {loading && <p className={styles.status}>Loading decks…</p>}

      {!loading && visibleDecks.length === 0 && (
        <p className={styles.empty}>
          {query ? "No decks match that search." : decks.length === 0 ? "No decks yet. Create one to start." : "No decks in this folder."}
        </p>
      )}

      {view === "covers" ? (
        <ul className={styles.shelf}>
          {visibleDecks.map((deck) => {
            const art = covers[deck.id]?.[0];
            return (
              <li key={deck.id} className={styles.cover}>
                {renamingId === deck.id ? (
                  <form
                    className={styles.coverBody}
                    onSubmit={(e) => {
                      e.preventDefault();
                      void onRenameDeck(deck);
                    }}
                  >
                    <input
                      className={styles.input}
                      value={renameValue}
                      maxLength={80}
                      aria-label={`Rename ${deck.name}`}
                      autoFocus
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setRenamingId(null);
                      }}
                    />
                    <span className={styles.deckMeta}>Enter to save · Esc to cancel</span>
                  </form>
                ) : (
                  <Link to={`/deck/${deck.id}`} className={styles.coverLink}>
                    {art ? (
                      <img className={styles.art} src={artCrop(art.scryfallId)} alt="" />
                    ) : (
                      <span className={styles.artEmpty} aria-hidden="true" />
                    )}
                    <span className={styles.coverBody}>
                      <DeckFacts deck={deck} />
                    </span>
                  </Link>
                )}
                <DeckMenu deck={deck} />
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className={styles.rows}>
          {visibleDecks.map((deck) => {
            const art = covers[deck.id]?.[0];
            return (
              <li key={deck.id} className={styles.rowItem}>
                {renamingId === deck.id ? (
                  <form
                    className={styles.rowMain}
                    onSubmit={(e) => {
                      e.preventDefault();
                      void onRenameDeck(deck);
                    }}
                  >
                    <input
                      className={styles.input}
                      value={renameValue}
                      maxLength={80}
                      aria-label={`Rename ${deck.name}`}
                      autoFocus
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setRenamingId(null);
                      }}
                    />
                  </form>
                ) : (
                  <Link to={`/deck/${deck.id}`} className={styles.rowMain}>
                    {art ? (
                      <img className={styles.thumb} src={artCrop(art.scryfallId)} alt="" />
                    ) : (
                      <span className={styles.thumbEmpty} aria-hidden="true" />
                    )}
                    <span className={styles.rowText}>
                      <DeckFacts deck={deck} />
                    </span>
                  </Link>
                )}
                <DeckMenu deck={deck} />
              </li>
            );
          })}
        </ul>
      )}
      {themeUnlocks.notice}
    </div>
  );
}
