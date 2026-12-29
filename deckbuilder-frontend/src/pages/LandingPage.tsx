import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { getDisplayName } from "../auth/userDisplay";
import { getLastViewedDeck } from "../lib/deckPreferences";
import { Button } from "../components/Button";
import { AmbientBackdrop } from "../components/AmbientBackdrop";
import styles from "./LandingPage.module.css";
import transitions from "../styles/pageTransitions.module.css";

const WELCOME_NOTES = [
  "Enjoy!",
  "Good hunting.",
  "Shuffle up.",
  "Make it spicy.",
  "Brew something weird.",
  "Trust the pile.",
  "Draw first.",
  "Have fun with it.",
  "Go again.",
  "Keep the spark.",
];

export function LandingPage() {
  const { user } = useAuth();
  const displayName = getDisplayName(user);
  const lastDeck = useMemo(() => getLastViewedDeck(), []);
  const lastResults = useMemo(() => {
    try {
      return localStorage.getItem("deckapp.lastResults") || "";
    } catch {
      return "";
    }
  }, []);
  const welcomeNote = useMemo(
    () => WELCOME_NOTES[Math.floor(Math.random() * WELCOME_NOTES.length)],
    []
  );

  return (
    <>
      <AmbientBackdrop />
      <div className={`${styles.landing} ${transitions.landingEnter}`}>
        <div className={styles.glow} aria-hidden />

        <div className={styles.hero}>
          <p className={styles.eyebrow}>
            <span className={styles.deck} data-logo="deck">Deck</span>
            <span className={styles.app} data-logo="app">App</span>
          </p>
          <h1 className={styles.title}>
            Build better
            <span className={styles.titleAccent}> Magic </span>
            decks
          </h1>
          <p className={styles.subtitle}>
            {user ? (
              <>
                Welcome back,{" "}
                <Link to="/login" className={styles.titleAccent}>
                  {displayName}
                </Link>
                . {welcomeNote}
              </>
            ) : (
              "Search the full card pool, study public lists, and shape your next brew — all in one place."
            )}
          </p>
        </div>

        {(lastDeck || lastResults) && (
          <section className={styles.continue} aria-label="Continue">
            {lastDeck && (
              <Button to={`/deck/${lastDeck.id}`} kind="main" className={styles.continueMain}>
                Continue {lastDeck.name}
              </Button>
            )}
            {lastResults && (
              <Button to={lastResults} kind="action" className={styles.continueSide}>
                Last results
              </Button>
            )}
          </section>
        )}

        <section className={styles.searchPanel} aria-label="Search">
          <h2 className={styles.sectionTitle}>Search</h2>
          <div className={styles.modes}>
            <Link to="/search?mode=simple" className={`btn-menu ${styles.mode}`}>
              <span className={styles.modeCopy}>
                <strong>Simple</strong>
                <span>Filters for color, type, and text</span>
              </span>
              <em className={styles.go} aria-hidden>→</em>
            </Link>
            <Link to="/search?mode=standard" className={`btn-menu ${styles.mode}`}>
              <span className={styles.modeCopy}>
                <strong>Standard</strong>
                <span>Look up a card by name</span>
              </span>
              <em className={styles.go} aria-hidden>→</em>
            </Link>
            <Link to="/search?mode=advanced" className={`btn-menu ${styles.mode}`}>
              <span className={styles.modeCopy}>
                <strong>Advanced</strong>
                <span>Write a Scryfall query</span>
              </span>
              <em className={styles.go} aria-hidden>→</em>
            </Link>
            <Link to="/search?mode=explore" className={`btn-menu ${styles.mode}`}>
              <span className={styles.modeCopy}>
                <strong>Explore</strong>
                <span>A scrolling mix of cards</span>
              </span>
              <em className={styles.go} aria-hidden>→</em>
            </Link>
          </div>
        </section>

        <div className={styles.split}>
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>My</h2>
            <Button to="/login" kind="menu" className={styles.lead}>
              {user ? "Profile" : "Log in"}
            </Button>
            <div className={styles.links}>
              <Button to="/my-decks" kind="menu" className={styles.link}>Decks</Button>
              <Button to="/drawers" kind="menu" className={styles.link}>Drawers</Button>
              <Button to="/collections" kind="menu" className={styles.link}>Collections</Button>
              <Button to="/combos" kind="menu" className={styles.link}>Combos</Button>
            </div>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Community</h2>
            <a href="https://discord.com/invite/placeholder" className={`${styles.lead} btn-menu`} target="_blank" rel="noreferrer">
              Discord
            </a>
            <div className={styles.links}>
              <Button to="/social" kind="menu" className={styles.link}>Social</Button>
              <Button to="/formats" kind="menu" className={styles.link}>Formats</Button>
              <Button to="/decks" kind="menu" className={styles.link}>Decks</Button>
            </div>
          </section>
        </div>

        {!user && (
          <p className={styles.footerHint}>
            <Link to="/login" className={styles.inlineLink}>
              Log in
            </Link>{" "}
            to save decks and preferences.
          </p>
        )}
      </div>
    </>
  );
}