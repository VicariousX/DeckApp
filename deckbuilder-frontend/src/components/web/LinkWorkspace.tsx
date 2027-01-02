import { useEffect, useMemo, useRef, useState } from "react";
import { useCardPull, type Grip, type MapPlace } from "../../hooks/useCardPull";
import { useFullScreen } from "../../hooks/useFullScreen";
import { useCatalog } from "../../hooks/useCatalog";
import { useIsMobile } from "../../hooks/useIsMobile";
import { useMapEditor, type MapEdits } from "../../hooks/useMapEditor";
import { useSynergyData } from "../../hooks/useSynergyData";
import { useWebSpots } from "../../hooks/useWebSpots";
import { toggleLink, type ComboCard, type ComboKind, type ComboLock } from "../../lib/combos";
import { cardsIn, kindOf, toggleInDraft, type LinkDraft } from "../../lib/links";
import type { TakenCard } from "../../hooks/useDeckSuggestions";
import type { ConfirmedCombo, FoundCombo } from "../../lib/confirmed";
import type { DeckSuggestions, Suggestion } from "../../lib/suggest";
import type { Reasons } from "../../lib/wording/reasons";
import { bubblesOf } from "../../lib/web/bubbles";
import { saidBy } from "../../lib/web/said";
import { chainOf } from "../../lib/web/chain";
import { drawn, linksMerge, shortName, slotOf, webGraph, wrapName, type WebGraph, type WebLink } from "../../lib/web/graph";
import { standingsOf, tagOfLink, tagOfOutcome } from "../../lib/web/standing";
import type { WebFocus } from "../../lib/web/view";
import { ConfirmDialog } from "../ConfirmDialog";
import { ExpandIcon, OutlineIcon, ShrinkIcon } from "../ToolIcons";
import { BubbleMap } from "./BubbleMap";
import { CardPeek } from "./CardPeek";
import { LinkDetails } from "./LinkDetails";
import { LinkOutline } from "./LinkOutline";
import { LinkWeb, type WebHandle } from "./LinkWeb";
import { BubbleFoot, BubbleHead, ChosenBar, MapTold, MapTray, OutZone, PullGhost } from "./MapEdit";
import styles from "./LinkWorkspace.module.css";

/** Every combo is a synergy too. The last one is for those that are nothing more. */
const KINDS: { id: ComboKind | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "combo", label: "Combos" },
  { id: "synergy", label: "Synergies" },
];
const PHONE = 900;
const OUTLINE = "deckapp.web.outline";
const APART = "deckapp.web.apart";
const VIEW = "deckapp.web.view";
const PAYOFFS = "deckapp.web.payoffs";
const COSTS = "deckapp.web.costs";
const NOTHING = webGraph([]);
const NO_CARDS: ComboCard[] = [];
const NONE_LISTED: ConfirmedCombo[] = [];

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
  /** How links are saved that are changed on the map itself. */
  edits: MapEdits;
  onAdd?: (card: ComboCard) => void;
  /** Confirmed combos the deck holds. They are in `combos` as well. */
  found?: { list: FoundCombo[]; onSave: (item: FoundCombo) => void; /** Every listed combo among the deck’s cards, and whether that is all of them. */ listed: ConfirmedCombo[]; sure: boolean };
  /** Guesses from card marks, drawn beside the links. They are in `combos` as well. */
  suggestions?: DeckSuggestions & { onKeep: (item: Suggestion) => void; widen: (item: Suggestion, all: boolean) => void; onAdjust: (item: Suggestion) => void; onHide: (item: Suggestion) => () => void; taken: TakenCard[]; takeOut: (item: Suggestion, card: string) => () => void; takeApart: (item: Suggestion, from: string, to: string) => () => void; reasons: Reasons | null; putBack: (item: TakenCard) => void };
};

/** The web of links with its outline, filters and details. The page around it holds the link maker. */
export function LinkWorkspace({
  id, combos: given, edits, focus, onFocus, draft, onChange, onStart, onEdit, onUpdate, onDelete, onTry, onOpen, inDeck, deckCards, fits, onAdd, found, suggestions,
}: Props) {
  const phone = useIsMobile(PHONE);
  const [kind, setKind] = useState<ComboKind | "all">("all");
  const [outline, setOutline] = useState(() => !phone && localStorage.getItem(OUTLINE) === "1");
  const [merge, setMerge] = useState(() => localStorage.getItem(APART) !== "1");
  const [asWeb, setTangled] = useState(() => localStorage.getItem(VIEW) === "web");
  const [find, setFind] = useState("");
  const [lit, setLit] = useState<string | null>(null);
  const [peek, setPeek] = useState<{ card: string; at: DOMRect } | null>(null);
  const [leaving, setLeaving] = useState<WebLink | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const web = useRef<WebHandle>(null);
  const frame = useRef<HTMLDivElement>(null);

  const [edit, setEdit] = useState(false);
  const editor = useMapEditor(id, given, edit, edits, suggestions);
  const { combos } = editor;
  /** The link maker takes the taps while it is open. */
  const changing = edit && !draft;
  const tangled = asWeb && !edit;
  /** A card that was tapped, and waits to be put somewhere. */
  const [chosen, choose] = useState<Grip | null>(null);
  const setChosen = (next: Grip | null) => {
    choose(next);
    setAsking(null);
  };
  /** Where it was tapped to go, when it can go there in two ways. */
  const [asking, setAsking] = useState<MapPlace | null>(null);
  /** Cards that were looked up, which are in no link and not in the deck. */
  const [extra, setExtra] = useState<ComboCard[]>(NO_CARDS);

  const joined = merge;
  // Everything keeps its place while the web is filtered, so the whole web is what gets arranged.
  const whole = useMemo(() => webGraph(combos, inDeck, joined), [combos, inDeck, joined]);
  const merges = useMemo(() => linksMerge(combos), [combos]);
  const shown = useMemo(() => (kind === "all" || edit ? whole : webGraph(combos.filter((combo) => kindOf(combo) === kind), inDeck, joined)), [whole, combos, inDeck, kind, joined, edit]);
  const { spots, working, canUndo, move, undo, tidy } = useWebSpots(`${id}${phone ? ".tall" : ""}`, tangled ? whole : NOTHING, phone, () => ({
    w: stage.current?.clientWidth || 1000,
    h: stage.current?.clientHeight || 600,
  }));

  // Who a combo helps is looked up among the cards at hand, so nobody is handed cards to build with.
  const [payoffs, setPayoffs] = useState(() => localStorage.getItem(PAYOFFS) !== "0");
  const pool = useMemo(() => {
    if (tangled || edit || !payoffs || !shown.links.some((link) => link.kind === "combo")) return NO_CARDS;
    return deckCards ?? [...whole.cards.values()].map((card) => card.card);
  }, [tangled, edit, payoffs, shown, deckCards, whole]);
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

  /** What limits each card where it stands, such as once a turn. Only the strictest is on the map. */
  const [costs, setCosts] = useState(() => localStorage.getItem(COSTS) !== "0");
  const reasons = suggestions?.reasons;
  const limits = useMemo(() => {
    const found = new Map<string, string>();
    if (tangled || !reasons) return found;
    for (const outcome of shown.outcomes) {
      for (const link of outcome.links) {
        const guess = link.suggested ? suggestions?.list.find((item) => item.combo.id === link.id) : undefined;
        for (const card of link.cards) {
          const key = `${outcome.id} ${card}`;
          const line = found.has(key) ? null : saidBy(reasons, link.combo, card, guess);
          const [limit] = line ? reasons.limits(card, line) : [];
          if (limit) found.set(key, limit.short);
        }
      }
    }
    return found;
  }, [tangled, reasons, shown, suggestions?.list]);

  // Goes by the cards as they are on the map, so a change that isn't saved yet counts.
  const listed = found?.listed ?? NONE_LISTED;
  const sure = Boolean(found?.sure);
  const standings = useMemo(() => standingsOf(combos, listed, deckCards ?? NO_CARDS, sure), [combos, listed, deckCards, sure]);
  const tags = useMemo(() => new Set(shown.links.map((link) => tagOfLink(link.combo, standings).is)), [shown, standings]);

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
  const { full, toggle: toggleFull } = useFullScreen(Boolean(picked || draft || leaving || chosen));
  const peeked = peek && graph.cards.get(peek.card);
  const peekLink = picked?.link ? shown.links.find((link) => link.id === picked.link) : undefined;

  const { mine } = edits;
  const tray = useMemo(() => {
    if (!edit) return NO_CARDS;
    return [...new Map([...extra, ...(deckCards ?? cardsIn(mine))].map((card) => [card.oracle_id.toLowerCase(), card])).values()];
  }, [edit, extra, deckCards, mine]);
  const cardOf = (card: string) => tray.find((item) => item.oracle_id.toLowerCase() === card) ?? graph.cards.get(card)?.card;
  const waits = changing && chosen ? cardOf(chosen.card) : undefined;

  function put(grip: Grip, place: MapPlace): boolean {
    const card = cardOf(grip.card);
    const plan = editor.plan(card, grip, place);
    if (!card || !plan) return false;
    editor.perform(card, grip, place, plan);
    setChosen(null);
    setAsking(null);
    if (plan && "step" in plan && plan.step.do === "new") stage.current?.querySelector("[data-map]")?.scrollTo?.({ top: 0 });
    return true;
  }

  const { pull, ghost } = useCardPull({
    root: frame,
    plan: (grip, place) => editor.plan(cardOf(grip.card), grip, place),
    onStart: () => {
      setPeek(null);
      setChosen(null);
    },
    onDrop: (grip, place) => void put(grip, place),
  });
  const held = pull && cardOf(pull.grip.card);

  function press({ bubble, card, near, cut, tie }: { bubble: string; card?: string; near?: string; cut?: [string[], string[]]; tie?: string[] }) {
    if (chosen && waits) {
      const halves = card && editor.plan(waits, chosen, { bubble, card });
      setAsking(null);
      if (halves && "step" in halves && halves.other) setAsking({ bubble, card });
      else if (chosen.card === card && chosen.from === bubble) setChosen(null);
      else if (!put(chosen, { bubble, card, near: near ?? card ?? cut?.[0][0], tie }) && card) setChosen({ card, from: bubble });
    } else if (card) setChosen({ card, from: bubble });
    else if (cut) editor.cut(tie ?? [bubble], ...cut);
  }

  function toggleEdit() {
    setEdit(!edit);
    setChosen(null);
    editor.forget();
    onFocus(null);
  }

  useEffect(() => {
    if (!chosen) return;
    const key = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setChosen(null);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [chosen]);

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
    // A bubble it was picked from may not be there any more.
    setChosen(null);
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
        <button type="button" className={`btn-choice ${styles.tool}`} aria-pressed={edit} title="Build and change links by dragging cards" onClick={toggleEdit}>
          {edit ? "Done" : `Edit map${editor.waiting ? ` · ${editor.waiting} unfinished` : ""}`}
        </button>
        {edit && <button type="button" className={`btn-choice ${styles.tool}`} disabled={!editor.canUndo} onClick={editor.undo}>Undo</button>}
        {!edit && <button type="button" className={`btn-choice ${styles.tool}`} aria-pressed={outline} onClick={toggleOutline}>
          <OutlineIcon size={17} /> Outline
        </button>}
        {!edit && <div className={`btn-group ${styles.kinds}`} role="group" aria-label="Show">
          {KINDS.map((item) => (
            <button key={item.id} type="button" className="btn-choice" aria-pressed={kind === item.id} onClick={() => setKind(item.id)}>{item.label}</button>
          ))}
        </div>}
        {!edit && <div className={`btn-group ${styles.kinds}`} role="group" aria-label="Layout">
          <button type="button" className="btn-choice" aria-pressed={!tangled} title="Each result in a bubble, with the combos that give it" onClick={() => see(false)}>Bubbles</button>
          <button type="button" className="btn-choice" aria-pressed={tangled} title="Every card once, with all that it is linked to" onClick={() => see(true)}>Tangled</button>
        </div>}
        {!tangled && !edit && shown.links.some((link) => link.kind === "combo") && (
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
        {!tangled && !edit && limits.size > 0 && (
          <button
            type="button"
            className={`btn-choice ${styles.tool}`}
            aria-pressed={costs}
            title="What each card costs to use, and how often it works"
            onClick={() => {
              setCosts(!costs);
              localStorage.setItem(COSTS, costs ? "0" : "1");
            }}
          >
            Costs
          </button>
        )}
        {merges && (
          <button type="button" className={`btn-choice ${styles.tool}`} aria-pressed={merge} title="Combos with the same result stand together as one" onClick={toggleMerge}>
            Merge results
          </button>
        )}
        {suggestions && (suggestions.total > 0 || !suggestions.on) && (
          <button type="button" className={`btn-choice ${styles.tool}`} aria-pressed={suggestions.on} title="Worked out from the marks on this deck’s cards. They can be wrong" onClick={suggestions.toggle}>
            Potential synergies
          </button>
        )}
        {!edit && <input
          className={styles.find}
          value={find}
          list={`${id}-cards`}
          placeholder="Find a card"
          aria-label="Find a card"
          onChange={(e) => look(e.target.value, false)}
          onKeyDown={(e) => e.key === "Enter" && look(find, true)}
        />}
        <datalist id={`${id}-cards`}>
          {[...whole.cards.values()].map((card) => <option key={card.id} value={card.card.name} />)}
        </datalist>
        <button type="button" className={`btn-choice ${styles.tool} ${styles.full}`} aria-pressed={full} aria-label="Full screen" onClick={toggleFull}>
          {full ? <ShrinkIcon size={17} /> : <ExpandIcon size={17} />} <span>{full ? "Exit full screen" : "Full screen"}</span>
        </button>
        {/* The page's own button is behind this. */}
        {full && !draft && !edit && <button type="button" className={`btn-main ${styles.tool}`} onClick={() => onStart([])}>New link</button>}
      </div>

      <div ref={frame} className={styles.frame}>
        {changing && (
          <MapTray
            cards={tray}
            note={deckCards ? "In deck" : "In your links"}
            chosen={chosen}
            onChoose={(card) => setChosen(chosen?.card === card && !chosen.from ? null : { card })}
            onFind={(card) => {
              const own = card.oracle_id.toLowerCase();
              if (!tray.some((item) => item.oracle_id.toLowerCase() === own)) setExtra((now) => [...now, card]);
              setChosen({ card: own });
            }}
          />
        )}
        {outline && !edit && !(phone && draft) && <LinkOutline graph={shown} focus={picked} onFocus={go} onLit={setLit} />}
        <div className={styles.middle}>
          <div ref={stage} className={styles.stage}>
            {!tangled && shown.links.length > 0 && (
              <BubbleMap
                graph={graph}
                chain={chain}
                standings={standings}
                limits={costs && !edit ? limits : undefined}
                pulled={pull && { ...pull.grip, over: pull.plan && "step" in pull.plan ? pull.place?.bubble : undefined, cards: pull.plan && "step" in pull.plan ? pull.plan.cards : [] }}
                edit={changing ? {
                  chosen,
                  onPress: press,
                  head: (outcome) => <BubbleHead editor={editor} link={outcome.id} tag={tagOfOutcome(outcome, standings)} />,
                  foot: (outcome) => (
                    <BubbleFoot
                      editor={editor}
                      link={outcome.id}
                      chosen={waits && chosen ? { card: waits, grip: chosen } : null}
                      onPlace={(link) => put(chosen!, { bubble: link, near: graph.links.find((item) => item.id === link)?.cards[0] })}
                      onMore={(link) => {
                        setChosen(null);
                        editor.forget();
                        onEdit(link);
                      }}
                      onDelete={editor.remove}
                      onApart={toggleMerge}
                      onSaveFound={found && ((link) => {
                        const item = found.list.find((one) => one.combo.id === link);
                        if (item) found.onSave(item);
                      })}
                    />
                  ),
                } : undefined}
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
                standings={standings}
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
            {edit && !shown.links.length && <p className={styles.none}>{changing ? "Drag a card here to start a link, or tap one." : "Pick cards in the link maker."}</p>}
            {pull && held && (
              <OutZone low={!pull.grip.from} over={Boolean(pull.plan && !pull.place?.bubble)}>
                {(() => {
                  const out = editor.plan(held, pull.grip, {});
                  return out && ("blocked" in out ? out.blocked : pull.grip.from ? out.says : "Drop here to start a new link");
                })()}
              </OutZone>
            )}
            {waits && <ChosenBar key={`${chosen!.card} ${chosen!.from}`} card={waits} ask={asking && [false, true].flatMap((half) => {
              const place = { ...asking, with: half };
              const plan = editor.plan(waits, chosen!, place);
              return plan && "step" in plan ? [{ says: plan.says, onPick: () => put(chosen!, place) }] : [];
            })} out={editor.plan(waits, chosen!, {})} onOut={() => put(chosen!, {})} onCancel={() => (asking ? setAsking(null) : setChosen(null))} />}
            {!waits && !pull && <MapTold editor={editor} />}
            {!edit && !shown.links.length && <p className={styles.none}>{suggestions?.loading ? "Looking at this deck’s cards…" : kind === "combo" ? "No combos here yet." : kind === "synergy" ? "Everything here is a combo." : "Nothing here yet."}</p>}
            {tangled && working && <p className={styles.working} role="status">Arranging…</p>}
            {picked && !draft && !edit && (
              <LinkDetails
                graph={graph}
                standings={standings}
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
            {edit ? (
              <p className={styles.how}>
                {phone
                  ? "Hold a card to drag it, or tap it and then tap where it goes. Tap a line to cut it."
                  : "Drag a card, or click it and then click where it goes. On the left of a card it goes instead of that card, on the right together with it. On a bubble it is needed as well, outside it is taken out. Click a line to cut it."}
                {!phone && merge && merges && " Where a bubble holds several combos, a line is the combo that gets the card, and the rest of the bubble starts another one."}
              </p>
            ) : !tangled ? (
              <ul className={styles.key} aria-label="Legend">
                {shown.links.some((link) => link.kind === "combo") && <li data-line="combo">One line, one combo</li>}
                {tags.has("verified") && <li data-line="verified">Verified by Commander Spellbook</li>}
                {tags.has("potential") && <li data-line="potential">Potential combo, not listed there</li>}
                {marks.dots && <li data-line="dot">Three or more together</li>}
                {marks.clusters && <li data-line="cluster">Any one of these</li>}
                {shown.links.some((link) => link.kind === "synergy") && <li data-line="synergy">Synergy</li>}
                {chain && <li data-line="payoff">What it gives, and who that helps</li>}
                {inDeck && <li data-line="missing">Not in this deck</li>}
                {suggestions?.on && suggestions.total > 0 && <li data-line="suggested">Potential synergy</li>}
              </ul>
            ) : <ul className={styles.key} aria-label="Legend">
              {shown.links.some((link) => link.kind === "combo") && <li data-line="combo">Needed for the result</li>}
              {tags.has("verified") && <li data-line="verified">Verified by Commander Spellbook</li>}
                {tags.has("potential") && <li data-line="potential">Potential combo, not listed there</li>}
                {ops.has("all") && <li data-line="all"><b>{phone ? "and" : "both"}</b>All of these together</li>}
              {ops.has("any") && <li data-line="any"><b>{phone ? "or" : "one of"}</b>Any one is enough</li>}
              {shown.links.some((link) => link.kind === "synergy") && <li data-line="synergy">Synergy</li>}
              {inDeck && <li data-line="missing">Not in this deck</li>}
              {suggestions?.on && suggestions.total > 0 && <li data-line="suggested">Potential synergy</li>}
              <li data-line="way">Widens toward the result</li>
              {[...shown.cards.values()].some((card) => card.degree > 1) && <li data-line="size"><i /><i />Bigger card, more links</li>}
            </ul>}
          </div>
        </div>
      </div>

      {pull && held && <PullGhost pull={pull} card={held} ghost={ghost} />}
      {peek && peeked && !draft && !pull && !chosen && <CardPeek key={peek.card} card={peeked} at={peek.at} slot={peekLink && slotOf(peekLink, peek.card)} />}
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
