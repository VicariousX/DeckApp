import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";
import { usefulInSummary } from "../../lib/cards/usefulIn";
import { supabase } from "../../lib/supabaseClient";
import { changeTarget, loadHolding, lockTarget, noteTargetUsed, oracleOf, type AddTarget } from "../../services/addTarget";
import {
  changeCopies,
  countsCopies,
  listPlaces,
  notePlacesChanged,
  onPlacesChanged,
  setTier,
  type Place,
} from "../../services/places";
import type { DeckBoard } from "../../types/deck";
import type { ScryfallCard } from "../../types/scryfallCard";
import { Button } from "../Button";
import { ErrorNotice } from "../ErrorNotice";
import { TargetPrompt } from "../TargetPrompt";
import { DownIcon, PlusIcon, TrashIcon, UpIcon } from "../ToolIcons";
import { UsefulInPicker } from "../UsefulInPicker";
import { DeckControls } from "./DeckControls";
import { Stepper } from "./Stepper";
import type { CardInspectorCollectionControls, CardInspectorDeckControls, CardInspectorDrawerControls } from "./types";
import styles from "./PlacesTab.module.css";

const BOARD_NAME: Record<DeckBoard, string> = { main: "main", side: "side", maybe: "maybe", commander: "command zone" };

const SECTIONS = [
  { kind: "deck", title: "Decks", manage: "/my-decks", none: "Not in a deck." },
  { kind: "drawer", title: "Drawers", manage: "/drawers", none: "Not in a drawer." },
  { kind: "collection", title: "Collections", manage: "/collections", none: "Not in a collection." },
] as const;

/** A longer list than this folds to the few used last. */
const FOLD_OVER = 4;
const FOLDED = 3;

type Props = {
  card: ScryfallCard | null;
  /** The deck, drawer or collection the card was opened from. The page saves changes to that one itself. */
  deck?: CardInspectorDeckControls;
  drawer?: CardInspectorDrawerControls;
  collection?: CardInspectorCollectionControls;
  onRemoveFromDeck?: () => void;
  /** Called when a link leads to another page. */
  onLeave?: () => void;
};

/** Everywhere a card is kept, with its counts and tiers. */
export function PlacesTab({ card, deck, onRemoveFromDeck, ...rest }: Props) {
  const { user } = useAuth();
  return (
    <div className={styles.places}>
      {deck ? <DeckControls deck={deck} onRemove={onRemoveFromDeck} /> : null}
      {!user ? (
        <p className={styles.quiet}>Sign in to keep this card in decks, drawers and collections.</p>
      ) : !card ? (
        <p className={styles.quiet}>Loading…</p>
      ) : (
        <PlacesList key={card.id} userId={user.id} card={card} inDeck={deck?.deckId} {...rest} />
      )}
    </div>
  );
}

/** A place whose card was just taken out stays in the list, so it can be put back. */
type Row = Place & { out?: boolean };

function PlacesList({ userId, card, inDeck, drawer, collection, onLeave }: Omit<Props, "card" | "deck"> & {
  userId: string;
  card: ScryfallCard;
  inDeck?: string;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [useful, setUseful] = useState<string[]>([]);
  const [whole, setWhole] = useState<Partial<Record<Place["kind"], boolean>>>({});
  const [usefulOpen, setUsefulOpen] = useState(false);
  const self = useRef({});
  const queue = useRef<Promise<void>>(Promise.resolve());
  const waiting = useRef(0);

  /** Saves run one at a time. The list is read again only once nothing is left to save. */
  const run = useRef((work: () => Promise<{ error: string | null }>) => {
    waiting.current += 1;
    queue.current = queue.current.then(async () => {
      const result = await work().catch((e: unknown) => ({ error: e instanceof Error ? e.message : "Could not save." }));
      waiting.current -= 1;
      setError(result.error);
      notePlacesChanged(self.current);
      if (result.error) await read.current();
    });
  });

  const read = useRef(async () => {
    const found = await listPlaces(userId, card);
    if (waiting.current) return;
    if (found.error) setError(found.error);
    setRows((now) => {
      if (found.error && now) return now;
      const held = new Set(found.places.map((place) => place.key));
      // A row keeps its age from the first read, so saving never moves it.
      const before = new Map((now ?? []).map((row) => [row.key, row.changed]));
      const places = found.places.map((place) => ({ ...place, changed: before.get(place.key) ?? place.changed }));
      return [...places, ...(now ?? []).filter((row) => row.out && !held.has(row.key))].sort((a, b) =>
        a.name.localeCompare(b.name)
      );
    });
  });

  useEffect(() => {
    void read.current();
    return onPlacesChanged((from) => {
      if (from !== self.current) queue.current = queue.current.then(() => read.current());
    });
  }, []);

  const oracle = oracleOf(card);
  useEffect(() => {
    let gone = false;
    void supabase
      .from("user_cards")
      .select("useful_in")
      .eq("user_id", userId)
      .eq("oracle_id", oracle)
      .maybeSingle()
      .then(({ data }) => {
        if (!gone) setUseful((data as { useful_in?: string[] | null } | null)?.useful_in ?? []);
      });
    return () => {
      gone = true;
    };
  }, [userId, oracle]);

  const show = (key: string, change: Partial<Pick<Row, "amount" | "out">>) =>
    setRows((now) => now?.map((row) => (row.key === key ? { ...row, ...change } : row)) ?? now);

  function setAmount(row: Row, next: number) {
    if (row.kind === "drawer") {
      show(row.key, { amount: next, out: false });
      run.current(() => setTier(userId, row.id, card, next));
      return;
    }
    const held = row.out ? 0 : row.amount;
    show(row.key, next > 0 ? { amount: next, out: false } : { out: true });
    run.current(() => changeCopies(row, card, next - held));
  }

  function takeOut(row: Row) {
    if (row.kind !== "drawer") return setAmount(row, 0);
    show(row.key, { out: true });
    run.current(() => setTier(userId, row.id, card, null));
  }

  function addTo(target: AddTarget, lock: boolean) {
    setAsking(false);
    noteTargetUsed(target);
    if (lock) lockTarget(userId, target);
    run.current(async () => {
      const holding = await loadHolding(target, userId);
      if (holding.single && holding.counts[holding.keyOf(card)]) return { error: `Already in ${target.name}.` };
      return changeTarget(target, holding, card, 1, userId);
    });
    queue.current = queue.current.then(() => read.current());
  }

  /** The page's own group shows the page's numbers, and the page saves them. */
  function fromPage(row: Row): { amount: number; set?: (next: number) => void; remove?: () => void } | null {
    if (row.kind === "drawer" && drawer?.drawerId === row.id) {
      return { amount: drawer.tier, set: drawer.onTier, remove: drawer.onRemove };
    }
    if (row.kind === "collection" && collection?.collectionId === row.id) {
      return {
        amount: collection.quantity,
        set: (next) => collection.onChange(next - collection.quantity),
        remove: () => collection.onChange(-collection.quantity),
      };
    }
    return null;
  }

  function controls(row: Row): ReactNode {
    if (row.out) {
      return (
        <Button kind="action" className={styles.back} aria-label={`Put back in ${row.name}`} onClick={() => setAmount(row, row.amount)}>
          Put back
        </Button>
      );
    }
    const own = fromPage(row);
    const amount = own?.amount ?? row.amount;
    const set = own?.set ?? ((next: number) => setAmount(row, next));
    const remove = own?.remove ?? (() => takeOut(row));
    const tier = row.kind === "drawer";
    const counts = countsCopies(row);
    return (
      <span className={styles.controls}>
        {tier || counts ? (
          <Stepper value={amount} tier={tier} where={row.name} onChange={set} />
        ) : null}
        {counts ? null : (
          <Button kind="icon" className={`is-danger ${styles.remove}`} aria-label={`Remove from ${row.name}`} title="Remove" onClick={remove}>
            <TrashIcon size={16} />
          </Button>
        )}
      </span>
    );
  }

  const listed = (rows ?? []).filter((row) => !(row.kind === "deck" && row.id === inDeck));
  const inDrawer = listed.some((row) => row.kind === "drawer" && !row.out);

  return (
    <>
      {error ? <ErrorNotice message={error} /> : null}
      {SECTIONS.map(({ kind, title, manage, none }) => {
        const all = listed.filter((row) => row.kind === kind);
        const folds = all.length > FOLD_OVER;
        const here =
          folds && !whole[kind]
            ? [...all]
                .sort((a, b) => Number(Boolean(fromPage(b))) - Number(Boolean(fromPage(a))) || b.changed - a.changed)
                .slice(0, FOLDED)
            : all;
        return (
          <section key={kind} className={styles.section} aria-label={title}>
            <header className={styles.head}>
              <h3>
                {kind === "deck" && inDeck ? "Other decks" : title}
                {folds ? <span>{all.length}</span> : null}
              </h3>
              <Link to={manage} className={`btn-menu ${styles.manage}`} onClick={onLeave} aria-label={`Manage ${title.toLowerCase()}`}>
                Manage →
              </Link>
            </header>
            {here.map((row) => (
              <div key={row.key} className={styles.row} data-out={row.out ? "" : undefined}>
                <span className={styles.name}>
                  {row.kind === "deck" ? (
                    <Link to={`/deck/${row.id}`} onClick={onLeave}>{row.name}</Link>
                  ) : (
                    row.name
                  )}
                  {row.kind === "deck" ? <small>{BOARD_NAME[row.board]}</small> : null}
                </span>
                {controls(row)}
              </div>
            ))}
            {folds ? (
              <Button
                kind="menu"
                className={styles.more}
                aria-expanded={Boolean(whole[kind])}
                aria-label={`${whole[kind] ? "Show fewer" : "Show all"} ${title.toLowerCase()}`}
                onClick={() => setWhole({ ...whole, [kind]: !whole[kind] })}
              >
                {whole[kind] ? "Show fewer" : `Show all ${all.length}`}
              </Button>
            ) : null}
            {here.length ? null : (
              <p className={styles.quiet}>{!rows ? "Loading…" : kind === "deck" && inDeck ? "Not in another deck." : none}</p>
            )}
            {kind === "drawer" && (inDrawer || useful.length > 0) ? (
              <>
                <Button kind="menu" className={styles.useful} aria-expanded={usefulOpen} onClick={() => setUsefulOpen(!usefulOpen)}>
                  <span>Useful in: {usefulInSummary(useful)}</span>
                  {usefulOpen ? <UpIcon size={16} /> : <DownIcon size={16} />}
                </Button>
                {usefulOpen ? <UsefulInPicker oracleId={oracle} scryfallCard={card} value={useful} onChange={setUseful} /> : null}
              </>
            ) : null}
          </section>
        );
      })}
      <Button kind="action" className={styles.add} onClick={() => setAsking(true)}>
        <PlusIcon size={16} /> Add to another place
      </Button>
      {asking ? <TargetPrompt userId={userId} card={card} last={null} onPick={addTo} onClose={() => setAsking(false)} /> : null}
    </>
  );
}
