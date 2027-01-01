import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getListColumnLayout,
  newListColumnId,
  setListColumnLayout,
  type ListColumnLayout,
} from "../lib/deckPreferences";
import { takePlace } from "../lib/deck/cardDrop";
import { stepLayout } from "../lib/deck/columnLayout";
import type { DeckSession } from "../services/deckSession";
import type { DeckBoard, DeckCard } from "../types/deck";

/** Lists are kept per board. The order of tag and type columns is kept the same way, under its own name. */
export type LayoutKey = DeckBoard | "order:tag" | "order:type";
export type ListLayouts = Partial<Record<LayoutKey, ListColumnLayout>>;
export type LayoutChange = { key: LayoutKey; change: (layout: ListColumnLayout) => ListColumnLayout };

const KEYS: LayoutKey[] = ["commander", "main", "side", "maybe", "order:tag", "order:type"];

/** Undo can run after the page that made the step has gone, so the layouts live outside it. */
const live = new Map<string, ListColumnLayout>();
const watchers = new Set<(deckId: string) => void>();

function read(deckId: string, key: LayoutKey) {
  return live.get(`${deckId}/${key}`) ?? getListColumnLayout(deckId, key);
}

function write(deckId: string, key: LayoutKey, layout: ListColumnLayout) {
  live.set(`${deckId}/${key}`, layout);
  setListColumnLayout(deckId, key, layout);
  for (const watcher of watchers) watcher(deckId);
}

function readAll(deckId: string): ListLayouts {
  return Object.fromEntries(KEYS.map((key) => [key, read(deckId, key)]));
}

/** Put cards in a list. */
export function intoColumn(key: DeckBoard, cardIds: string[], colId: string): LayoutChange {
  return {
    key,
    change: (layout) => ({
      ...layout,
      placement: { ...layout.placement, ...Object.fromEntries(cardIds.map((id) => [id, colId])) },
    }),
  };
}

/** Start a list with these cards in it. */
export function intoNewColumn(key: DeckBoard, cardIds: string[]): LayoutChange {
  const id = newListColumnId();
  return {
    key,
    change: (layout) => ({
      columns: [...layout.columns, { id, name: "New list" }],
      placement: { ...layout.placement, ...Object.fromEntries(cardIds.map((card) => [card, id])) },
    }),
  };
}

/** The deck's columns, and edits to them. Everything but a new name is an undo step with the cards it moved. */
export function useListColumns(deckId: string | undefined, session: DeckSession | null) {
  const [listLayouts, setListLayouts] = useState<ListLayouts>({});

  useEffect(() => {
    if (!deckId) return;
    const watcher = (changed: string) => {
      if (changed === deckId) setListLayouts(readAll(deckId));
    };
    watchers.add(watcher);
    return () => {
      watchers.delete(watcher);
    };
  }, [deckId]);

  /** Take over what is stored, once the account's copy has arrived. */
  const reloadLayouts = useCallback((id: string) => {
    for (const key of KEYS) live.delete(`${id}/${key}`);
    setListLayouts(readAll(id));
  }, []);

  const editWithLayouts = useCallback(
    (changes: LayoutChange[], cards: (now: DeckCard[]) => DeckCard[] = (now) => now) => {
      if (!deckId || !session) return;
      const steps = changes.flatMap(({ key, change }) => {
        const before = read(deckId, key);
        const after = change(before);
        if (JSON.stringify(after) === JSON.stringify(before)) return [];
        write(deckId, key, after);
        return [{ key, before, after }];
      });
      session.edit(
        cards,
        steps.length
          ? {
              undo: () => steps.forEach((s) => write(deckId, s.key, stepLayout(read(deckId, s.key), s.after, s.before))),
              redo: () => steps.forEach((s) => write(deckId, s.key, stepLayout(read(deckId, s.key), s.before, s.after))),
            }
          : undefined
      );
    },
    [deckId, session]
  );

  const edits = useMemo(
    () => ({
      renameListColumn(board: DeckBoard, colId: string, name: string) {
        if (!deckId) return;
        const layout = read(deckId, board);
        write(deckId, board, { ...layout, columns: layout.columns.map((c) => (c.id === colId ? { ...c, name } : c)) });
      },
      addListColumn(board: DeckBoard) {
        editWithLayouts([intoNewColumn(board, [])]);
      },
      removeListColumn(board: DeckBoard, colId: string) {
        editWithLayouts([
          {
            key: board,
            change: (layout) => {
              const columns = layout.columns.filter((c) => c.id !== colId);
              if (!columns.length) return layout;
              const placement = Object.fromEntries(
                Object.entries(layout.placement).map(([card, col]) => [card, col === colId ? columns[0].id : col])
              );
              return { columns, placement };
            },
          },
        ]);
      },
      moveListColumn(board: DeckBoard, from: string, to: string) {
        editWithLayouts([
          {
            key: board,
            change: (layout) => {
              const ids = takePlace(layout.columns.map((c) => c.id), from, to);
              return { ...layout, columns: ids.map((id) => layout.columns.find((c) => c.id === id)!) };
            },
          },
        ]);
      },
      /** `shown` is every tag or type in the order it has now, so ones without cards keep their place too. */
      moveGroupColumn(mode: "tag" | "type", shown: string[], from: string, to: string) {
        editWithLayouts([
          {
            key: `order:${mode}`,
            change: () => ({ columns: takePlace(shown, from, to).map((id) => ({ id, name: id })), placement: {} }),
          },
        ]);
      },
    }),
    [deckId, editWithLayouts]
  );

  return { listLayouts, reloadLayouts, editWithLayouts, ...edits };
}
