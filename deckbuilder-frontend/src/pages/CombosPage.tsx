import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import { useAuth } from "../auth/AuthProvider";
import { fetchNamedCard } from "../lib/scryfallApi";
import { useCardNames } from "../hooks/useCardNames";
import { useSynergyData } from "../hooks/useSynergyData";
import { SynergyMap } from "../components/SynergyMap";
import type { SynergyCard } from "../lib/synergy/engine";
import {
  comboCardFrom,
  isLinked,
  linksForNewCard,
  newColumn,
  pairingCount,
  pruneLinks,
  removeCard,
  resolvedLinks,
  toggleLink,
  type ComboCard,
  type ComboColumn,
  type ComboLock,
} from "../lib/combos";
import { LinkWorkspace } from "../components/web/LinkWorkspace";
import type { WebFocus } from "../lib/web/view";
import { LinkMaker } from "../components/LinkMaker";
import { addToDraft, applyDraft, draftOf, kindOf, newDraft, type LinkDraft } from "../lib/links";
import { comboStore, useCombos } from "../services/comboStore";
import { CardEnlargeOverlay } from "../components/CardImage";
import { CardInspectorModal } from "../components/CardInspectorModal";
import { CardTileField } from "../components/CardTile";
import { CardSizeSlider, useCardSize } from "../components/CardSizeSlider";
import { registerSettings } from "../components/SettingsDrawer";
import {
  CardContextMenu,
  initialTabFromJump,
  type ModalJump,
} from "../components/CardContextMenu";
import { ConfirmDialog } from "../components/ConfirmDialog";
import transitions from "../styles/pageTransitions.module.css";
import styles from "./CombosPage.module.css";

const VIEWS = [
  { id: "web", label: "Web", hint: "Every combo and synergy you have saved, and the cards that join them." },
  { id: "lock", label: "One of each", hint: "One card from every column. Turn a column to swap its card." },
  { id: "map", label: "Synergy map", hint: "How this combo’s cards work together, by the mechanics they share." },
] as const;
type ViewMode = (typeof VIEWS)[number]["id"];


function ColumnAdd({
  busy,
  onAdd,
}: {
  busy: boolean;
  onAdd: (name: string) => void;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const names = useCardNames(q);

  return (
    <div className={styles.addWrap}>
      <input
        className={styles.addInput}
        value={q}
        placeholder="Add card…"
        autoComplete="off"
        disabled={busy}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 160)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && q.trim()) {
            e.preventDefault();
            onAdd(q.trim());
            setQ("");
            setOpen(false);
          }
        }}
      />
      {open && names.length > 0 && (
        <ul className={styles.suggest}>
          {names.map((n) => (
            <li key={n}>
              <button
                type="button" className="btn-menu"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onAdd(n);
                  setQ("");
                  setOpen(false);
                }}
              >
                {n}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Column({
  column,
  dimmed,
  onFace,
  onAdd,
  onRemoveCard,
  onRename,
  onRemoveColumn,
  onContext,
  onOpen,
  busy,
}: {
  column: ComboColumn;
  dimmed?: boolean;
  onFace: (face: number) => void;
  onAdd: (name: string) => void;
  onRemoveCard: (id: string) => void;
  onRename: (label: string) => void;
  onRemoveColumn: () => void;
  onContext: (e: ReactMouseEvent, card: ComboCard) => void;
  onOpen: (card: ComboCard) => void;
  busy: boolean;
}) {
  const cards = column.cards;
  const face = cards.length === 0 ? 0 : ((column.face % cards.length) + cards.length) % cards.length;
  const current = cards[face];
  const prev = cards.length > 1 ? cards[(face - 1 + cards.length) % cards.length] : null;
  const next = cards.length > 1 ? cards[(face + 1) % cards.length] : null;
  const drag = useRef<{ y: number; startFace: number; moved: boolean } | null>(null);
  const [offset, setOffset] = useState(0);
  const [animating, setAnimating] = useState(false);

  function cycle(dir: number) {
    if (cards.length < 2) return;
    setAnimating(true);
    setOffset(dir * -40);
    window.setTimeout(() => {
      onFace((face + dir + cards.length) % cards.length);
      setOffset(0);
      setAnimating(false);
    }, 140);
  }

  function onPointerDown(e: ReactPointerEvent) {
    if (cards.length < 2) return;
    drag.current = { y: e.clientY, startFace: face, moved: false };
  }
  function onPointerMove(e: ReactPointerEvent) {
    if (!drag.current) return;
    const dy = e.clientY - drag.current.y;
    if (!drag.current.moved) {
      if (Math.abs(dy) <= 6) return;
      // Capturing on press would send the click to the tumbler, and the card could not be opened.
      drag.current.moved = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    setOffset(dy);
  }
  function onPointerUp() {
    if (!drag.current) return;
    const dy = offset;
    drag.current = null;
    if (Math.abs(dy) > 36) {
      cycle(dy > 0 ? -1 : 1);
    } else {
      setOffset(0);
    }
  }
  function onWheel(e: ReactWheelEvent) {
    if (cards.length < 2) return;
    e.preventDefault();
    cycle(e.deltaY > 0 ? 1 : -1);
  }

  return (
    <div className={`${styles.column} ${dimmed ? styles.columnDim : ""}`}>
      <div className={styles.columnHead}>
        <input
          className={styles.columnLabel}
          value={column.label}
          placeholder="Role"
          aria-label="What these cards do"
          onChange={(e) => onRename(e.target.value)}
        />
        <button type="button" className={`btn-icon ${styles.textBtn}`} onClick={onRemoveColumn} aria-label="Remove column">
          ×
        </button>
      </div>

      <div
        className={styles.tumbler}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") { e.preventDefault(); cycle(-1); }
          if (e.key === "ArrowDown") { e.preventDefault(); cycle(1); }
        }}
        style={{ touchAction: "none" }}
      >
        {prev && (
          <button type="button" className={`${styles.peek} ${styles.peekTop}`} onClick={() => cycle(-1)} disabled={cards.length < 2} aria-label="Previous">
            {prev.image ? <img src={prev.image} alt="" /> : <span>{prev.name.slice(0, 1)}</span>}
          </button>
        )}
        <div className={styles.window} style={{ transform: `translateY(${offset}px)`, transition: animating ? "transform 140ms ease-out" : "none" }}>
          {current ? (
            <button type="button" className={styles.faceBtn} onClick={() => onOpen(current)} onContextMenu={(e) => onContext(e, current)}>
              {current.image ? <img src={current.image} alt={current.name} /> : <span className={styles.faceName}>{current.name}</span>}
            </button>
          ) : (
            <div className={styles.emptyFace}>+</div>
          )}
        </div>
        {next && (
          <button type="button" className={`${styles.peek} ${styles.peekBot}`} onClick={() => cycle(1)} disabled={cards.length < 2} aria-label="Next">
            {next.image ? <img src={next.image} alt="" /> : <span>{next.name.slice(0, 1)}</span>}
          </button>
        )}
      </div>

      {current && (
        <div className={styles.faceRow}>
          <span className={styles.faceCaption} title={current.name}>{current.name}</span>
          <button type="button" className={`btn-action is-danger ${styles.textBtn}`} onClick={() => onRemoveCard(current.id)} aria-label={`Remove ${current.name}`}>
            Remove
          </button>
        </div>
      )}

      {cards.length > 1 && (
        <div className={styles.columnStrip}>
          {cards.map((c, i) => (
            <button
              key={c.id}
              type="button"
              className={`${styles.stripBtn} ${i === face ? styles.stripOn : ""}`}
              onClick={() => onFace(i)}
              title={c.name}
            >
              {c.image ? <img src={c.image} alt="" /> : <span>{c.name.slice(0, 1)}</span>}
            </button>
          ))}
        </div>
      )}

      <ColumnAdd busy={busy} onAdd={onAdd} />
    </div>
  );
}

function ComboSynergyBody({
  combo,
  onSelect,
}: {
  combo: ComboLock;
  onSelect?: (oracleId: string) => void;
}) {
  const pieces = useMemo(() => {
    const byOracle = new Map(combo.columns.flatMap((col) => col.cards).map((card) => [card.oracle_id, card]));
    return [...byOracle.values()];
  }, [combo]);
  const { text, keywords, marks } = useSynergyData(pieces);
  const cards: SynergyCard[] = useMemo(
    () =>
      pieces.map((card) => ({
        key: card.oracle_id,
        name: card.name,
        oracle: text[card.name.toLowerCase()] ?? "",
        keywords: keywords[card.name.toLowerCase()],
        image: card.image,
      })),
    [pieces, text, keywords]
  );
  const extra = resolvedLinks(combo).map((l) => ({
    a: l.a,
    b: l.b,
  }));
  return <SynergyMap cards={cards} community={marks} extraEdges={extra} onSelect={onSelect} />;
}

export function CombosPage() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const store = comboStore(userId);
  const { combos, loaded, unsaved, error: syncError } = useCombos(userId);
  const [pickedId, setActiveId] = useState<string | null>(null);
  const [view, setView] = useState<ViewMode>("web");
  const [focus, setFocus] = useState<WebFocus>(null);
  const [draft, setDraft] = useState<LinkDraft | null>(null);
  const cardSize = useCardSize("combos");
  useEffect(() => {
    return registerSettings((pathname) => {
      if (pathname !== "/combos") return null;
      return { title: "Combos", content: <CardSizeSlider sizeKey="combos" /> };
    });
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [modalCard, setModalCard] = useState<ComboCard | null>(null);
  const [modalJump, setModalJump] = useState<ModalJump>("info");
  const [enhance, setEnhance] = useState<ComboCard | null>(null);
  const [ctx, setCtx] = useState<{ x: number; y: number; card: ComboCard; columnId: string } | null>(null);

  useEffect(() => {
    store.refresh();
  }, [store]);

  const active = combos.find((c) => c.id === pickedId) ?? combos[0] ?? null;
  const activeId = active?.id ?? null;

  function patchActive(fn: (c: ComboLock) => ComboLock) {
    if (activeId) store.update(activeId, fn);
  }

  const pairs = active ? pairingCount(active) : 0;

  async function addCard(colId: string, name: string) {
    if (!activeId) return;
    const comboId = activeId;
    setBusy(true);
    setError(null);
    const { card, error: err } = await fetchNamedCard(name);
    setBusy(false);
    if (err || !card) {
      setError(err ?? "Card not found.");
      return;
    }
    const next = comboCardFrom(card);
    store.update(comboId, (c) => {
      const col = c.columns.find((x) => x.id === colId);
      if (!col) return c;
      if (col.cards.some((x) => x.oracle_id === next.oracle_id)) return c;
      return {
        ...c,
        columns: c.columns.map((x) =>
          x.id === colId ? { ...x, cards: [...x.cards, next] } : x
        ),
        links: linksForNewCard(c, next.oracle_id, colId),
      };
    });
  }

  const known = useMemo(() => [...new Map(combos.flatMap((combo) => combo.columns).flatMap((column) => column.cards).map((card) => [card.oracle_id, card])).values()], [combos]);

  function openCard(card: ComboCard) {
    setModalJump("info");
    setModalCard(card);
  }

  function saveDraft() {
    if (!draft) return;
    const current = combos.find((c) => c.id === draft.editing);
    const made = applyDraft(draft, current);
    if (current) store.update(current.id, (now) => applyDraft(draft, now));
    else store.add(made);
    setActiveId(made.id);
    setFocus({ link: made.id });
    setDraft(null);
  }

  const maker = draft && (
    <LinkMaker
      draft={draft}
      onChange={(change) => setDraft((now) => now && change(now))}
      onSave={saveDraft}
      onClose={() => setDraft(null)}
      hint={view === "web" && combos.length > 0 ? "Tap cards or type a name" : undefined}
      nearby={view === "web" ? known : undefined}
    />
  );
  const trouble = syncError && (
    <p className={styles.error} role="status">
      {unsaved
        ? "Your changes are kept in this browser, but have not reached your account."
        : "Your combos could not be loaded from your account. This is the copy in this browser."}{" "}
      <button type="button" className={`btn-action ${styles.textBtn}`} onClick={store.refresh}>
        Try again
      </button>
    </p>
  );
  const nothing = !combos.length && (loaded || !syncError) && (
    <p className={styles.muted}>
      {loaded ? "No combos yet. Make a link between two or more cards to start." : "Loading your combos…"}
    </p>
  );

  return (
    <div className={`${styles.page} ${view === "web" ? styles.wide : ""} ${transitions.page}`} style={{ ["--combo-card" as string]: `${cardSize}px` }}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Combos</h1>
          <p className={styles.subtitle}>
            {VIEWS.find((v) => v.id === view)?.hint}
          </p>
        </div>
        <div className={styles.headTools}>
          <div className={styles.viewToggle} role="group" aria-label="View">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={view === v.id}
                className={view === v.id ? styles.viewBtnActive : styles.viewBtn}
                onClick={() => setView(v.id)}
              >
                {v.label}
              </button>
            ))}
          </div>
          <button type="button" className={styles.primaryBtn} onClick={() => setDraft(newDraft())}>New link</button>
        </div>
      </header>

      {view === "web" ? (
        <div className={draft ? styles.webMaking : undefined}>
          <div className={styles.webStage}>
            {trouble}
            {nothing}
            {combos.length > 0 && (
              <LinkWorkspace
                id={`all.${userId ?? "local"}`}
                combos={combos}
                focus={focus}
                onFocus={setFocus}
                draft={draft}
                onChange={(change) => setDraft((now) => now && change(now))}
                onStart={(cards) => setDraft((now) => (now ? cards.reduce(addToDraft, now) : newDraft(cards)))}
                onEdit={(id) => {
                  const combo = combos.find((item) => item.id === id);
                  if (combo) setDraft(draftOf(combo));
                }}
                onUpdate={(id, change) => store.update(id, change)}
                onDelete={(id) => store.remove(id)}
                onOpen={openCard}
              />
            )}
          </div>
          {maker}
        </div>
      ) : (
      <div className={`${styles.layout}${draft ? ` ${styles.making}` : ""}`}>
        <aside className={styles.sidebar}>
          <ul className={styles.comboList}>
            {combos.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className={`btn-menu ${c.id === activeId ? styles.comboItemActive : styles.comboItem}`}
                  onClick={() => setActiveId(c.id)}
                >
                  <span>{c.name}</span>
                  <small>{kindOf(c) === "combo" ? "Combo" : "Synergy"} · {c.columns.reduce((n, col) => n + col.cards.length, 0)} cards</small>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className={styles.stage}>
          {trouble}
          {nothing}
          {active && (
            <>
              <div className={styles.comboHead}>
                <input
                  className={styles.comboName}
                  value={active.name}
                  onChange={(e) => patchActive((c) => ({ ...c, name: e.target.value }))}
                />
                <span className={styles.pairings}>
                  {pairs} pairing{pairs === 1 ? "" : "s"}
                </span>
                <button type="button" className={`btn-action ${styles.textBtn}`} onClick={() => setDraft(draftOf(active))}>
                  Edit
                </button>
                <button type="button" className={`btn-action is-danger ${styles.textBtn}`} onClick={() => setDeleteId(active.id)}>
                  Delete
                </button>
              </div>

              {view === "lock" && (
                <CardTileField>
                  <div className={styles.lock}>
                    {active.columns.map((col) => {
                      const faceCard = col.cards[col.cards.length ? ((col.face % col.cards.length) + col.cards.length) % col.cards.length : 0];
                      const dimmed = Boolean(
                        faceCard &&
                          active.columns.some((other) => {
                            if (other.id === col.id) return false;
                            const o = other.cards[other.cards.length ? ((other.face % other.cards.length) + other.cards.length) % other.cards.length : 0];
                            return o && !isLinked(active, faceCard.oracle_id, o.oracle_id);
                          })
                      );
                      return (
                        <Column
                          key={col.id}
                          column={col}
                          dimmed={dimmed}
                          busy={busy}
                          onFace={(face) =>
                            patchActive((c) => ({
                              ...c,
                              columns: c.columns.map((x) => (x.id === col.id ? { ...x, face } : x)),
                            }))
                          }
                          onAdd={(name) => void addCard(col.id, name)}
                          onRemoveCard={(id) =>
                            patchActive((c) => removeCard(c, col.id, id))
                          }
                          onRename={(label) =>
                            patchActive((c) => ({
                              ...c,
                              columns: c.columns.map((x) => (x.id === col.id ? { ...x, label } : x)),
                            }))
                          }
                          onRemoveColumn={() =>
                            patchActive((c) =>
                              pruneLinks({
                                ...c,
                                columns: c.columns.filter((x) => x.id !== col.id),
                              })
                            )
                          }
                          onContext={(e, card) => {
                            e.preventDefault();
                            setCtx({ x: e.clientX, y: e.clientY, card, columnId: col.id });
                          }}
                          onOpen={openCard}
                        />
                      );
                    })}
                    <button
                      type="button"
                      className={styles.addColumn}
                      onClick={() =>
                        patchActive((c) => ({
                          ...c,
                          columns: [...c.columns, newColumn()],
                        }))
                      }
                    >
                      + Column
                    </button>
                  </div>
                </CardTileField>
              )}

              {view === "map" && <ComboSynergyBody combo={active} onSelect={(id) => {
                const card = active.columns.flatMap((c) => c.cards).find((x) => x.oracle_id === id);
                if (card) openCard(card);
              }} />}
            </>
          )}
          {error && <p className={styles.error}>{error}</p>}
        </section>
        {maker}
      </div>
      )}

      {ctx && (
        <CardContextMenu
          x={ctx.x}
          y={ctx.y}
          target={{
            name: ctx.card.name,
            scryfallId: ctx.card.scryfall_id,
            oracleId: ctx.card.oracle_id,
            imageUrl: ctx.card.image,
            typeLine: ctx.card.type_line,
          }}
          onClose={() => setCtx(null)}
          onRemove={() => patchActive((c) => removeCard(c, ctx.columnId, ctx.card.id))}
          onEnhance={() => {
            setEnhance(ctx.card);
            setCtx(null);
          }}
          onOpenModal={(jump: ModalJump) => {
            setModalJump(jump);
            setModalCard(ctx.card);
            setCtx(null);
          }}
          linkChoices={
            active
              ? active.columns
                  .filter((col) => !col.cards.some((c) => c.oracle_id === ctx.card.oracle_id))
                  .flatMap((col) =>
                    col.cards.map((c) => ({
                      id: c.oracle_id,
                      name: `${c.name}${col.label ? ` · ${col.label}` : ""}`,
                      on: isLinked(active, ctx.card.oracle_id, c.oracle_id),
                      onToggle: () =>
                        patchActive((combo) => toggleLink(combo, ctx.card.oracle_id, c.oracle_id)),
                    }))
                  )
              : []
          }
        />
      )}

      {modalCard && (
        <CardInspectorModal
          scryfallId={modalCard.scryfall_id}
          name={modalCard.name}
          imageUrl={modalCard.image}
          initialTab={initialTabFromJump(modalJump)}
          onClose={() => setModalCard(null)}
        />
      )}

      {enhance && (
        <CardEnlargeOverlay
          frontSrc={enhance.image || ""}
          frontName={enhance.name}
          onClose={() => setEnhance(null)}
        />
      )}

      {deleteId && (
        <ConfirmDialog
          title="Delete combo?"
          message="This cannot be undone."
          onConfirm={() => {
            store.remove(deleteId);
            setDeleteId(null);
          }}
          onCancel={() => setDeleteId(null)}
        />
      )}
    </div>
  );
}
