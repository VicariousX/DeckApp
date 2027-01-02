import { useMemo, useState } from "react";
import { ENOUGH, TYPICAL, deckSynergy, type DeckTheme } from "../lib/deckSynergy";
import { useCatalog } from "../hooks/useCatalog";
import { combosIn, type MarkedCombo } from "../lib/comboPlan";
import type { ComboCard, ComboLock } from "../lib/combos";
import type { TakenOut } from "../lib/takenOut";
import type { CommunityMark } from "../lib/synergy/engine";
import styles from "./DeckSynergyCard.module.css";

const THEMES_SHOWN = 5;
const ALONE_SHOWN = 12;

type Props = {
  cards: ComboCard[];
  /** Null until they are in. */
  marks: CommunityMark[] | null;
  failed: boolean;
  busy: boolean;
  /** Reads the marks again. */
  onRefresh: () => void;
  /** The person's own links count too. */
  mine?: ComboLock[];
  /** What they took out of suggestions counts for nothing here either. */
  out?: TakenOut[];
  onOpen?: (card: ComboCard) => void;
  /** Goes to the web, at this theme when it is on it. */
  onWeb?: (theme?: string) => void;
  /** Opens one of the person's combos. */
  onCombo?: (id: string) => void;
};

/** How much the deck works together, with the themes and cards behind the number. */
export function DeckSynergyCard({ cards, marks, failed, busy, onRefresh, mine, out, onOpen, onWeb, onCombo }: Props) {
  const catalog = useCatalog();
  const found = useMemo(() => marks && deckSynergy(cards, marks, mine, out), [cards, marks, mine, out, catalog]);
  const combos = useMemo(
    () => new Map([...(found?.themes ?? []), ...(found?.minor ?? [])].map((theme) => [theme.id, combosIn(theme.id, mine ?? [], cards)])),
    [found, mine, cards]
  );
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  let body;
  if (!found) {
    body = <p className={styles.note}>{failed ? "The card marks could not be loaded. Check your connection, then refresh." : "Looking at how the cards work together…"}</p>;
  } else if (found.cards < ENOUGH) {
    body = <p className={styles.note}>Add at least {ENOUGH} nonland cards to see how well they work together.</p>;
  } else {
    const themes = found.themes.slice(0, THEMES_SHOWN);
    const most = Math.max(...themes.map((theme) => theme.count), ...found.minor.map((theme) => theme.count), 1);
    const { minor } = found;
    const alone = all ? found.alone : found.alone.slice(0, ALONE_SHOWN);
    body = (
      <>
        <div className={styles.top}>
          <strong className={styles.score}>{found.score}%</strong>
          <div className={styles.about}>
            <div className={styles.scale} aria-hidden="true">
              <i className={styles.typical} style={{ left: `${TYPICAL.low}%`, width: `${TYPICAL.high - TYPICAL.low}%` }} />
              <i className={styles.fill} style={{ width: `${found.score}%` }} />
            </div>
            <p className={styles.note}>How much the deck’s cards work together. It isn’t a power meter, and it’s only as accurate as the links behind it.</p>
          </div>
        </div>
        {found.connected > 0 && <div className={styles.trust}>
          <p>
            {found.verified > 0 && <><strong>{found.verified} of {found.connected}</strong> connected cards are in links you made or kept. </>}
            {found.verified < found.connected && `${found.verified > 0 ? "The rest are" : "These connections are"} worked out from card marks and can be wrong.`}
            {onWeb && found.verified < found.connected && " Keep the potential synergies that are right, and they count in all your decks."}
          </p>
          {onWeb && found.verified < found.connected && <button type="button" className={`btn-action ${styles.more}`} onClick={() => onWeb()}>Check potential synergies</button>}
        </div>}
        <details className={styles.how}>
          <summary>How to read this</summary>
          <ul>
            <li>At 100%, every nonland card works with at least three others in the deck. Removal, mana and other staples rarely do, so a great deck won’t get there.</li>
            <li>Two cards work together when one does something the other rewards. One makes tokens, for example, and the other does something when creatures enter.</li>
            <li>This only counts for the themes the deck leans on, listed below. Any pile of cards has a few matches by luck. Links you made or kept always count.</li>
            <li>Of 39 public Commander decks we tried, half landed between {TYPICAL.low}% and {TYPICAL.high}%, between the two lines above.</li>
            <li>A low score isn’t a fault. Some decks don’t rely on synergy, and some have a plan the card marks don’t cover yet. Links you make fill that in.</li>
          </ul>
        </details>
        <div className={styles.columns}>
          <div className={styles.block}>
            <h4 className={styles.heading}>Themes it leans on</h4>
            {!themes.length && <p className={styles.note}>No clear theme found. The deck may not lean on synergy, or its plan is one the card marks don’t cover.</p>}
            <Themes list={themes} {...{ combos, most, open, setOpen, onOpen, onWeb, onCombo }} />
            {minor.length > 0 && (
              <>
                <h4 className={styles.heading}>Smaller themes</h4>
                <Themes list={minor} {...{ combos, most, open, setOpen, onOpen, onWeb, onCombo }} />
              </>
            )}
          </div>
          <div className={styles.block}>
            {found.core.length > 0 && (
              <>
                <h4 className={styles.heading}>Holding it together</h4>
                <Cards cards={found.core} onOpen={onOpen} />
              </>
            )}
            {found.alone.length > 0 && (
              <>
                <h4 className={styles.heading}>On their own ({found.alone.length})</h4>
                <p className={styles.note}>Little or nothing here works with these. That’s normal for removal, mana and other staples.</p>
                <Cards cards={alone} onOpen={onOpen} />
                {found.alone.length > ALONE_SHOWN && (
                  <button type="button" className={`btn-menu ${styles.more}`} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${found.alone.length}`}</button>
                )}
              </>
            )}
          </div>
        </div>
      </>
    );
  }

  return (
    <section className={styles.card} aria-labelledby="deck-synergy">
      <header className={styles.head}>
        <h3 id="deck-synergy" className={styles.title}>Synergy</h3>
        <button type="button" className={`btn-action ${styles.more}`} disabled={busy} title="Read the card marks again" onClick={onRefresh}>{busy ? "Refreshing…" : "Refresh"}</button>
      </header>
      {body}
    </section>
  );
}

type InTheme = ReturnType<typeof combosIn>;
type ThemesProps = { list: DeckTheme[]; combos: Map<string, InTheme>; most: number; open: string | null; setOpen: (id: string | null) => void } & Pick<Props, "onOpen" | "onWeb" | "onCombo">;

function Themes({ list: themes, combos, most, open, setOpen, onOpen, onWeb, onCombo }: ThemesProps) {
  return (
    <ul className={styles.themes}>
      {themes.map((theme) => (
        <li key={theme.id}>
          <button type="button" className={`btn-menu ${styles.theme}`} aria-expanded={open === theme.id} onClick={() => setOpen(open === theme.id ? null : theme.id)}>
            <span>{theme.name}{says(combos.get(theme.id))}</span>
            <i className={styles.bar} aria-hidden="true"><i style={{ width: `${(theme.count / most) * 100}%` }} /></i>
            <small>{theme.count} cards</small>
          </button>
          {open === theme.id && <Members theme={theme} combos={combos.get(theme.id)} onOpen={onOpen} onWeb={onWeb} onCombo={onCombo} />}
        </li>
      ))}
    </ul>
  );
}

function says(combos?: InTheme) {
  const count = new Set([...(combos?.feeds ?? []), ...(combos?.gains ?? [])].map(({ combo }) => combo.id)).size;
  return count > 0 && <em className={styles.has}> {count} {count === 1 ? "combo" : "combos"}</em>;
}

function Members({ theme, combos, onOpen, onWeb, onCombo }: { theme: DeckTheme; combos?: InTheme } & Pick<Props, "onOpen" | "onWeb" | "onCombo">) {
  return (
    <div className={styles.members}>
      {theme.feeds.length + (combos?.feeds.length ?? 0) > 0 && <p className={styles.side}>Cause</p>}
      <ComboChips combos={combos?.feeds} onCombo={onCombo} />
      <Cards cards={theme.feeds} onOpen={onOpen} />
      {theme.gains.length + (combos?.gains.length ?? 0) > 0 && <p className={styles.side}>Benefit</p>}
      <ComboChips combos={combos?.gains} onCombo={onCombo} />
      <Cards cards={theme.gains} onOpen={onOpen} />
      {onWeb && <button type="button" className={`btn-action ${styles.more} ${styles.web}`} onClick={() => onWeb(theme.id)}>Open the web</button>}
    </div>
  );
}

/** The person's combos beside the cards, in the color combos have on the web. */
export function ComboChips({ combos, onCombo }: { combos?: MarkedCombo[]; onCombo?: (id: string) => void }) {
  if (!combos?.length) return null;
  return (
    <ul className={styles.cards}>
      {combos.map(({ combo, missing }) => (
        <li key={combo.id}>
          <button type="button" className={`btn-action ${styles.chip} ${styles.comboChip}`} title="Open this combo" onClick={() => onCombo?.(combo.id)}>
            <b>Combo</b>
            <span>{combo.name || "Untitled"}</span>
            {missing > 0 && <small>{missing} missing</small>}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Cards({ cards, onOpen }: { cards: ComboCard[]; onOpen?: (card: ComboCard) => void }) {
  if (!cards.length) return null;
  return (
    <ul className={styles.cards}>
      {cards.map((card) => (
        <li key={card.oracle_id}>
          <button type="button" className={`btn-action ${styles.chip}`} onClick={() => onOpen?.(card)}>{card.name.split(" // ")[0]}</button>
        </li>
      ))}
    </ul>
  );
}
