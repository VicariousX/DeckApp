import { useMemo, useState } from "react";
import { ENOUGH, TYPICAL, deckSynergy, type DeckTheme } from "../lib/deckSynergy";
import type { ComboCard, ComboLock } from "../lib/combos";
import type { CommunityMark } from "../lib/synergy/engine";
import styles from "./DeckSynergyCard.module.css";

/** Weaker than this is more likely chance than a plan. */
const CLEAR = 0.3;
const THEMES_SHOWN = 5;
const ALONE_SHOWN = 12;

type Props = {
  cards: ComboCard[];
  /** Null until they are in. */
  marks: CommunityMark[] | null;
  failed: boolean;
  /** The person's own links count too. */
  mine?: ComboLock[];
  onOpen?: (card: ComboCard) => void;
  /** Goes to the web, at this theme when it is on it. */
  onWeb?: (theme?: string) => void;
};

/** How much the deck works together, with the themes and cards behind the number. */
export function DeckSynergyCard({ cards, marks, failed, mine, onOpen, onWeb }: Props) {
  const found = useMemo(() => marks && deckSynergy(cards, marks, mine), [cards, marks, mine]);
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  let body;
  if (!found) {
    body = <p className={styles.note}>{failed ? "The card marks could not be loaded. Check your connection and open this tab again." : "Looking at how the cards work together…"}</p>;
  } else if (found.cards < ENOUGH) {
    body = <p className={styles.note}>Add at least {ENOUGH} nonland cards to see how well they work together.</p>;
  } else {
    const themes = found.themes.filter((theme) => theme.strength >= CLEAR).slice(0, THEMES_SHOWN);
    const most = Math.max(...themes.map((theme) => theme.count), 1);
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
        <div className={styles.trust}>
          <p>
            {found.verified > 0 ? <><strong>{found.verified} of {found.connected}</strong> connected cards are in links you made or kept. The rest are</> : "These connections are"} worked out from card marks and can be wrong.
            {onWeb && found.verified < found.connected && " Keep the suggestions that are right, and they count in all your decks."}
          </p>
          {onWeb && found.verified < found.connected && <button type="button" className={`btn-action ${styles.more}`} onClick={() => onWeb()}>Check suggestions</button>}
        </div>
        <details className={styles.how}>
          <summary>How to read this</summary>
          <ul>
            <li>At 100%, every nonland card has three or more partners. Removal, mana and other staples rarely do, so a great deck won’t get there.</li>
            <li>Partners count when they share a theme this deck has more of than most decks, or when you linked them yourself.</li>
            <li>Of 39 public Commander decks we tried, half landed between {TYPICAL.low}% and {TYPICAL.high}%, between the two lines above.</li>
            <li>A low score can mean the deck’s plan is one the card marks don’t cover yet. Links you make fill that in.</li>
          </ul>
        </details>
        <div className={styles.columns}>
          <div className={styles.block}>
            <h4 className={styles.heading}>Built around</h4>
            {!themes.length && <p className={styles.note}>No clear theme found. The deck’s plan may be one the card marks don’t cover.</p>}
            <ul className={styles.themes}>
              {themes.map((theme) => (
                <li key={theme.id}>
                  <button type="button" className={`btn-menu ${styles.theme}`} aria-expanded={open === theme.id} onClick={() => setOpen(open === theme.id ? null : theme.id)}>
                    <span>{theme.name}</span>
                    <i className={styles.bar} aria-hidden="true"><i style={{ width: `${(theme.count / most) * 100}%` }} /></i>
                    <small>{theme.count} cards</small>
                  </button>
                  {open === theme.id && <Members theme={theme} onOpen={onOpen} onWeb={onWeb} />}
                </li>
              ))}
            </ul>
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
      <h3 id="deck-synergy" className={styles.title}>Synergy</h3>
      {body}
    </section>
  );
}

function Members({ theme, onOpen, onWeb }: { theme: DeckTheme } & Pick<Props, "onOpen" | "onWeb">) {
  return (
    <div className={styles.members}>
      {theme.feeds.length > 0 && <p className={styles.side}>Feeds it</p>}
      <Cards cards={theme.feeds} onOpen={onOpen} />
      {theme.gains.length > 0 && <p className={styles.side}>Gains from it</p>}
      <Cards cards={theme.gains} onOpen={onOpen} />
      {onWeb && <button type="button" className={`btn-action ${styles.more} ${styles.web}`} onClick={() => onWeb(theme.id)}>Open the web</button>}
    </div>
  );
}

function Cards({ cards, onOpen }: { cards: ComboCard[]; onOpen?: (card: ComboCard) => void }) {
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
