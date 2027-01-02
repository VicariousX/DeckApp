import { Fragment, useState, type ReactNode } from "react";
import type { ComboCard, ComboLock } from "../../lib/combos";
import { linksOf, shortName, shortOf, slotOf, slotText, type WebCard, type WebGraph, type WebLink, type WebOutcome, type WebSlot } from "../../lib/web/graph";
import { OUTCOMES, outcomeOf, payoffsOf } from "../../lib/links";
import { SIDE, isMutual, takenOutOf, type Suggestion } from "../../lib/suggest";
import { takenKey } from "../../lib/takenOut";
import type { Limit } from "../../lib/wording/limits";
import type { Reasons } from "../../lib/wording/reasons";
import { renderTextWithSymbols } from "../../utils/symbols";
import { saidBy } from "../../lib/web/said";
import type { WebFocus } from "../../lib/web/view";
import type { TakenCard } from "../../hooks/useDeckSuggestions";
import type { ConfirmedCombo, FoundCombo } from "../../lib/confirmed";
import { tagOfLink, type Standings } from "../../lib/web/standing";
import { LinkTag } from "./LinkTag";
import { ComboMarks } from "../ComboMarks";
import { LinkArt } from "../LinkArt";
import { SourceLink } from "../SourceLink";
import { hasSwaps, notWith, worksIn } from "../../lib/ways";
import { ComboCheck, ComboSteps } from "./ComboCheck";
import { CardWords } from "./CardWords";
import { WorksWith } from "./WorksWith";
import styles from "./LinkDetails.module.css";

const COUNT = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

type Props = {
  graph: WebGraph;
  standings: Standings;
  focus: NonNullable<WebFocus>;
  onFocus: (focus: WebFocus) => void;
  onStart: (card: ComboCard) => void;
  onEdit: (link: string) => void;
  onDelete: (link: WebLink) => void;
  onUpdate: (link: string, change: (combo: ComboLock) => ComboLock) => void;
  /** Turns through the cards that can replace each other. */
  onTry?: (link: string) => void;
  onNote: (link: string, slot: string, note: string) => void;
  /** The whole card, with its printings and rulings. */
  onOpen?: (card: ComboCard) => void;
  /** Puts a card in the deck. Without it there is no deck here. */
  onAdd?: (card: ComboCard) => void;
  fits?: (card: ComboCard) => boolean;
  /** Confirmed combos the deck holds that the person hasn't saved. */
  found?: { list: FoundCombo[]; onSave: (item: FoundCombo) => void; listed: ConfirmedCombo[] };
  suggestions?: {
    list: Suggestion[];
    onKeep: (item: Suggestion) => void;
    /** Shows the next few cards of one, or all of them. */
    widen: (item: Suggestion, all: boolean) => void;
    onAdjust: (item: Suggestion) => void;
    onHide: (item: Suggestion) => void;
    /** Cards of this deck the person took out, and the way to do that and undo it. */
    taken: TakenCard[];
    takeOut: (item: Suggestion, card: string) => void;
    /** Says that two of its cards don't go together there. */
    takeApart: (item: Suggestion, from: string, to: string) => void;
    reasons: Reasons | null;
    putBack: (item: TakenCard) => void;
  };
};

/** Beside the web: what the picked link or card does, and what can be done with it. */
export function LinkDetails(props: Props) {
  const { graph, focus, onFocus } = props;
  const link = focus.link ? graph.links.find((item) => item.id === focus.link) : undefined;
  const card = focus.card ? graph.cards.get(focus.card) : undefined;
  const guess = link?.suggested ? props.suggestions?.list.find((item) => item.combo.id === link.id) : undefined;
  const held = link?.found ? props.found?.list.find((item) => item.combo.id === link.id) : undefined;
  const result = focus.result ? graph.outcomes.find((item) => item.id === focus.result) : undefined;
  if (result) return <AboutResult {...props} result={result} />;
  if (link && held) return <AboutFound {...props} link={link} held={held} open={focus.card} />;
  if (link && guess) return <AboutSuggestion {...props} link={link} guess={guess} open={focus.card} />;
  if (link) return <AboutLink {...props} link={link} open={focus.card} />;
  if (card) return <AboutCard {...props} card={card} />;
  return (
    <Panel title="No links yet" onClose={() => onFocus(null)}>
      <p className={styles.quiet}>This card isn’t in a combo or synergy.</p>
    </Panel>
  );
}

function Panel({ title, note, art, onClose, children }: { title: string; note?: string; art?: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <aside className={styles.panel} aria-label={title} data-web-cover="">
      <header className={styles.head}>
        {art}
        <div>
          <h2>{title}</h2>
          {note && <p className={styles.quiet}>{note}</p>}
        </div>
        <button type="button" className={`btn-icon ${styles.close}`} aria-label="Close" onClick={onClose}>×</button>
      </header>
      {children}
    </aside>
  );
}

/** The words on a card that put it in a link. */
function Quote({ text, limits = [] }: { text: string; limits?: Limit[] }) {
  return (
    <div className={styles.said}>
      <q className={styles.quote}>{renderTextWithSymbols(text, 14)}</q>
      {limits.length > 0 && <ul aria-label="What limits it">{limits.map((limit) => <li key={limit.says}>{renderTextWithSymbols(limit.says, 12)}</li>)}</ul>}
    </div>
  );
}

function AboutLink({ graph, onFocus, onEdit, onDelete, onUpdate, onTry, onNote, onAdd, fits, found, suggestions, link, open }: Props & { link: WebLink; open?: string }) {
  const finish = (onAdd ? link.helps : []).map((id) => graph.cards.get(id)!).filter((card) => fits?.(card.card) ?? true);
  // A card for every part is in the deck, and still it isn't ready.
  const apart = Boolean(onAdd) && !link.ready && link.slots.every((slot) => slot.choices.some((cards) => cards.every((id) => !graph.cards.get(id)!.missing)));
  const swaps = hasSwaps(link.combo);
  const outcome = outcomeOf(link.combo);
  const alike = graph.outcomes.find((item) => item.links.length > 1 && item.links.includes(link));
  return (
    <Panel
      title={link.name}
      note={link.kind === "combo" ? `Combo, needs every part.${outcome === "repeat" ? " Gives as much as you want." : outcome ? ` ${OUTCOMES[outcome]}.` : ""}` : "Synergy, one benefits from another"}
      onClose={() => onFocus(null)}
    >
      {alike && <button type="button" className={`btn-action ${styles.act}`} onClick={() => onFocus({ result: alike.id })}>All {alike.links.length} combos for this</button>}
      <Payoffs combo={link.combo} />
      {link.kind === "combo" && <ComboCheck key={link.id} combo={link.combo} listed={found?.listed} onUpdate={(change) => onUpdate(link.id, change)} />}
      {apart && <p className={styles.quiet}>The cards in this deck don’t all work together.</p>}
      {finish.length > 0 && (
        <div className={styles.finish}>
          {finish.map((card) => (
            <button key={card.id} type="button" className={`btn-main ${styles.act}`} onClick={() => onAdd!(card.card)}>Add {card.short} to deck</button>
          ))}
        </div>
      )}
      <div>
        {link.slots.map((slot, i) => (
          <div key={slot.id}>
            {i > 0 && <p className={styles.and}>and</p>}
            <section className={styles.slot} data-many={slot.choices.length > 1 || undefined}>
              <p className={styles.slotHead}>
                <span data-op={slot.choices.length > 1 ? "any" : undefined}>{slot.choices.length > 1 ? `One of these ${COUNT[slot.choices.length] ?? slot.choices.length}` : slot.cards.length > 1 ? "These together" : "This card"}</span>
                <strong>{slot.role}</strong>
              </p>
              <Note key={slot.note} slot={slot} onSave={(note) => onNote(link.id, slot.id, note)} />
              <Choices slot={slot}>{(id) => {
                const card = graph.cards.get(id)!;
                const shown = open === id;
                const said = suggestions?.reasons ? saidBy(suggestions.reasons, link.combo, id) : null;
                const never = shown || !swaps ? [] : notWith(link.combo, id);
                return (
                  <div key={id}>
                    <button
                      type="button"
                      className={`btn-menu ${styles.card}`}
                      aria-expanded={shown}
                      onClick={() => onFocus({ link: link.id, card: shown ? undefined : id })}
                    >
                      <LinkArt card={card.card} className={styles.art} />
                      <span>
                        {card.short}
                        {never.length > 0 && <small>Not with {never.map((item) => shortName(item.name)).join(", ")}</small>}
                      </span>
                      <em>{shown ? "Hide text" : "Read"}</em>
                    </button>
                    {said && !shown && <Quote text={said} limits={suggestions!.reasons!.limits(id, said)} />}
                    {shown && (
                      <div className={styles.read}>
                        <CardWords name={card.card.name} />
                        <WorksWith combo={link.combo} card={id} onUpdate={(change) => onUpdate(link.id, change)} />
                        {card.degree > 1 && (
                          <button type="button" className={`btn-action ${styles.act}`} onClick={() => onFocus({ card: id })}>
                            All {card.degree} of its links
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              }}</Choices>
            </section>
          </div>
        ))}
      </div>
      {link.kind === "combo" && (
        <details className={styles.says} open={Boolean(link.combo.feeds?.length || link.combo.gains?.length)}>
          <summary>Mechanics</summary>
          <ComboMarks combo={link.combo} onUpdate={(change) => onUpdate(link.id, change)} />
        </details>
      )}
      <div className={styles.row}>
        {onTry && swaps && <button type="button" className={`btn-action ${styles.act}`} onClick={() => onTry(link.id)}>Try combinations</button>}
        <button type="button" className={`btn-action ${styles.act}`} onClick={() => onEdit(link.id)}>Edit</button>
        <button type="button" className={`btn-action is-danger ${styles.act}`} onClick={() => onDelete(link)}>Delete</button>
      </div>
    </Panel>
  );
}

/** The cards of a part. Ones that are only enough together are kept together. */
function Choices({ slot, children }: { slot: WebSlot; children: (card: string) => ReactNode }) {
  const grouped = slot.choices.length > 1 && slot.choices.some((cards) => cards.length > 1);
  return slot.choices.map((cards, at) => {
    const rows = cards.map((id, i) => (
      <Fragment key={id}>
        {i > 0 && <p className={styles.with} data-op="all">and</p>}
        {children(id)}
      </Fragment>
    ));
    return (
      <Fragment key={cards[0]}>
        {grouped && at > 0 && <p className={styles.with} data-op="any">or</p>}
        {grouped && cards.length > 1 ? <div className={styles.together} role="group" aria-label="Needed together">{rows}</div> : rows}
      </Fragment>
    );
  });
}

/** What its color doesn't say already: that it is verified, or only potential. */
function Known({ combo, standings }: { combo: ComboLock; standings: Standings }) {
  const tag = tagOfLink(combo, standings);
  return tag.says === "combo" || tag.is === "synergy" ? null : <LinkTag tag={tag} />;
}

/** Several combos that end in the same thing. Any one of them is enough. */
function AboutResult({ graph, standings, focus, onFocus, result }: Props & { result: WebOutcome }) {
  const ready = result.links.filter((link) => link.ready).length;
  const inDeck = [...graph.cards.values()].some((card) => card.missing) || ready < result.links.length;
  return (
    <Panel title={result.name} note={`${result.links.length} of your saved combos give this. Any one of them is enough. Tap one to see its cards light up.${inDeck ? ` ${ready ? `This deck has ${ready}.` : "This deck has none of them yet."}` : ""}`} onClose={() => onFocus(null)}>
      <ul className={styles.links}>
        {result.links.map((link) => {
          const traced = focus.trace === link.id;
          return (
          <li key={link.id}>
            <button type="button" className={`btn-menu ${styles.link}`} aria-pressed={traced} onClick={() => onFocus({ result: result.id, trace: traced ? undefined : link.id })}>
              <b data-kind={link.kind}>{link.slots.map((slot) => slotText(graph, slot)).join(" + ")}</b> <Known combo={link.combo} standings={standings} />
              {payoffsOf(link.combo).length > 0 && <small>Also gives {payoffsOf(link.combo).join(", ")}</small>}
            </button>
            {traced && <button type="button" className={`btn-action ${styles.act} ${styles.open}`} onClick={() => onFocus({ link: link.id })}>Open this combo</button>}
          </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** What a combo gives beside the thing it is named for. */
function Payoffs({ combo }: { combo: ComboLock }) {
  const payoffs = payoffsOf(combo);
  if (!payoffs.length) return null;
  return (
    <div>
      <p className={styles.quiet}>Also gives</p>
      <ul className={styles.payoffs}>{payoffs.map((text) => <li key={text}>{text}</li>)}</ul>
    </div>
  );
}

/** A confirmed combo this deck already holds: how it works, and whether to keep it. */
function AboutFound({ graph, onFocus, found, link, held, open }: Props & { link: WebLink; held: FoundCombo; open?: string }) {
  return (
    <Panel title={link.name} note="Every card is in this deck, and it isn’t in your combos yet" onClose={() => onFocus(null)}>
      <div className={styles.row}>
        <button type="button" className={`btn-main ${styles.act}`} onClick={() => found!.onSave(held)}>Save to my combos</button>
      </div>
      <div className={styles.check} data-ok=""><strong>Verified combo</strong><p><SourceLink href={held.about.url} says="Listed on" /></p></div>
      <Payoffs combo={link.combo} />
      <section className={styles.slot}>
        {link.cards.map((id) => {
          const card = graph.cards.get(id)!;
          const shown = open === id;
          return (
            <div key={id}>
              <button type="button" className={`btn-menu ${styles.card}`} aria-expanded={shown} onClick={() => onFocus({ link: link.id, card: shown ? undefined : id })}>
                <LinkArt card={card.card} className={styles.art} />
                <span>{card.short}</span>
                <em>{shown ? "Hide text" : "Read"}</em>
              </button>
              {shown && <div className={styles.read}><CardWords name={card.card.name} /></div>}
            </div>
          );
        })}
      </section>
      <section className={styles.how}><strong>How it works</strong><ComboSteps about={held.about} /></section>
    </Panel>
  );
}

/** A guess from card marks: why each card is in it, and whether to keep it. */
function AboutSuggestion({ graph, onFocus, suggestions, link, guess, open }: Props & { link: WebLink; guess: Suggestion; open?: string }) {
  const mutual = isMutual(guess);
  const taken = suggestions!.taken.filter((item) => takenOutOf(guess, item));
  const { reasons } = suggestions!;
  const works = worksIn(guess.combo);
  const said = new Map(link.cards.map((id) => [id, reasons && saidBy(reasons, guess.combo, id, guess)]));
  return (
    <Panel
      title={link.name}
      note={mutual ? "Potential synergy. Each of these benefits from the other" : guess.into ? "More cards for the synergy you kept" : "Potential synergy, from the marks on these cards"}
      onClose={() => onFocus(null)}
    >
      <div className={styles.row}>
        <button type="button" className={`btn-main ${styles.act}`} onClick={() => suggestions!.onKeep(guess)}>{guess.into ? "Add to synergy" : "Keep synergy"}</button>
        <button type="button" className={`btn-action ${styles.act}`} onClick={() => suggestions!.onAdjust(guess)}>Change first</button>
        <button type="button" className={`btn-action ${styles.act}`} onClick={() => suggestions!.onHide(guess)}>Hide</button>
      </div>
      <p className={styles.quiet}>Each card shows the words that put it here. × takes a card out. Read a card to see who it goes with, and mark a pair as wrong.</p>
      {guess.hiddenIn && <p className={styles.quiet}>It comes last because you hid it in {guess.hiddenIn} decks.</p>}
      {guess.more.length > 0 && (
        <div className={styles.rest}>
          <p className={styles.quiet}>Showing {link.cards.length} cards. {guess.more.length} more {guess.more.length === 1 ? "fits" : "fit"} here.</p>
          <div className={styles.row}>
            {guess.more.length > SIDE && <button type="button" className={`btn-action ${styles.act}`} onClick={() => suggestions!.widen(guess, false)}>Show next few</button>}
            <button type="button" className={`btn-action ${styles.act}`} onClick={() => suggestions!.widen(guess, true)}>Show all</button>
          </div>
        </div>
      )}
      {taken.length > 0 && <TakenOutList list={taken} onPutBack={suggestions!.putBack} />}
      <div>
        {link.slots.map((slot, i) => (
          <div key={slot.id}>
            {i > 0 && <p className={styles.and}>{mutual ? "with" : "helps"}</p>}
            <section className={styles.slot} data-many={slot.cards.length > 1 || undefined}>
              {slot.role && <p className={styles.slotHead}><strong>{slot.role}</strong></p>}
              {slot.cards.map((id) => {
                const card = graph.cards.get(id)!;
                const shown = open === id;
                return (
                  <div key={id}>
                    <div className={styles.pick}>
                      <button type="button" className={`btn-menu ${styles.card}`} aria-expanded={shown} onClick={() => onFocus({ link: link.id, card: shown ? undefined : id })}>
                        <LinkArt card={card.card} className={styles.art} />
                        <span>
                          {card.short}
                          <small>{guess.why[id]}</small>
                        </span>
                        <em>{shown ? "Hide text" : "Read"}</em>
                      </button>
                      <button type="button" className={`btn-action ${styles.takeOut}`} aria-label={`Take ${card.card.name} out`} title="Doesn’t belong here" onClick={() => suggestions!.takeOut(guess, id)}>×</button>
                    </div>
                    {!shown && (said.get(id) ? <Quote text={said.get(id)!} limits={reasons!.limits(id, said.get(id)!)} /> : reasons && guess.marks[id] && <p className={styles.unsaid}>Only its mark says so. No words for it were found.</p>)}
                    {shown && (
                      <div className={styles.read}>
                        <CardWords name={card.card.name} />
                        <Pairs
                          title={mutual ? "Goes with" : i === 0 ? "Helps" : "Is helped by"}
                          cards={link.slots[1 - i].cards.filter((other) => works(id, other)).map((other) => graph.cards.get(other)!)}
                          said={(other) => {
                            const pair = i === 0 ? reasons?.because(id, other, mutual ? undefined : guess.id) : reasons?.because(other, id, mutual ? undefined : guess.id);
                            return pair?.fits ? (i === 0 ? pair.to : pair.from) : said.get(other) ?? null;
                          }}
                          limits={(other, line) => reasons?.limits(other, line) ?? []}
                          onApart={(other) => (i === 0 ? suggestions!.takeApart(guess, id, other) : suggestions!.takeApart(guess, other, id))}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          </div>
        ))}
      </div>
    </Panel>
  );
}

/** The cards one card was put beside, and the way to say that one of them doesn't go with it. */
function Pairs({ title, cards, said, limits, onApart }: { title: string; cards: WebCard[]; said: (card: string) => string | null; limits: (card: string, line: string) => Limit[]; onApart: (card: string) => void }) {
  return (
    <section className={styles.pairs} aria-label={title}>
      <p className={styles.slotHead}><strong>{title}</strong></p>
      {cards.map((card) => {
        const words = said(card.id);
        return (
          <div key={card.id}>
            <p>
              <LinkArt card={card.card} className={styles.art} />
              <span>{card.short}</span>
              <button type="button" className={`btn-action ${styles.act}`} aria-label={`${card.card.name} is wrong here`} title="These two don’t go together" onClick={() => onApart(card.id)}>Wrong</button>
            </p>
            {words && <Quote text={words} limits={limits(card.id, words)} />}
          </div>
        );
      })}
    </section>
  );
}

/** Cards that don't belong in a suggestion, each with the way back. */
function TakenOutList({ list, onPutBack }: { list: TakenCard[]; onPutBack: (item: TakenCard) => void }) {
  return (
    <section className={styles.taken} aria-label="Taken out">
      <p className={styles.quiet}>Taken out of this synergy in all your decks</p>
      {list.map((item) => (
        <p key={takenKey(item)}>
          <span>{item.name}</span>
          <button type="button" className={`btn-action ${styles.act}`} aria-label={`Put ${item.name} back`} onClick={() => onPutBack(item)}>Put back</button>
        </p>
      ))}
    </section>
  );
}

/** Saved when people leave the field, so a half-typed word doesn't go to the account. */
function Note({ slot, onSave }: { slot: WebSlot; onSave: (note: string) => void }) {
  const [text, setText] = useState(slot.note);
  return (
    <textarea
      className={styles.note}
      rows={1}
      value={text}
      placeholder="Say what it does here"
      aria-label={`What ${slot.role || "this part"} does here`}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text.trim() !== slot.note && onSave(text.trim())}
    />
  );
}

function AboutCard({ graph, standings, onFocus, onStart, onOpen, onAdd, card }: Props & { card: WebCard }) {
  return (
    <Panel title={card.card.name} art={<LinkArt card={card.card} className={styles.bigArt} />} onClose={() => onFocus(null)}>
      <CardWords name={card.card.name} />
      <div className={styles.row}>
        <button type="button" className={`btn-main ${styles.act}`} onClick={() => onStart(card.card)}>Link to…</button>
        {onAdd && card.missing && <button type="button" className={`btn-action ${styles.act}`} onClick={() => onAdd(card.card)}>Add to deck</button>}
        {onOpen && <button type="button" className={`btn-action ${styles.act}`} onClick={() => onOpen(card.card)}>Open card</button>}
      </div>
      <ul className={styles.links}>
        {linksOf(graph, card.id).map((link) => {
          const slot = slotOf(link, card.id)!;
          const beside = slot.choices.find((cards) => cards.includes(card.id))!.filter((id) => id !== card.id).map((id) => shortOf(graph, id));
          const others = [...beside, ...link.slots.filter((item) => item !== slot).map((item) => slotText(graph, item))];
          return (
            <li key={link.id}>
              <button type="button" className={`btn-menu ${styles.link}`} onClick={() => onFocus({ link: link.id })}>
                <b data-kind={link.kind}>{link.name}</b> <Known combo={link.combo} standings={standings} />
                {(slot.role || slot.note) && <span>{[slot.role, slot.note].filter(Boolean).join(". ")}</span>}
                {others.length > 0 && <small>With {others.join(", and ")}</small>}
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
