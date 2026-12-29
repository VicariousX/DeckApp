import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";
import {
  addCardFromElsewhere,
  createDeck,
  listMyDecks,
} from "../../services/deckService";
import { listMembershipsForCard, type MembershipMeasure } from "../../services/membershipService";
import { MembershipList } from "../MembershipList";
import type { Deck, DeckBoard, DeckTag } from "../../types/deck";
import type { CardInspectorDeckControls } from "./types";
import styles from "../CardInspectorModal.module.css";

const BOARD_ORDER: DeckBoard[] = ["main", "side", "maybe", "commander"];
const BOARD_LABEL: Record<DeckBoard, string> = {
  main: "Main",
  side: "Side",
  maybe: "Maybe",
  commander: "Cmd",
};

function boardForNewCard(typeLine: string): DeckBoard {
  const type = typeLine.toLowerCase();
  const legendary = type.includes("legendary");
  if (legendary && (type.includes("creature") || type.includes("planeswalker"))) return "commander";
  return "main";
}

function boardName(board: DeckBoard) {
  if (board === "commander") return "the command zone";
  if (board === "main") return "the main deck";
  return `${BOARD_LABEL[board].toLowerCase()}board`;
}

function DeckTagRows({
  tags,
  assigned,
  isOwner,
  onToggle,
}: {
  tags: DeckTag[];
  assigned: Set<string>;
  isOwner: boolean;
  onToggle: (tag: DeckTag) => void;
}) {
  const nodes = useRef(new Map<string, HTMLButtonElement>());
  const pendingRects = useRef<Map<string, DOMRect> | null>(null);
  const [exitingId, setExitingId] = useState<string | null>(null);
  const [arrivingId, setArrivingId] = useState<string | null>(null);
  const busy = useRef(false);

  useLayoutEffect(() => {
    const firsts = pendingRects.current;
    if (!firsts) return;
    pendingRects.current = null;
    for (const [id, first] of firsts) {
      const node = nodes.current.get(id);
      if (!node) continue;
      const last = node.getBoundingClientRect();
      const dx = first.left - last.left;
      const dy = first.top - last.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      node.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)` },
          { transform: "translate(0, 0)" },
        ],
        { duration: 360, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      );
    }
  }, [assigned]);

  function handleToggle(tag: DeckTag) {
    if (!isOwner || busy.current) return;
    busy.current = true;
    setExitingId(tag.id);
    window.setTimeout(() => {
      const rects = new Map<string, DOMRect>();
      for (const [id, node] of nodes.current) {
        if (id === tag.id) continue;
        rects.set(id, node.getBoundingClientRect());
      }
      pendingRects.current = rects;
      onToggle(tag);
      setExitingId(null);
      setArrivingId(tag.id);
      window.setTimeout(() => {
        setArrivingId((cur) => (cur === tag.id ? null : cur));
        busy.current = false;
      }, 280);
    }, 280);
  }

  const activeTags = tags.filter((t) => assigned.has(t.id));
  const availableTags = tags.filter((t) => !assigned.has(t.id));

  function chip(tag: DeckTag, on: boolean) {
    return (
      <button
        key={tag.id}
        type="button"
        ref={(n) => {
          if (n) nodes.current.set(tag.id, n);
          else nodes.current.delete(tag.id);
        }}
        className={`${styles.tagChip}${on ? ` ${styles.tagChipOn}` : ""}${
          exitingId === tag.id ? ` ${styles.tagChipExit}` : ""
        }${arrivingId === tag.id ? ` ${styles.tagChipEnter}` : ""}`}
        disabled={!isOwner}
        style={
          on
            ? { borderColor: tag.color, background: `${tag.color}33` }
            : undefined
        }
        onClick={() => handleToggle(tag)}
      >
        <span className={styles.tagLabel}>{tag.name}</span>
      </button>
    );
  }

  return (
    <div className={styles.tagLane}>
      <span className={styles.extraLabel}>Tags</span>
      <div className={styles.tagList}>
        {activeTags.length === 0 && <span className={styles.tagEmpty}>None</span>}
        {activeTags.map((t) => chip(t, true))}
        {availableTags.map((t) => chip(t, false))}
      </div>
    </div>
  );
}

function AddToDeckPanel({
  scryfallId,
  oracleId,
  name,
  typeLine,
  excludeId,
}: {
  scryfallId: string;
  oracleId?: string;
  name: string;
  typeLine?: string;
  excludeId?: string;
}) {
  const { user } = useAuth();
  const [decks, setDecks] = useState<Deck[] | null>(null);
  const [memberships, setMemberships] = useState<MembershipMeasure[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [counted, setCounted] = useState(false);
  const [query, setQuery] = useState("");
  const [listOpen, setListOpen] = useState(false);
  const secondary = Boolean(excludeId);
  const [open, setOpen] = useState(!secondary);

  useEffect(() => {
    if (!user) return;
    void listMyDecks(user.id).then(({ decks: list }) => setDecks(list ?? []));
    const oracle = oracleId || scryfallId;
    void listMembershipsForCard(user.id, {
      oracleId: oracle,
      scryfallId,
      name,
    }).then((rows) => {
      setMemberships(rows);
      setCounted(true);
    });
  }, [user, oracleId, scryfallId, name]);

  async function add(deckId: string) {
    const board = boardForNewCard(typeLine || "");
    const deck = (decks ?? []).find((item) => item.id === deckId);
    setBusy(true);
    const { card, error } = await addCardFromElsewhere(deckId, {
      oracle_id: oracleId || scryfallId,
      scryfall_id: scryfallId,
      name,
      type_line: typeLine || "",
      quantity: 1,
      board,
    });
    setBusy(false);
    setStatus(error ?? `Added to ${boardName(board)}`);
    if (error || !card || !deck) return;
    setMemberships((prev) => [
      ...prev.filter((item) => !(item.kind === "deck" && item.groupId === deckId)),
      {
        kind: "deck",
        groupId: deckId,
        groupName: deck.name,
        measure: card.quantity,
        label: `×${card.quantity}`,
        board,
      },
    ]);
  }

  async function createNamed(title: string) {
    if (!user || busy) return;
    const deckTitle = title.trim();
    if (!deckTitle) return;
    const board = boardForNewCard(typeLine || "");
    setBusy(true);
    const { deck, error } = await createDeck(user.id, { name: deckTitle, format: "commander" });
    if (error || !deck) {
      setBusy(false);
      setStatus(error ?? "Could not create deck.");
      return;
    }
    const added = await addCardFromElsewhere(deck.id, {
      oracle_id: oracleId || scryfallId,
      scryfall_id: scryfallId,
      name,
      type_line: typeLine || "",
      quantity: 1,
      board,
    });
    setBusy(false);
    setQuery("");
    setStatus(added.error ?? `Created ${deck.name} and added this card to ${boardName(board)}`);
    if (added.error || !added.card) return;
    setDecks((prev) => [...(prev ?? []), deck]);
    setMemberships((prev) => [
      ...prev,
      {
        kind: "deck",
        groupId: deck.id,
        groupName: deck.name,
        measure: added.card?.quantity ?? 1,
        label: `×${added.card?.quantity ?? 1}`,
        board,
      },
    ]);
  }

  if (!user) {
    return <p className={styles.muted}>Sign in to add this card to a deck.</p>;
  }

  const deckMemberships = memberships.filter((m) => m.kind === "deck");
  const already = new Set(deckMemberships.map((m) => m.groupId));
  const choices = (decks ?? []).filter((d) => d.id !== excludeId && !already.has(d.id));
  const q = query.trim().toLowerCase();
  const visible = (q ? choices.filter((d) => d.name.toLowerCase().includes(q)) : choices).slice(0, 8);
  const countLabel = !counted
    ? "…"
    : deckMemberships.length === 0
      ? "None"
      : String(deckMemberships.length);

  const body = (
    <>
      <MembershipList
        memberships={deckMemberships}
        emptyText="Not in another deck."
        className={styles.addDeckList}
        itemClassName={styles.memberLine}
        nameClassName=""
        measureClassName={styles.muted}
        emptyClassName={styles.muted}
      />
      <div className={styles.deckSuggest}>
        <input
          className={styles.tagCreateInput}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setListOpen(true);
          }}
          onFocus={() => setListOpen(true)}
          onBlur={() => setListOpen(false)}
          placeholder="Add to a deck"
          maxLength={80}
          aria-label="Add to a deck"
          aria-expanded={listOpen}
        />
        {listOpen && (
          <div className={styles.deckSuggestList} onMouseDown={(e) => e.preventDefault()}>
            {visible.map((d) => (
              <button
                key={d.id}
                type="button"
                className={`btn-menu ${styles.memberRow}`}
                disabled={busy}
                onClick={() => {
                  setListOpen(false);
                  setQuery("");
                  void add(d.id);
                }}
              >
                {d.name}
              </button>
            ))}
            {q && visible.length === 0 && (
              <button
                type="button"
                className={`btn-menu ${styles.memberRow}`}
                disabled={busy}
                onClick={() => {
                  setListOpen(false);
                  void createNamed(query.trim());
                }}
              >
                Create {query.trim()}
              </button>
            )}
            {!q && choices.length === 0 && <p className={styles.muted}>No other decks.</p>}
            {!q && choices.length > visible.length && (
              <p className={styles.muted}>Type to narrow {choices.length} decks.</p>
            )}
          </div>
        )}
      </div>
      {status && <p className={styles.muted}>{status}</p>}
      {!decks && <p className={styles.muted}>Loading decks…</p>}
    </>
  );

  if (!secondary) {
    return (
      <div className={styles.deckFill}>
        <p className={styles.extraLabel}>Add {name} to a deck</p>
        {body}
      </div>
    );
  }

  return (
    <div className={styles.otherDecks}>
      <button
        type="button"
        className={`btn-menu ${styles.disclose}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>Other decks</span>
        <span className={styles.discloseMark}>{open ? "Hide" : countLabel}</span>
      </button>
      {open && body}
    </div>
  );
}

export function DeckTab({
  deck,
  scryfallId,
  oracleId,
  name,
  typeLine,
  onRemove,
}: {
  deck?: CardInspectorDeckControls;
  scryfallId: string;
  oracleId?: string;
  name: string;
  typeLine?: string;
  onRemove: () => void;
}) {
  const [newTagName, setNewTagName] = useState("");
  const [tagBusy, setTagBusy] = useState(false);
  const [addingTag, setAddingTag] = useState(false);
  const assigned = new Set(deck?.card.tag_ids ?? []);

  if (!deck) {
    return (
      <AddToDeckPanel
        scryfallId={scryfallId}
        oracleId={oracleId}
        name={name}
        typeLine={typeLine}
      />
    );
  }

  return (
    <div className={styles.deckFill}>
      <div className={styles.controlStrip}>
        <div
          className={styles.boardSlide}
          role="group"
          aria-label="Board"
          style={{ ["--i" as string]: Math.max(0, BOARD_ORDER.indexOf(deck.card.board)) }}
        >
          <span className={styles.boardThumb} aria-hidden />
          {BOARD_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              className={deck.card.board === id ? styles.boardOptOn : styles.boardOpt}
              disabled={!deck.isOwner}
              aria-pressed={deck.card.board === id}
              onClick={() => deck.onBoard(id)}
            >
              {BOARD_LABEL[id]}
            </button>
          ))}
        </div>
        <div className={styles.qtyControls}>
          <button
            type="button"
            className={styles.qtyBtn}
            disabled={!deck.isOwner}
            aria-label="Decrease quantity"
            onClick={() => deck.onQty(-1)}
          >
            −
          </button>
          <span className={styles.qtyValue}>{deck.card.quantity}</span>
          <button
            type="button"
            className={styles.qtyBtn}
            disabled={!deck.isOwner}
            aria-label="Increase quantity"
            onClick={() => deck.onQty(1)}
          >
            +
          </button>
        </div>
      </div>
      <div className={styles.tagLane}>
        <DeckTagRows
          tags={deck.tags}
          assigned={assigned}
          isOwner={deck.isOwner}
          onToggle={deck.onToggleTag}
        />
        {deck.isOwner && deck.onCreateTag && (
          addingTag ? (
            <form
              className={styles.tagCreate}
              onKeyDown={(e) => {
                if (e.key !== "Escape") return;
                setNewTagName("");
                setAddingTag(false);
              }}
              onSubmit={(e) => {
                e.preventDefault();
                const next = newTagName.trim();
                if (!next || tagBusy) return;
                setTagBusy(true);
                void Promise.resolve(deck.onCreateTag!(next)).finally(() => {
                  setNewTagName("");
                  setTagBusy(false);
                  setAddingTag(false);
                });
              }}
            >
              <input
                className={styles.tagCreateInput}
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="New tag"
                maxLength={32}
                aria-label="New deck tag"
                autoFocus
              />
              <button type="submit" className={styles.tagCreateBtn} disabled={tagBusy || !newTagName.trim()}>
                Add
              </button>
            </form>
          ) : (
            <button type="button" className={styles.tagAdd} onClick={() => setAddingTag(true)}>
              + Tag
            </button>
          )
        )}
      </div>
      <AddToDeckPanel
        scryfallId={scryfallId}
        oracleId={oracleId}
        name={name}
        typeLine={typeLine}
        excludeId={deck.deckId}
      />
      {deck.isOwner && (
        <button type="button" className={styles.quietRemove} onClick={onRemove}>
          Remove from this deck
        </button>
      )}
    </div>
  );
}
