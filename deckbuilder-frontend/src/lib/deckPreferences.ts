import { noteListLayout } from "../services/profileLibrary";

/** Local preferences for deck UX (view mode, last opened deck, list columns). */

const VIEW_MODE_KEY = "deckapp.deckViewMode";
const GROUP_MODE_KEY = "deckapp.deckGroupMode";
const LAST_DECK_KEY = "deckapp.lastViewedDeck";
const LIST_COLS_PREFIX = "deckapp.listColumns.";

export type DeckViewMode = "text" | "image";
export type DeckGroupMode = "type" | "tag" | "none" | "grid";

export type LastViewedDeck = {
  id: string;
  name: string;
};

/** Freeform columns for Images + List mode (per deck + board). */
export type ListColumn = {
  id: string;
  name: string;
};

export type ListColumnLayout = {
  columns: ListColumn[];
  /** deck_card id → column id */
  placement: Record<string, string>;
};

export function getDeckViewMode(): DeckViewMode {
  try {
    const v = localStorage.getItem(VIEW_MODE_KEY);
    return v === "image" ? "image" : "text";
  } catch {
    return "text";
  }
}

export function setDeckViewMode(mode: DeckViewMode): void {
  try {
    localStorage.setItem(VIEW_MODE_KEY, mode);
  } catch {
    /* ignore */
  }
}

export function getDeckGroupMode(): DeckGroupMode {
  try {
    const v = localStorage.getItem(GROUP_MODE_KEY);
    if (v === "tag" || v === "none" || v === "type" || v === "grid") return v;
    return "type";
  } catch {
    return "type";
  }
}

export function setDeckGroupMode(mode: DeckGroupMode): void {
  try {
    localStorage.setItem(GROUP_MODE_KEY, mode);
  } catch {
    /* ignore */
  }
}

export type BuilderTabKey = "deck" | "tokens";
export type CardSortKey = "default" | "name" | "cmc" | "type" | "qty";
export type SortDir = "asc" | "desc";

export type TabViewPrefs = {
  view: DeckViewMode;
  group: DeckGroupMode;
  sort: CardSortKey;
  sortDir: SortDir;
  filter: string;
};

const TAB_VIEW_PREFIX = "deckapp.tabView.";

export function getTabViewPrefs(tab: BuilderTabKey): TabViewPrefs {
  try {
    const raw = localStorage.getItem(TAB_VIEW_PREFIX + tab);
    if (!raw) {
      if (tab === "deck") {
        return {
          view: getDeckViewMode(),
          group: getDeckGroupMode(),
          sort: "default",
          sortDir: "asc",
          filter: "",
        };
      }
      return { view: "text", group: "grid", sort: "default", sortDir: "asc", filter: "" };
    }
    const p = JSON.parse(raw) as Partial<TabViewPrefs>;
    return {
      view: p.view === "image" ? "image" : "text",
      group:
        p.group === "tag" || p.group === "none" || p.group === "grid" || p.group === "type"
          ? p.group
          : "type",
      sort:
        p.sort === "name" || p.sort === "cmc" || p.sort === "type" || p.sort === "qty"
          ? p.sort
          : "default",
      sortDir: p.sortDir === "desc" ? "desc" : "asc",
      filter: typeof p.filter === "string" ? p.filter : "",
    };
  } catch {
    return { view: "text", group: "type", sort: "default", sortDir: "asc", filter: "" };
  }
}

export function setTabViewPrefs(tab: BuilderTabKey, prefs: TabViewPrefs): void {
  try {
    localStorage.setItem(TAB_VIEW_PREFIX + tab, JSON.stringify(prefs));
    if (tab === "deck") {
      setDeckViewMode(prefs.view);
      setDeckGroupMode(prefs.group);
    }
  } catch {
    /* ignore */
  }
}

export function getLastViewedDeck(): LastViewedDeck | null {
  try {
    const raw = localStorage.getItem(LAST_DECK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LastViewedDeck;
    if (parsed?.id && parsed?.name) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function setLastViewedDeck(deck: LastViewedDeck): void {
  try {
    localStorage.setItem(LAST_DECK_KEY, JSON.stringify(deck));
  } catch {
    /* ignore */
  }
}

function listColsKey(deckId: string, board: string): string {
  return `${LIST_COLS_PREFIX}${deckId}.${board}`;
}

export function getListColumnLayout(
  deckId: string,
  board: string
): ListColumnLayout {
  try {
    const raw = localStorage.getItem(listColsKey(deckId, board));
    if (!raw) {
      return {
        columns: [{ id: "col-default", name: "Cards" }],
        placement: {},
      };
    }
    const parsed = JSON.parse(raw) as ListColumnLayout;
    if (!Array.isArray(parsed.columns) || parsed.columns.length === 0) {
      return {
        columns: [{ id: "col-default", name: "Cards" }],
        placement: {},
      };
    }
    return {
      columns: parsed.columns,
      placement: parsed.placement ?? {},
    };
  } catch {
    return {
      columns: [{ id: "col-default", name: "Cards" }],
      placement: {},
    };
  }
}

export function setListColumnLayout(
  deckId: string,
  board: string,
  layout: ListColumnLayout
): void {
  try {
    localStorage.setItem(listColsKey(deckId, board), JSON.stringify(layout));
    noteListLayout(deckId, board, layout);
  } catch {
    /* ignore */
  }
}

export function newListColumnId(): string {
  return `col-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const DRAWER_VIEW_KEY = "deckapp.drawerViewMode";
const DRAWER_SORT_KEY = "deckapp.drawerSortKey";

export type DrawerViewMode = "text" | "image";

export function getDrawerViewMode(): DrawerViewMode {
  try {
    const v = localStorage.getItem(DRAWER_VIEW_KEY);
    return v === "image" ? "image" : "text";
  } catch {
    return "text";
  }
}

export function setDrawerViewMode(mode: DrawerViewMode): void {
  try {
    localStorage.setItem(DRAWER_VIEW_KEY, mode);
  } catch {
    /* ignore */
  }
}

const DRAWER_SHOW_TIERS_KEY = "deckapp.drawerShowTiers";

export function getDrawerShowTiers(): boolean {
  try {
    const v = localStorage.getItem(DRAWER_SHOW_TIERS_KEY);
    return v !== "0";
  } catch {
    return true;
  }
}

export function setDrawerShowTiers(on: boolean): void {
  try {
    localStorage.setItem(DRAWER_SHOW_TIERS_KEY, on ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export function getDrawerSortKey(): string {
  try {
    return localStorage.getItem(DRAWER_SORT_KEY) ?? "name";
  } catch {
    return "name";
  }
}

export function setDrawerSortKey(key: string): void {
  try {
    localStorage.setItem(DRAWER_SORT_KEY, key);
  } catch {
    /* ignore */
  }
}

const COLLECTION_VIEW_KEY = "deckapp.collectionViewMode";

export function getCollectionViewMode(): DrawerViewMode {
  try {
    const v = localStorage.getItem(COLLECTION_VIEW_KEY);
    return v === "image" ? "image" : "text";
  } catch {
    return "text";
  }
}

export function setCollectionViewMode(mode: DrawerViewMode): void {
  try {
    localStorage.setItem(COLLECTION_VIEW_KEY, mode);
  } catch {
    /* ignore */
  }
}
