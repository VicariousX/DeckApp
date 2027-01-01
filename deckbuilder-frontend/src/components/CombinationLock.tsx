import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { choicesOf, toggleLink, type ComboCard, type ComboColumn, type ComboLock } from "../lib/combos";
import { roleOf } from "../lib/links";
import { clashesIn, hasSwaps, waysOf, worksIn, worksWithText } from "../lib/ways";
import { shortName } from "../lib/web/graph";
import { LinkArt } from "./LinkArt";
import { WorksWith } from "./web/WorksWith";
import styles from "./CombinationLock.module.css";

/** More pictures than this say less than the arrows do. */
const PICTURES = 48;

const wrap = (n: number, size: number) => ((n % size) + size) % size;
/** The choice a reel shows, as its place among the choices. `face` is kept as the place of a card. */
const spotOf = (part: ComboColumn) => {
  const card = part.cards[wrap(part.face || 0, part.cards.length)];
  return choicesOf(part).findIndex((choice) => choice.includes(card));
};
const shownOn = (part: ComboColumn) => choicesOf(part)[spotOf(part)];

type Props = {
  combo: ComboLock;
  onUpdate: (change: (combo: ComboLock) => ComboLock) => void;
  onOpen: (card: ComboCard) => void;
  onContext: (e: MouseEvent, card: ComboCard) => void;
};

/**
 * One reel for every part, set to one choice each. It opens when the cards showing go together, and
 * otherwise says which two don't, so that can be corrected or turned past.
 */
export function CombinationLock({ combo, onUpdate, onOpen, onContext }: Props) {
  const [about, setAbout] = useState<string | null>(null);
  /** The reel turned last holds the card people want to keep. */
  const [turned, setTurned] = useState<string | null>(null);
  const parts = combo.columns.filter((part) => part.cards.length > 0);
  const works = useMemo(() => worksIn(combo), [combo]);
  const ways = useMemo(() => waysOf(combo), [combo]);
  const faces = parts.map(shownOn);
  const cards = faces.flat();
  const clashes = clashesIn(cards, works);
  const opens = parts.length > 1 && !clashes.length;
  const swaps = hasSwaps(combo);
  const at = ways.findIndex((way) => way.length === cards.length && way.every((card, i) => card.oracle_id === cards[i].oracle_id));
  const asked = parts.find((part) => part.id === about);

  if (parts.length < 2) return <p className={styles.quiet}>Add a second part with Edit to try combinations.</p>;

  function turn(partId: string, face: number) {
    setTurned(partId);
    onUpdate((now) => ({ ...now, columns: now.columns.map((part) => (part.id === partId ? { ...part, face } : part)) }));
  }

  function show(way: ComboCard[]) {
    const next = new Map(parts.map((part) => [part.id, part.cards.findIndex((card) => way.some((other) => other.oracle_id === card.oracle_id))]));
    onUpdate((now) => ({ ...now, columns: now.columns.map((part) => (next.has(part.id) ? { ...part, face: next.get(part.id)! } : part)) }));
  }

  /** The way that keeps the card just turned to, and then as many others as it can. */
  function nearest() {
    const kept = (way: ComboCard[]) => faces.reduce((n, face, i) => n + (!face.every((card) => way.includes(card)) ? 0 : parts[i].id === turned ? parts.length : 1), 0);
    show(ways.reduce((best, way) => (kept(way) > kept(best) ? way : best)));
  }

  const step = (by: number) => show(ways[at < 0 ? (by > 0 ? 0 : ways.length - 1) : wrap(at + by, ways.length)]);

  return (
    <div className={styles.lock}>
      <div className={styles.status} data-opens={opens || undefined} role="status">
        <svg viewBox="0 0 24 24" aria-hidden>
          <path className={styles.shackle} d="M7 11V7a5 5 0 0 1 10 0v4" />
          <rect x="4" y="11" width="16" height="10" rx="2.5" />
        </svg>
        {opens ? (
          <p><strong>{combo.name.trim() || "They work together"}</strong><span>{cards.map((card) => shortName(card.name)).join(" + ")}</span></p>
        ) : (
          <>
            <p>
              <strong>Not together</strong>
              <span>{shortName(clashes[0][0].name)} doesn’t work with {shortName(clashes[0][1].name)}</span>
            </p>
            <div className={styles.fixes}>
              <button type="button" className={`btn-action ${styles.act}`} onClick={() => onUpdate((now) => toggleLink(now, clashes[0][0].oracle_id, clashes[0][1].oracle_id))}>
                They do work
              </button>
              {ways.length > 0 && <button type="button" className={`btn-main ${styles.act}`} onClick={nearest}>Show one that works</button>}
            </div>
          </>
        )}
      </div>

      <div className={styles.reels} data-opens={opens || undefined}>
        {parts.map((part, i) => (
          <Reel
            key={part.id}
            part={part}
            fits={(card) => faces.every((face, j) => j === i || face.every((other) => works(other.oracle_id, card.oracle_id)))}
            onTurn={(face) => turn(part.id, face)}
            onOpen={onOpen}
            onContext={onContext}
            pairs={swaps ? worksWithText(combo, faces[i][0].oracle_id) : ""}
            asked={part.id === about}
            onPairs={() => setAbout(part.id === about ? null : part.id)}
          />
        ))}
      </div>

      {swaps && asked && (
        <section className={styles.pairs}>
          {shownOn(asked).map((card) => (
            <Fragment key={card.oracle_id}>
              <h3>{card.name}</h3>
              <WorksWith combo={combo} card={card.oracle_id} onUpdate={onUpdate} />
            </Fragment>
          ))}
        </section>
      )}

      {swaps && (
        <section className={styles.ways}>
          <div className={styles.stepper}>
            <button type="button" className={`btn-icon ${styles.arrow}`} aria-label="Previous way" disabled={!ways.length} onClick={() => step(-1)}>‹</button>
            <span>{!ways.length ? "No way works yet" : at < 0 ? `${ways.length} ${ways.length === 1 ? "way works" : "ways work"}` : `Way ${at + 1} of ${ways.length}`}</span>
            <button type="button" className={`btn-icon ${styles.arrow}`} aria-label="Next way" disabled={!ways.length} onClick={() => step(1)}>›</button>
          </div>
          <ul>
            {ways.slice(0, PICTURES).map((way, i) => (
              <li key={way.map((card) => card.oracle_id).join()}>
                <button type="button" className={`btn-choice ${styles.way}`} aria-pressed={i === at} aria-label={way.map((card) => card.name).join(" and ")} title={way.map((card) => card.name).join(" + ")} onClick={() => show(way)}>
                  {way.map((card, j) => <LinkArt key={j} card={card} className={styles.art} />)}
                </button>
              </li>
            ))}
          </ul>
          {ways.length > PICTURES && <p className={styles.quiet}>The arrows reach the other {ways.length - PICTURES}.</p>}
        </section>
      )}
    </div>
  );
}

function Reel({ part, fits, onTurn, onOpen, onContext, pairs, asked, onPairs }: {
  part: ComboColumn;
  fits: (card: ComboCard) => boolean;
  onTurn: (face: number) => void;
  onOpen: (card: ComboCard) => void;
  onContext: (e: MouseEvent, card: ComboCard) => void;
  pairs: string;
  asked: boolean;
  onPairs: () => void;
}) {
  const choices = choicesOf(part);
  const size = choices.length;
  const face = spotOf(part);
  const turns = size > 1;
  // Counts on past the last card, so the reel keeps rolling the way it was turned.
  const [spot, setSpot] = useState(face);
  const [pull, setPull] = useState(0);
  const hold = useRef<{ y: number; moved: boolean } | null>(null);
  const rolled = useRef(false);
  const reel = useRef<HTMLDivElement>(null);
  if (wrap(spot, size) !== face) {
    const ahead = wrap(face - spot, size);
    setSpot(spot + (ahead > size / 2 ? ahead - size : ahead));
  }

  function roll(by: number) {
    if (!turns) return;
    setSpot(spot + by);
    onTurn(part.cards.indexOf(choices[wrap(spot + by, size)][0]));
  }

  const latest = useRef(roll);
  useLayoutEffect(() => {
    latest.current = roll;
  });
  // React's own wheel handler can't stop the page from scrolling along.
  useEffect(() => {
    const el = reel.current;
    if (!el || !turns) return;
    let last = 0;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      if (e.timeStamp - last < 170) return;
      last = e.timeStamp;
      latest.current(e.deltaY > 0 ? 1 : -1);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [turns]);

  function move(e: PointerEvent) {
    const from = hold.current;
    if (!from) return;
    const by = e.clientY - from.y;
    if (!from.moved) {
      if (Math.abs(by) <= 6) return;
      // Capturing on press would send the click to the reel, and the card could not be opened.
      from.moved = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    setPull(by);
  }

  function drop() {
    const moved = hold.current?.moved;
    hold.current = null;
    rolled.current = Boolean(moved);
    setPull(0);
    if (moved && Math.abs(pull) > 36) roll(pull > 0 ? -1 : 1);
  }

  function keys(e: KeyboardEvent) {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    roll(e.key === "ArrowUp" ? -1 : 1);
  }

  const current = choices[face].map((card) => card.name).join(" + ");
  const role = roleOf(part);
  return (
    <div className={styles.part}>
      <p className={styles.head}>
        <strong>{role || (turns ? "One of these" : "This card")}</strong>
        {turns && <span>{face + 1} of {size}</span>}
      </p>
      <div
        ref={reel}
        className={styles.reel}
        data-turns={turns || undefined}
        data-held={pull ? "" : undefined}
        role="group"
        tabIndex={turns ? 0 : undefined}
        aria-label={`${role || "Part"}: ${current}${turns ? ". Up and down arrows turn it" : ""}`}
        onKeyDown={keys}
        onPointerDown={(e) => {
          rolled.current = false;
          if (turns && e.button === 0) hold.current = { y: e.clientY, moved: false };
        }}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerCancel={drop}
      >
        {(turns ? [-2, -1, 0, 1, 2] : [0]).map((by) => {
          const choice = choices[wrap(spot + by, size)];
          return choice.map((card, i) => (
            <button
              key={`${spot + by}|${i}`}
              type="button"
              className={styles.face}
              style={{ transform: `translateY(calc(${by} * (100% + 0.5rem) + ${pull}px))`, ...(choice.length > 1 && { ["--at" as string]: i, ["--of" as string]: choice.length }) }}
              data-half={choice.length > 1 || undefined}
              data-front={by === 0 || undefined}
              data-off={!fits(card) || undefined}
              tabIndex={by === 0 ? 0 : -1}
              aria-hidden={by === 0 ? undefined : true}
              aria-label={by === 0 ? `Open ${card.name}` : undefined}
              onDragStart={(e) => e.preventDefault()}
              onClick={() => {
                if (rolled.current) rolled.current = false;
                else if (by === 0) onOpen(card);
                else roll(by);
              }}
              onContextMenu={(e) => onContext(e, card)}
            >
              {card.image ? <img src={card.image} alt="" draggable={false} /> : <span>{card.name}</span>}
            </button>
          ));
        })}
      </div>
      <p className={styles.name} title={current}>{current}</p>
      {pairs && <button type="button" className={`btn-choice ${styles.about}`} aria-pressed={asked} onClick={onPairs}>{pairs}</button>}
    </div>
  );
}
