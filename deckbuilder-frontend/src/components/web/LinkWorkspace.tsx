import { useEffect, useMemo, useRef, useState } from "react";
import { useFullScreen } from "../../hooks/useFullScreen";
import { useCatalog } from "../../hooks/useCatalog";
import { useIsMobile } from "../../hooks/useIsMobile";
import { useSynergyData } from "../../hooks/useSynergyData";
import { useWebSpots } from "../../hooks/useWebSpots";
import { toggleLink, type ComboCard, type ComboKind, type ComboLock } from "../../lib/combos";
import { kindOf, toggleInDraft, type LinkDraft } from "../../lib/links";
import type { TakenCard } from "../../hooks/useDeckSuggestions";
import type { FoundCombo } from "../../lib/confirmed";
import type { DeckSuggestions, Suggestion } from "../../lib/suggest";
import { bubblesOf } from "../../lib/web/bubbles";
import { chainOf } from "../../lib/web/chain";
import { drawn, linksMerge, shortName, slotOf, webGraph, wrapName, type WebGraph, type WebLink } from "../../lib/web/graph";
import type { WebFocus } from "../../lib/web/view";
import { ConfirmDialog } from "../ConfirmDialog";
import { ExpandIcon, OutlineIcon, ShrinkIcon } from "../ToolIcons";
import { BubbleMap } from "./BubbleMap";
import { CardPeek } from "./CardPeek";
import { LinkDetails } from "./LinkDetails";
import { LinkOutline } from "./LinkOutline";
import { LinkWeb, type WebHandle } from "./LinkWeb";
import styles from "./LinkWorkspace.module.css";

/** Every combo is a synergy too, so the first one shows both. */
const KINDS: { id: ComboKind | "all"; label: string }[] = [
  { id: "all", label: "Synergies" },
  { id: "combo", label: "Combos" },
  { id: "synergy", label: "Others" },
];
const PHONE = 900;
const OUTLINE = "deckapp.web.outline";
const APART = "deckapp.web.apart";
const VIEW = "deckapp.web.view";
const PAYOFFS = "deckapp.web.payoffs";
const NOTHING = webGraph([]);
const NO_CARDS: ComboCard[] = [];

type Props = {
  /** Names this web, so its arrangement is found again. */
  id: string;
  combos: ComboLock[];
  focus: WebFocus;
  onFocus: (focus: WebFocus) => void;
  /** The link being made, if any. Taps on the web go into it. */
  draft: LinkDraft | null;
  onChange: (change: (draft: LinkDraft) => LinkDraft) => void;
  onStart: (cards: ComboCard[]) => void;
  onEdit: (id: string) => void;
  onUpdate: (id: string, change: (combo: ComboLock) => ComboLock) => void;
  onDelete: (id: string) => void;
  onTry?: (id: string) => void;
  onOpen?: (card: ComboCard) => void;
  /** Only for the web of one deck. */
  inDeck?: ReadonlySet<string>;
  /** The deck's cards, to find the ones its combos help. */
  deckCards?: ComboCard[];
  fits?: (card: ComboCard) => boolean;
  onAdd?: (card: ComboCard) => void;
  /** Confirmed combos the deck holds. They are in `combos` as well. */
  found?: { list: FoundCombo[]; onSave: (item: FoundCombo) => void };
  /** Guesses from card marks, drawn beside the links. They are in `combos` as well. */
  suggestions?: DeckSuggestions & { onKeep: (item: Suggestion) => void; widen: (item: Suggestion, all: boolean) => void; onAdjust: (item: Suggestion) => void; onHide: (item: Suggestion) => void; taken: TakenCard[]; takeOut: (item: Suggestion, card: string) => void; putBack: (item: TakenCard) => void };
};

/** The web of links with its outline, filters and details. The page around it holds the link maker. */
export function LinkWorkspace({
  id, combos, focus, onFocus, draft, onChange, onStart, onEdit, onUpdate, onDelete, onTry, onOpen, inDeck, deckCards, fits, onAdd, found, suggestions,
}: Props) {
  const phone = useIsMobile(PHONE);
  const [kind, setKind] = useState<ComboKind | "all">("all");
  const [outline, setOutline] = useState(() => !phone && localStorage.getItem(OUTLINE) === "1");
  const [merge, setMerge] = useState(() => localStorage.getItem(APART) !== "1");
  const [tangled, setTangled] = useState(() => localStorage.getItem(VIEW) === "web");
  const [find, setFind] = useState("");
  const [lit, setLit] = useState<string | null>(null);
  const [peek, setPeek] = useState<{ card: string; at: DOMRect } | null>(null);
  const [leaving, setLeaving] = useState<WebLink | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const web = useRef<WebHandle>(null);

  // A bubble is one result, so there they always stand together.
  const joined = merge || !tangled;
  // Everything keeps its place while the web is filtered, so the whole web is what gets arranged.
  const whole = useMemo(() => webGraph(combos, inDeck, joined), [combos, inDeck, joined]);
  const merges = useMemo(() => linksMerge(combos), [combos]);
  const shown = useMemo(() => (kind === "all" ? whole : webGraph(combos.filter((combo) => kindOf(combo) === kind), inDeck, joined)), [whole, combos, inDeck, kind, joined]);
  const { spots, working, canUndo, move, undo, tidy } = useWebSpots(`${id}${phone ? ".tall" : ""}`, tangled ? whole : NOTHING, phone, () => ({
    w: stage.current?.clientWidth || 1000,
    h: stage.current?.clientHeight || 600,
  }));

  // Who a combo helps is looked up among the cards at hand, so nobody is handed cards to build with.
  const [payoffs, setPayoffs] = useState(() => localStorage.getItem(PAYOFFS) !== "0");
  const pool = useMemo(() => {
    if (tangled || !payoffs || !shown.links.some((link) => link.kind === "combo")) return NO_CARDS;
    return deckCards ?? [...whole.cards.values()].map((card) => card.card);
  }, [tangled, payoffs, shown, deckCards, whole]);
  const { marks: cardMarks, text } = useSynergyData(pool);
  const catalog = useCatalog();
  const chain = useMemo(() => {
    const made = pool.length ? chainOf(shown.outcomes, pool, cardMarks, (card) => text[card.name.toLowerCase()]) : null;
    return made?.payoffs.length ? made : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the marks it looks up change with the catalog
  }, [shown, pool, cardMarks, text, catalog]);
  /** The same with the cards that only come up as helped. */
  const graph = useMemo((): WebGraph => {
    if (!chain) return shown;
    const cards = new Map(shown.cards);
    for (const id of chain.payoffs.flatMap((payoff) => payoff.groups.flatMap((group) => group.cards))) {
      if (cards.has(id)) continue;
      const card = chain.cards.get(id)!;
      const short = shortName(card.name);
      cards.set(id, { id, card, short, lines: wrapName(short), degree: 0, crowd: false, missing: false });
    }
    return { ...shown, cards };
  }, [shown, chain]);

  const ops = useMemo(() => new Set(shown.outcomes.flatMap((outcome) => drawn(outcome, shown).gates.map((gate) => gate.op))), [shown]);

  const marks = useMemo(() => {
    const bubbles = tangled ? [] : bubblesOf(shown);
    return { dots: bubbles.some((bubble) => bubble.ties.some((tie) => tie.nodes.length > 2)), clusters: bubbles.some((bubble) => bubble.nodes.some((node) => node.cards.length > 1)) };
  }, [shown, tangled]);

  // On phones the link maker takes the lower half, so the web moves up to where it can be seen.
  const drafting = Boolean(draft);
  useEffect(() => {
    if (phone && drafting) stage.current?.scrollIntoView?.({ block: "start" });
  }, [phone, drafting]);

  // What was picked can be gone: deleted, or changed on another device.
  const picked: WebFocus = focus?.result
    ? shown.outcomes.some((outcome) => outcome.id === focus.result) ? focus : null
    : focus?.link
    ? shown.links.some((link) => link.id === focus.link) ? focus : null
    : focus && graph.cards.has(focus.card!) ? focus : null;
  const inDraft = useMemo(() => draft && new Set(draft.parts.flatMap((part) => part.cards).map((card) => card.oracle_id.toLowerCase())), [draft]);
  const { full, toggle: toggleFull } = useFullScreen(Boolean(picked || draft || leaving));
  const peeked = peek && graph.cards.get(peek.card);
  const peekLink = picked?.link ? shown.links.find((link) => link.id === picked.link) : undefined;

  function go(next: WebFocus) {
    if (phone) setOutline(false);
    setPeek(null);
    onFocus(next);
  }

  function toggleOutline() {
    setOutline(!outline);
    if (!phone) localStorage.setItem(OUTLINE, outline ? "0" : "1");
  }

  function see(web: boolean) {
    setTangled(web);
    setPeek(null);
    localStorage.setItem(VIEW, web ? "web" : "bubbles");
  }

  function toggleMerge() {
    setMerge(!merge);
    localStorage.setItem(APART, merge ? "1" : "0");
  }

  function look(text: string, enter: boolean) {
    const q = text.trim().toLowerCase();
    const all = [...whole.cards.values()];
    const card = all.find((item) => item.card.name.toLowerCase() === q) ?? (enter && q ? all.find((item) => item.card.name.toLowerCase().includes(q)) : undefined);
    setFind(card ? "" : text);
    if (!card) return;
    if (!shown.cards.has(card.id)) setKind("all");
    if (draft) onChange((now) => toggleInDraft(now, card.card));
    else go({ card: card.id });
  }

  return (
    <div className={styles.workspace} data-drafting={draft ? "" : undefined} data-full={full || undefined}>
      <div className={styles.tools}>
        <button type="button" className={`btn-choice ${styles.tool}`} aria-pressed={outline} onClick={toggleOutline}>
          <OutlineIcon size={17} /> Outline
        </button>
        <div className={`btn-group ${styles.kinds}`} role="group" aria-label="Show">
          {KINDS.map((item) => (
            <button key={item.id} type="button" className="btn-choice" aria-pressed={kind === item.id} onClick={() => setKind(item.id)}>{item.label}</button>
          ))}
        </div>
        <div className={`btn-group ${styles.kinds}`} role="group" aria-label="Layout">
          <button type="button" className="btn-choice" aria-pressed={!tangled} title="Each result in a bubble, with the combos that give it" onClick={() => see(false)}>Bubbles</button>
          <button type="button" className="btn-choice" aria-pressed={tangled} title="Every card once, with all that it is linked to" onClick={() => see(true)}>Tangled</button>
        </div>
        {!tangled && shown.links.some((link) => link.kind === "combo") && (
          <button
            type="button"
            className={`btn-choice ${styles.tool}`}
            aria-pressed={payoffs}
            title="The cards here that are helped by what your combos give"
            onClick={() => {
              setPayoffs(!payoffs);
              localStorage.setItem(PAYOFFS, payoffs ? "0" : "1");
            }}
          >
            Payoffs
          </button>
        )}
        {tangled && merges && (
          <button type="button" className={`btn-choice ${styles.tool}`} aria-pressed={merge} title="Draw combos with the same result as one, with “and” and “or” between their cards" onClick={toggleMerge}>
            Merge results
          </button>
        )}
        {suggestions && (suggestions.total > 0 || !suggestions.on) && (
          <button type="button" className={`btn-choice ${styles.tool}`} aria-pressed={suggestions.on} title="Synergies found from the marks on this deck’s cards" onClick={suggestions.toggle}>
            Suggestions
          </button>
        )}
        <input
          className={styles.find}
          value={find}
          list={`${id}-cards`}
          placeholder="Find a card"
          aria-label="Find a card"
          onChange={(e) => look(e.target.value, false)}
          onKeyDown={(e) => e.key === "Enter" && look(find, true)}
        />
        <datalist id={`${id}-cards`}>
          {[...whole.cards.values()].map((card) => <option key={card.id} value={card.card.name} />)}
        </datalist>
        <button type="button" className={`btn-choice ${styles.tool} ${styles.full}`} aria-pressed={full} aria-label="Full screen" onClick={toggleFull}>
          {full ? <ShrinkIcon size={17} /> : <ExpandIcon size={17} />} <span>{full ? "Exit full screen" : "Full screen"}</span>
        </button>
        {/* The page's own button is behind this. */}
        {full && !draft && <button type="button" className={`btn-main ${styles.tool}`} onClick={() => onStart([])}>New link</button>}
      </div>

      <div className={styles.frame}>
        {outline && !(phone && draft) && <LinkOutline graph={shown} focus={picked} onFocus={go} onLit={setLit} />}
        <div className={styles.middle}>
          <div ref={stage} className={styles.stage}>
            {!tangled && shown.links.length > 0 && (
              <BubbleMap
                graph={graph}
                chain={chain}
                focus={picked}
                onFocus={go}
                picked={inDraft}
                onPick={(card) => onChange((now) => toggleInDraft(now, graph.cards.get(card)!.card))}
                lit={lit}
                hovered={peek?.card ?? null}
                onHover={(card, at) => setPeek(card && at ? { card, at } : null)}
              />
            )}
            {tangled && spots && shown.links.length > 0 && (
              <LinkWeb
                ref={web}
                graph={shown}
                spots={spots}
                onMove={move}
                focus={picked}
                onFocus={go}
                picked={inDraft}
                onPick={(card) => onChange((now) => toggleInDraft(now, shown.cards.get(card)!.card))}
                onLink={(from, to) => onStart([from, ...(to ? [to] : [])].map((card) => shown.cards.get(card)!.card))}
                onPair={(link, a, b) => onUpdate(link, (combo) => toggleLink(combo, a, b))}
                lit={lit}
                hovered={peek?.card ?? null}
                onHover={(card, at) => setPeek(card && at ? { card, at } : null)}
                phone={phone}
              />
            )}
            {!shown.links.length && <p className={styles.none}>{suggestions?.loading ? "Looking at this deck’s cards…" : kind === "combo" ? "No combos here yet." : kind === "synergy" ? "Everything here is a combo." : "Nothing here yet."}</p>}
            {tangled && working && <p className={styles.working} role="status">Arranging…</p>}
            {picked && !draft && (
              <LinkDetails
                graph={graph}
                focus={picked}
                onFocus={go}
                onStart={(card) => onStart([card])}
                onEdit={onEdit}
                onDelete={setLeaving}
                onUpdate={onUpdate}
                onTry={onTry}
                onNote={(link, slot, note) =>
                  onUpdate(link, (combo) => ({ ...combo, columns: combo.columns.map((column) => (column.id === slot ? { ...column, note } : column)) }))
                }
                onOpen={onOpen}
                onAdd={onAdd}
                found={found}
                suggestions={suggestions}
                fits={fits}
              />
            )}
          </div>
          <div className={styles.foot}>
            {tangled && <div className={`btn-group ${styles.controls}`} role="group" aria-label="Web controls">
              <button type="button" className="btn-choice" disabled={Boolean(picked || draft) || working} onClick={tidy}>Untangle</button>
              {canUndo && <button type="button" className="btn-choice" disabled={Boolean(picked || draft) || working} onClick={undo}>Undo</button>}
              <button type="button" className={`btn-choice ${styles.zoom}`} aria-label="Zoom out" onClick={() => web.current?.zoom(1 / 1.25)}>−</button>
              <button type="button" className={`btn-choice ${styles.zoom}`} aria-label="Zoom in" onClick={() => web.current?.zoom(1.25)}>+</button>
              <button type="button" className="btn-choice" onClick={() => web.current?.fit()}>Fit</button>
            </div>}
            {!tangled ? (
              <ul className={styles.key} aria-label="Legend">
                {shown.links.some((link) => link.kind === "combo") && <li data-line="combo">One line, one combo</li>}
                {marks.dots && <li data-line="dot">Three or more together</li>}
                {marks.clusters && <li data-line="cluster">Any one of these</li>}
                {shown.links.some((link) => link.kind === "synergy") && <li data-line="synergy">Synergy</li>}
                {chain && <li data-line="payoff">What it gives, and who that helps</li>}
                {inDeck && <li data-line="missing">Not in this deck</li>}
                {suggestions?.on && suggestions.total > 0 && <li data-line="suggested">Suggested</li>}
              </ul>
            ) : <ul className={styles.key} aria-label="Legend">
              {shown.links.some((link) => link.kind === "combo") && <li data-line="combo">Needed for the result</li>}
              {ops.has("all") && <li data-line="all"><b>{phone ? "and" : "both"}</b>All of these together</li>}
              {ops.has("any") && <li data-line="any"><b>{phone ? "or" : "one of"}</b>Any one is enough</li>}
              {shown.links.some((link) => link.kind === "synergy") && <li data-line="synergy">Synergy</li>}
              {inDeck && <li data-line="missing">Not in this deck</li>}
              {suggestions?.on && suggestions.total > 0 && <li data-line="suggested">Suggested</li>}
              <li data-line="way">Widens toward the result</li>
              {[...shown.cards.values()].some((card) => card.degree > 1) && <li data-line="size"><i /><i />Bigger card, more links</li>}
            </ul>}
          </div>
        </div>
      </div>

      {peek && peeked && !draft && <CardPeek key={peek.card} card={peeked} at={peek.at} slot={peekLink && slotOf(peekLink, peek.card)} />}
      {leaving && (
        <ConfirmDialog
          title={`Delete “${leaving.name}”?`}
          message="The cards stay where they are. This cannot be undone."
          confirmLabel="Delete"
          onConfirm={() => {
            onDelete(leaving.id);
            setLeaving(null);
            onFocus(null);
          }}
          onCancel={() => setLeaving(null)}
        />
      )}
    </div>
  );
}
