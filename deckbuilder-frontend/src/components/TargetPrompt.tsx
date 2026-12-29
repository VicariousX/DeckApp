import { useEffect, useRef, useState, type FormEvent } from "react";
import { useIsMobile } from "../hooks/useIsMobile";
import { listTargets, targetKey, type AddTarget, type TargetKind, type TargetOption } from "../services/addTarget";
import { createCollection } from "../services/collectionService";
import { createDeck } from "../services/deckService";
import { createDrawer } from "../services/drawerService";
import type { ScryfallCard } from "../types/scryfallCard";
import { getFaceImage } from "../utils/scryfall";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { ErrorNotice } from "./ErrorNotice";
import { Modal } from "./Modal";
import { LockIcon, PlusIcon, SearchIcon, UnlockIcon } from "./ToolIcons";
import styles from "./TargetPrompt.module.css";

const KINDS: { kind: TargetKind; one: string; many: string }[] = [
  { kind: "deck", one: "Deck", many: "decks" },
  { kind: "drawer", one: "Drawer", many: "drawers" },
  { kind: "collection", one: "Collection", many: "collections" },
];
const RECENT = 3;

/** The last lists read, so the prompt opens filled in while it reads them again. */
let known: { userId: string; options: TargetOption[] } | null = null;

type Props = {
  userId: string;
  card: ScryfallCard;
  last: AddTarget | null;
  onPick: (target: AddTarget, lock: boolean) => void;
  onClose: () => void;
};

/** Where should this card go? Recent groups first, every group behind them, or a new one. */
export function TargetPrompt(props: Props) {
  const isMobile = useIsMobile();
  if (isMobile) {
    return (
      <BottomSheet open onClose={props.onClose} title={`Add ${props.card.name} to`} bodyClassName={styles.sheetBody}>
        <PromptBody {...props} />
      </BottomSheet>
    );
  }
  return (
    <Modal onClose={props.onClose} style={{ padding: 0 }}>
      <PromptBody {...props} heading />
    </Modal>
  );
}

function PromptBody({ userId, card, last, onPick, heading = false }: Props & { heading?: boolean }) {
  const [options, setOptions] = useState<TargetOption[] | null>(() => (known?.userId === userId ? known.options : null));
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [whole, setWhole] = useState<TargetKind | null>(null);
  const [lock, setLock] = useState(false);
  const [board, setBoard] = useState<"main" | "maybe">(last?.board === "maybe" ? "maybe" : "main");
  const [making, setMaking] = useState(false);
  const [newKind, setNewKind] = useState<TargetKind>("deck");
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    let gone = false;
    void listTargets(userId).then((result) => {
      if (gone) return;
      setError(result.error);
      if (result.error && !result.options.length) {
        setOptions((now) => now ?? []);
        return;
      }
      known = { userId, options: result.options };
      setOptions(result.options);
    });
    return () => {
      gone = true;
    };
  }, [userId]);

  const words = query.trim().toLowerCase();
  const pick = (target: AddTarget) =>
    onPick({ kind: target.kind, id: target.id, name: target.name, ...(target.kind === "deck" ? { board } : {}) }, lock);

  async function create(e: FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name || busy) return;
    setBusy(true);
    setError(null);
    const made =
      newKind === "deck"
        ? await createDeck(userId, { name, format: "commander" }).then((r) => ({ row: r.deck, error: r.error }))
        : newKind === "drawer"
          ? await createDrawer(userId, name).then((r) => ({ row: r.drawer, error: r.error }))
          : await createCollection(userId, {
              name,
              ownership: "na",
              print_specific: false,
              quantity_counters: false,
              is_public: false,
              is_default: false,
            }).then((r) => ({ row: r.collection, error: r.error }));
    setBusy(false);
    if (!made.row) setError(made.error ?? "Could not create it.");
    else pick({ kind: newKind, id: made.row.id, name: made.row.name });
  }

  const image = getFaceImage(card, 0);
  return (
    <div
      ref={root}
      className={styles.body}
      tabIndex={-1}
      // The pages underneath turn arrow keys and the wheel into swipes.
      onKeyDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div className={styles.top}>
        {heading ? (
          <h2 className={styles.title}>
            {image ? <img src={image} alt="" /> : null}
            Add {card.name} to
          </h2>
        ) : null}
        <label className={styles.find}>
          <SearchIcon size={18} />
          <input
            type="search"
            value={query}
            autoFocus={heading}
            placeholder="Find any deck, drawer or collection"
            aria-label="Find any deck, drawer or collection"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {error ? <ErrorNotice message={error} /> : null}
      </div>

      <div className={styles.columns}>
        {KINDS.map(({ kind, many }) => {
          const all = (options ?? []).filter((item) => item.kind === kind);
          const found = words ? all.filter((item) => item.name.toLowerCase().includes(words)) : all;
          const open = Boolean(words) || whole === kind;
          const shown = open
            ? [...found].sort((a, b) => a.name.localeCompare(b.name))
            : found.slice(0, RECENT);
          return (
            <section key={kind} className={styles.column} aria-label={many}>
              <header className={styles.columnHead}>
                <h3>{words ? `Matching ${many}` : open ? `All ${many}` : `Recent ${many}`}</h3>
                {!words && all.length > RECENT ? (
                  <Button kind="action" className={styles.all} onClick={() => setWhole(open ? null : kind)}>
                    {open ? "Recent" : `All ${all.length}`}
                  </Button>
                ) : null}
              </header>
              <div className={styles.rows}>
                {shown.map((item) => (
                  <Button
                    key={item.id}
                    kind="menu"
                    className={styles.row}
                    data-selected={last && targetKey(last) === targetKey(item) ? "" : undefined}
                    onClick={() => pick(item)}
                  >
                    <span>{item.name}</span>
                    {item.note ? <small>{item.note}</small> : null}
                  </Button>
                ))}
                {!shown.length ? <p className={styles.none}>{options == null ? "Loading…" : words ? "No match" : "None yet"}</p> : null}
              </div>
              {kind === "deck" && all.length ? (
                <div className={styles.boards} role="group" aria-label="Which part of the deck">
                  {(["main", "maybe"] as const).map((id) => (
                    <Button key={id} kind="choice" aria-pressed={board === id} onClick={() => setBoard(id)}>
                      {id === "main" ? "Main board" : "Maybeboard"}
                    </Button>
                  ))}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>

      <footer className={styles.foot}>
        {making ? (
          <form className={styles.make} onSubmit={(e) => void create(e)}>
            <div className={styles.kinds} role="group" aria-label="What to create">
              {KINDS.map(({ kind, one }) => (
                <Button key={kind} type="button" kind="choice" aria-pressed={newKind === kind} onClick={() => setNewKind(kind)}>
                  {one}
                </Button>
              ))}
            </div>
            <input
              value={newName}
              autoFocus
              maxLength={80}
              placeholder="Name"
              aria-label="Name"
              onChange={(e) => setNewName(e.target.value)}
            />
            <Button type="submit" kind="main" className={styles.footButton} disabled={!newName.trim() || busy}>
              {busy ? "Creating…" : "Create and add"}
            </Button>
          </form>
        ) : (
          <Button
            kind="action"
            className={styles.footButton}
            onClick={() => {
              setNewName(query.trim());
              setMaking(true);
            }}
          >
            <PlusIcon /> New
          </Button>
        )}
        <Button
          kind="action"
          className={`${styles.footButton} ${styles.lock}`}
          aria-pressed={lock}
          title="Every card goes to the group you pick, until you unlock it"
          onClick={() => setLock((on) => !on)}
        >
          {lock ? <LockIcon /> : <UnlockIcon />}
          {lock ? "Locked for this session" : "Keep for this session"}
        </Button>
      </footer>
    </div>
  );
}
