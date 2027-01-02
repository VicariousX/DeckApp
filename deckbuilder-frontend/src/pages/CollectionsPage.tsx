import { useEffect, useRef, useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { Button } from "../components/Button";
import { useAuth } from "../auth/AuthProvider";
import {
  addCardToCollection,
  createCollection,
  deleteCollection,
  ensureStarterCollections,
  listCollectionCards,
  removeCardFromCollection,
  updateCollection,
  type CollectionCard,
} from "../services/collectionService";
import { getCollectionViewMode, setCollectionViewMode } from "../lib/deckPreferences";
import type { Collection, CollectionInput, CollectionOwnership } from "../types/collection";
import { DrawerTileField } from "../components/DrawerCardTile";
import { CardTile, type TileTools } from "../components/CardTile";
import { PillSwitch } from "../components/PillSwitch";
import { CardInspectorModal } from "../components/CardInspectorModal";
import { CardSizeSlider, useCardSize } from "../components/CardSizeSlider";
import { QuickAdd } from "../components/QuickAdd";
import { fetchNamedCard } from "../lib/scryfallApi";
import { ToolsMenu } from "../components/ToolsMenu";
import {
  GroupPageShell,
  GroupSidebar,
  GroupSidebarItem,
  GroupSidebarList,
  ViewModeToggle,
} from "../components/GroupBrowser";
import styles from "./DrawersPage.module.css";

const EMPTY: CollectionInput = {
  name: "",
  ownership: "na",
  print_specific: false,
  quantity_counters: false,
  is_public: false,
  is_default: false,
};

function ownershipLabel(value: CollectionOwnership) {
  if (value === "physical") return "Physical";
  if (value === "digital") return "Digital";
  return "N/A";
}

export function CollectionsPage() {
  const { user, loading: authLoading } = useAuth();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cards, setCards] = useState<CollectionCard[]>([]);
  const [draft, setDraft] = useState<CollectionInput>(EMPTY);
  const [creating, setCreating] = useState(false);
  /** One change at a time, so quick clicks all count. */
  const saving = useRef<Promise<void>>(Promise.resolve());
  const waiting = useRef(0);
  const [adding, setAdding] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"text" | "image">(() => getCollectionViewMode());
  const cardSize = useCardSize("collections");
  const [inspectId, setInspectId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    void ensureStarterCollections(user.id).then(({ collections: list, error }) => {
      if (error) {
        setStatus(error);
        return;
      }
      setCollections(list);
      setSelectedId((id) => id ?? list.find((c) => c.is_default)?.id ?? list[0]?.id ?? null);
    });
  }, [user]);

  const selected = collections.find((c) => c.id === selectedId) ?? null;
  const shownId = useRef(selectedId);
  shownId.current = selectedId;

  useEffect(() => {
    // The last collection's cards must not be changed as if they were in this one.
    setCards([]);
    if (!selected) return;
    setDraft({
      name: selected.name,
      ownership: selected.ownership,
      print_specific: selected.print_specific,
      quantity_counters: selected.quantity_counters,
      is_public: selected.is_public,
      is_default: selected.is_default,
    });
    void refreshCards();
  }, [selected?.id, user]);

  function cardTools(collection: Collection, card: CollectionCard): TileTools {
    const it = { id: card.scryfall_id || card.oracle_id, oracle_id: card.oracle_id, name: card.name };
    const change = (copies: number) => {
      const counted = collection.quantity_counters;
      setCards((list) =>
        list.flatMap((row) => {
          if (row.id !== card.id) return [row];
          const quantity = counted ? row.quantity + copies : 0;
          return quantity > 0 ? [{ ...row, quantity }] : [];
        })
      );
      waiting.current += 1;
      saving.current = saving.current.then(async () => {
        const { error } = await (copies > 0
          ? addCardToCollection(collection, it, copies)
          : removeCardFromCollection(collection, it, -copies)
        ).catch(() => ({ error: "Could not save." }));
        if (error) setStatus(error);
        waiting.current -= 1;
        if (!waiting.current) await refreshCards();
      });
    };
    if (!collection.quantity_counters) return { onRemove: () => change(-1), removeLabel: "Remove from this collection" };
    return { onAdd: () => change(1), count: card.quantity, onCount: (next) => change(next - card.quantity) };
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!user || !draft.name.trim()) return;
    const { collection, error } = await createCollection(user.id, draft);
    if (error || !collection) {
      setStatus(error);
      return;
    }
    const next = await ensureStarterCollections(user.id);
    setCollections((list) => (next.error ? [...list, collection] : next.collections));
    setSelectedId(collection.id);
    setCreating(false);
    setDraft(EMPTY);
  }

  async function saveSettings() {
    if (!user || !selected) return;
    const { error } = await updateCollection(user.id, selected.id, draft);
    if (error) {
      setStatus(error);
      return;
    }
    const refreshed = await ensureStarterCollections(user.id);
    if (!refreshed.error) setCollections(refreshed.collections);
    setStatus(refreshed.error ?? "Saved.");
  }

  async function remove() {
    if (!user || !selected || !confirm(`Delete “${selected.name}”?`)) return;
    const { error } = await deleteCollection(user.id, selected.id);
    if (error) {
      setStatus(error);
      return;
    }
    const next = collections.filter((c) => c.id !== selected.id);
    setCollections(next);
    setSelectedId(next[0]?.id ?? null);
  }

  async function refreshCards() {
    if (!selected) return;
    const { cards: list, error } = await listCollectionCards(selected.id);
    // Another collection may have been opened meanwhile.
    if (shownId.current !== selected.id) return;
    if (error) setStatus(error);
    else setCards(list);
  }

  async function addByName(name: string): Promise<boolean> {
    if (!selected) return false;
    setAdding(true);
    setStatus(null);
    const { card, error: lookupError } = await fetchNamedCard(name);
    const { error } = card ? await addCardToCollection(selected, card) : { error: lookupError ?? "Card not found." };
    if (error) setStatus(error);
    else await refreshCards();
    setAdding(false);
    return !error;
  }

  const inspectNav = cards.filter((c) => c.scryfall_id);
  const inspectIndex = inspectNav.findIndex((c) => c.id === inspectId);
  const inspectCard =
    inspectIndex >= 0
      ? inspectNav[inspectIndex]
      : cards.find((c) => c.id === inspectId) ?? null;

  if (!authLoading && !user) return <Navigate to="/login" replace />;

  return (
    <GroupPageShell
      title="Collections"
      subtitle="Owned cards, liked cards, and inventory."
      error={status}
      headerTools={
        <button type="button" className={(styles.primaryBtn + " btn-main")} onClick={() => { setCreating(true); setDraft(EMPTY); }}>
          New collection
        </button>
      }
      sidebar={
        <GroupSidebar heading="Your collections">
          <GroupSidebarList>
            {collections.map((c) => (
              <GroupSidebarItem
                key={c.id}
                name={c.name}
                meta={ownershipLabel(c.ownership)}
                active={c.id === selectedId}
                onClick={() => setSelectedId(c.id)}
              />
            ))}
          </GroupSidebarList>
        </GroupSidebar>
      }
    >
      {creating && (
        <form className={styles.createForm} onSubmit={(e) => void onCreate(e)}>
          <input className={styles.input} value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} placeholder="Collection name" />
          <Button type="submit" kind="main" className={styles.primaryBtn}>Create</Button>
        </form>
      )}
      {selected && (
        <>
          <div className={styles.mainHeader}>
            <h2 className={styles.drawerTitle}>{selected.name}</h2>
            <ToolsMenu placement="inline" menuLabel="Collection settings">
              <CardSizeSlider sizeKey="collections" />
              <div className={styles.menuBlock}>
                <span className={styles.menuLabel}>View</span>
                <ViewModeToggle
                  mode={viewMode}
                  onChange={(m) => {
                    setViewMode(m);
                    setCollectionViewMode(m);
                  }}
                  label="Collection view mode"
                />
              </div>
              <label className={styles.menuBlock}>
                <span className={styles.menuLabel}>Name</span>
                <input className={styles.input} value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
              </label>
              <label className={styles.menuBlock}>
                <span className={styles.menuLabel}>Ownership</span>
                <select className={styles.input} value={draft.ownership} onChange={(e) => setDraft((d) => ({ ...d, ownership: e.target.value as CollectionOwnership }))}>
                  <option value="physical">Physical</option>
                  <option value="digital">Digital</option>
                  <option value="na">N/A</option>
                </select>
              </label>
              <div className={styles.menuBlock}>
                <PillSwitch checked={draft.print_specific} onChange={(on) => setDraft((d) => ({ ...d, print_specific: on }))} label="Print specific" />
                <PillSwitch checked={draft.quantity_counters} onChange={(on) => setDraft((d) => ({ ...d, quantity_counters: on }))} label="Quantity counters" />
                <PillSwitch checked={draft.is_public} onChange={(on) => setDraft((d) => ({ ...d, is_public: on }))} label="Public" />
                <Button type="button" kind="main" className={styles.primaryBtn} onClick={() => void saveSettings()}>Save</Button>
                <button type="button" className={`is-danger ${styles.ghostBtn}`} onClick={() => void remove()}>Delete</button>
              </div>
            </ToolsMenu>
          </div>
              <div className={styles.addSection}>
                <div className={styles.addRow}>
                  <QuickAdd key={selected.id} busy={adding} onAdd={addByName} />
                </div>
              </div>
              <p className={styles.muted}>{cards.length} card{cards.length === 1 ? "" : "s"}</p>
              {viewMode === "image" ? (
                <DrawerTileField>
                  <div className={styles.tileGrid} style={{ ["--card-size" as string]: `${cardSize}px` }}>
                    {cards.map((card) => (
                      <CardTile
                        key={card.id}
                        face={{
                          name: card.name,
                          imageUrl: card.image_url,
                          scryfallId: card.scryfall_id,
                          oracleId: card.oracle_id,
                        }}
                        ear={selected.quantity_counters ? card.quantity : "✓"}
                        onOpen={() => {
                          if (card.scryfall_id) setInspectId(card.id);
                        }}
                        tools={cardTools(selected, card)}
                      />
                    ))}
                  </div>
                </DrawerTileField>
              ) : (
                <ul className={styles.drawerList}>
                  {cards.map((card) => (
                    <li
                      key={card.id}
                      className={styles.drawerItem}
                      onClick={() => {
                        if (card.scryfall_id) setInspectId(card.id);
                      }}
                      style={{ cursor: card.scryfall_id ? "pointer" : undefined }}
                    >
                      <span className={styles.drawerName}>{card.name}</span>
                      <span className={styles.drawerCount}>{selected.quantity_counters ? `×${card.quantity}` : "✓"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
      {inspectCard?.scryfall_id && selected && (
        <CardInspectorModal
          initialTab="places"
          scryfallId={inspectCard.scryfall_id}
          name={inspectCard.name}
          imageUrl={inspectCard.image_url ?? undefined}
          onClose={() => setInspectId(null)}
          hasPrev={inspectIndex > 0}
          hasNext={inspectIndex >= 0 && inspectIndex < inspectNav.length - 1}
          onPrev={() => {
            if (inspectIndex > 0) setInspectId(inspectNav[inspectIndex - 1].id);
          }}
          onNext={() => {
            if (inspectIndex >= 0 && inspectIndex < inspectNav.length - 1) {
              setInspectId(inspectNav[inspectIndex + 1].id);
            }
          }}
          collection={{
            collectionId: selected.id,
            quantity: inspectCard.quantity,
            onChange: (by) => {
              const card = {
                id: inspectCard.scryfall_id || inspectCard.oracle_id,
                oracle_id: inspectCard.oracle_id,
                name: inspectCard.name,
              };
              const saved =
                by > 0 ? addCardToCollection(selected, card, by) : removeCardFromCollection(selected, card, -by);
              void saved.then(({ error }) => {
                if (error) setStatus(error);
                void refreshCards();
              });
            },
          }}
        />
      )}
    </GroupPageShell>
  );
}
