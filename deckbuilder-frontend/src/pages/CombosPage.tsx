import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { useSynergyData } from "../hooks/useSynergyData";
import { SynergyMap } from "../components/SynergyMap";
import type { SynergyCard } from "../lib/synergy/engine";
import {
  isLinked,
  resolvedLinks,
  toggleLink,
  type ComboCard,
  type ComboLock,
} from "../lib/combos";
import { LinkWorkspace } from "../components/web/LinkWorkspace";
import type { WebFocus } from "../lib/web/view";
import { LinkMaker } from "../components/LinkMaker";
import { addToDraft, applyDraft, cardsIn, draftOf, kindOf, newDraft, type LinkDraft } from "../lib/links";
import { comboStore, useCombos } from "../services/comboStore";
import { CardEnlargeOverlay } from "../components/CardImage";
import { CardInspectorModal } from "../components/CardInspectorModal";
import { CombinationLock } from "../components/CombinationLock";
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
  { id: "lock", label: "Combination lock", hint: "Turn a reel to swap its card and see whether they still work together." },
  { id: "map", label: "Synergy map", hint: "How this combo’s cards work together, by the mechanics they share." },
] as const;
type ViewMode = (typeof VIEWS)[number]["id"];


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
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [modalCard, setModalCard] = useState<ComboCard | null>(null);
  const [modalJump, setModalJump] = useState<ModalJump>("info");
  const [enhance, setEnhance] = useState<ComboCard | null>(null);
  const [ctx, setCtx] = useState<{ x: number; y: number; card: ComboCard } | null>(null);

  useEffect(() => {
    store.refresh();
  }, [store]);

  const active = combos.find((c) => c.id === pickedId) ?? combos[0] ?? null;
  const activeId = active?.id ?? null;

  function patchActive(fn: (c: ComboLock) => ComboLock) {
    if (activeId) store.update(activeId, fn);
  }

  const known = useMemo(() => cardsIn(combos), [combos]);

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
      nearby={known}
      nearbyNote="In your links"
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
            {(combos.length > 0 || loaded) && (
              <LinkWorkspace
                id={`all.${userId ?? "local"}`}
                combos={combos}
                edits={{ mine: combos, onPut: (combo) => store.add(combo), onErase: (id) => store.remove(id) }}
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
                onTry={(id) => {
                  setActiveId(id);
                  setView("lock");
                }}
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
                  aria-label="What happens"
                  onChange={(e) => patchActive((c) => ({ ...c, name: e.target.value }))}
                />
                <button type="button" className={`btn-action ${styles.textBtn}`} onClick={() => setDraft(draftOf(active))}>
                  Edit
                </button>
                <button type="button" className={`btn-action is-danger ${styles.textBtn}`} onClick={() => setDeleteId(active.id)}>
                  Delete
                </button>
              </div>

              {view === "lock" && (
                <CombinationLock
                  key={active.id}
                  combo={active}
                  onUpdate={patchActive}
                  onOpen={openCard}
                  onContext={(e, card) => {
                    e.preventDefault();
                    setCtx({ x: e.clientX, y: e.clientY, card });
                  }}
                />
              )}

              {view === "map" && <ComboSynergyBody combo={active} onSelect={(id) => {
                const card = active.columns.flatMap((c) => c.cards).find((x) => x.oracle_id === id);
                if (card) openCard(card);
              }} />}
            </>
          )}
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
