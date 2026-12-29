import { setCardPrefs, useCardPrefs } from "../lib/cardPrefs";
import { HapticToggle } from "./HapticToggle";
import { PillSwitch } from "./PillSwitch";
import styles from "./CardSettings.module.css";

function Drawing({ tray }: { tray: boolean }) {
  return (
    <svg className={styles.drawing} viewBox="0 0 64 64" aria-hidden>
      {tray ? (
        <path className={styles.toolPart} d="M14 44h36v8a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4z" />
      ) : (
        <path className={styles.toolPart} d="M44 12h8a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4h-8z" />
      )}
      <rect className={styles.cardPart} x={tray ? 14 : 10} y={tray ? 2 : 6} width="36" height="48" rx="4" />
      {[0, 1, 2].map((n) => (
        <circle key={n} className={styles.dot} cx={tray ? 23 + n * 9 : 51} cy={tray ? 53 : 20 + n * 10} r="1.8" />
      ))}
    </svg>
  );
}

/** Settings > Cards */
export function CardSettings() {
  const prefs = useCardPrefs();
  return (
    <div className={styles.page}>
      <section className={styles.part}>
        <h2>Card tools</h2>
        <p>Point at a card to slide its tools out. On a phone, tap once for the tools and again to open the card.</p>
        <div className={styles.looks} role="group" aria-label="Where a card's tools slide out">
          {(["rail", "tray"] as const).map((id) => (
            <button
              key={id}
              type="button"
              className="btn-choice"
              aria-pressed={prefs.tools === id}
              onClick={() => setCardPrefs({ tools: id })}
            >
              <Drawing tray={id === "tray"} />
              {id === "rail" ? "Rail on the side" : "Tray below"}
            </button>
          ))}
        </div>
      </section>
      <section className={styles.part}>
        <h2>On phones</h2>
        <div><HapticToggle /></div>
      </section>
      <p className={styles.where}>These are kept on this device.</p>
    </div>
  );
}

/** Settings > Decks */
export function DeckSettings() {
  const prefs = useCardPrefs();
  return (
    <div className={styles.page}>
      <section className={styles.part}>
        <h2>Cards added from other pages</h2>
        <p>What happens the next time you open a deck that got cards from search, Explore or a card page.</p>
        <div><PillSwitch checked={prefs.reviewNew} onChange={(on) => setCardPrefs({ reviewNew: on })} label="Review the new cards first" /></div>
        <div><PillSwitch checked={prefs.markNew} onChange={(on) => setCardPrefs({ markNew: on })} label="Highlight them in the deck" /></div>
      </section>
      <p className={styles.where}>These are kept on this device.</p>
    </div>
  );
}
