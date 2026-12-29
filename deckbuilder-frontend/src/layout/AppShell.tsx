import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { AmbientBackdrop } from "../components/AmbientBackdrop";
import { Button } from "../components/Button";
import { Logo } from "../components/Logo";
import { SettingsButton, SettingsDrawer } from "../components/SettingsDrawer";
import { useAuth } from "../auth/AuthProvider";
import { getDisplayName } from "../auth/userDisplay";
import { getLastViewedDeck } from "../lib/deckPreferences";
import { placeKey } from "./siteMap";
import styles from "./AppShell.module.css";

const LAST_RESULTS = "deckapp.lastResults";

function readStored(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

export function AppShell() {
  const { user } = useAuth();
  const name = getDisplayName(user);
  const location = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  const [myOpen, setMyOpen] = useState(false);
  const [communityOpen, setCommunityOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const isPlay = location.pathname.startsWith("/play");
  const [playNavHidden, setPlayNavHidden] = useState(
    () => localStorage.getItem("deckapp.playHideNav") === "1"
  );
  const [lastDeck, setLastDeck] = useState(() => getLastViewedDeck());
  const [lastResults, setLastResults] = useState(() => readStored(LAST_RESULTS, ""));
  const searchRef = useRef<HTMLDivElement>(null);
  const myRef = useRef<HTMLDivElement>(null);
  const communityRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const header = headerRef.current;
    // The bar itself: it is fixed, so the wrapper around it has no height.
    const tabs = sheetRef.current?.querySelector("nav") ?? null;
    const write = () => {
      document.documentElement.style.setProperty("--app-header-h", `${header?.offsetHeight ?? 0}px`);
      const shown = Boolean(tabs && getComputedStyle(tabs).display !== "none");
      document.documentElement.style.setProperty("--app-tab-h", `${shown ? tabs?.offsetHeight ?? 0 : 0}px`);
    };
    write();
    const ro = new ResizeObserver(write);
    if (header) ro.observe(header);
    if (tabs) ro.observe(tabs);
    const mq = window.matchMedia("(max-width: 900px)");
    mq.addEventListener("change", write);
    window.addEventListener("resize", write);
    return () => {
      ro.disconnect();
      mq.removeEventListener("change", write);
      window.removeEventListener("resize", write);
    };
  }, []);

  useEffect(() => {
    setSearchOpen(false);
    setMyOpen(false);
    setCommunityOpen(false);
    setLastDeck(getLastViewedDeck());
    const path = `${location.pathname}${location.search}`;
    try {
      if (location.pathname.startsWith("/search/results")) {
        localStorage.setItem(LAST_RESULTS, path);
        setLastResults(path);
      }
    } catch {
      /* ignore */
    }
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!isPlay) {
      document.body.classList.remove("play-nav-hidden");
      return;
    }
    document.body.classList.toggle("play-nav-hidden", playNavHidden);
    localStorage.setItem("deckapp.playHideNav", playNavHidden ? "1" : "0");
    return () => document.body.classList.remove("play-nav-hidden");
  }, [isPlay, playNavHidden]);

  const modeParam = new URLSearchParams(location.search).get("mode");
  const onSearchPage = location.pathname === "/search" || location.pathname.startsWith("/search/simple");
  const searchMode = !onSearchPage
    ? null
    : modeParam === "advanced"
      ? "advanced"
      : modeParam === "explore"
        ? "explore"
      : modeParam === "simple" || location.pathname.startsWith("/search/simple")
        ? "simple"
        : "standard";
  const searchLabel =
    searchMode === "explore"
      ? "Explore"
      : searchMode === "advanced"
      ? "Advanced"
      : searchMode === "simple"
        ? "Simple"
        : searchMode === "standard"
          ? "Standard"
          : "Search";

  useEffect(() => {
    if (!searchOpen && !myOpen && !communityOpen) return;

    let remove: (() => void) | undefined;

    const timer = window.setTimeout(() => {
      function onPointerDown(e: MouseEvent) {
        const t = e.target as Node;
        if (
          !searchRef.current?.contains(t) &&
          !sheetRef.current?.contains(t)
        ) setSearchOpen(false);
        if (!myRef.current?.contains(t) && !sheetRef.current?.contains(t)) setMyOpen(false);
        if (
          !communityRef.current?.contains(t) &&
          !sheetRef.current?.contains(t)
        ) setCommunityOpen(false);
      }

      function onKey(e: KeyboardEvent) {
        if (e.key === "Escape") {
          setSearchOpen(false);
          setMyOpen(false);
          setCommunityOpen(false);
        }
      }

      document.addEventListener("mousedown", onPointerDown);
      document.addEventListener("keydown", onKey);
      remove = () => {
        document.removeEventListener("mousedown", onPointerDown);
        document.removeEventListener("keydown", onKey);
      };
    }, 0);

    return () => {
      window.clearTimeout(timer);
      remove?.();
    };
  }, [searchOpen, myOpen, communityOpen]);

  const myActive =
    location.pathname.startsWith("/my-decks") ||
    location.pathname.startsWith("/deck/") ||
    location.pathname.startsWith("/drawers") ||
    location.pathname.startsWith("/collections") ||
    location.pathname.startsWith("/combos");
  const communityActive =
    location.pathname.startsWith("/social") ||
    location.pathname.startsWith("/decks") ||
    location.pathname.startsWith("/formats");
  const homeActive = location.pathname === "/";
  const youActive = location.pathname.startsWith("/login");

  function closeSheets() {
    setSearchOpen(false);
    setMyOpen(false);
    setCommunityOpen(false);
  }

  const here = placeKey(location.pathname, location.search);

  function menuLink(to: string, label: string) {
    const current = to === lastResults ? location.pathname === "/search/results" : here === to;
    return (
      <Link
        to={to}
        role="menuitem"
        aria-current={current ? "page" : undefined}
        className={`btn-menu ${styles.decksItem}`}
        onClick={closeSheets}
      >
        {label}
      </Link>
    );
  }

  return (
    <div className={`${styles.shell}${isPlay ? "" : ` ${styles.shellWithTabs}`}`}>
      <AmbientBackdrop />
      <div className={styles.headerWrap}>
      <header ref={headerRef} className={styles.header} data-chrome-bar="">
        <div className={styles.brandGroup}>
          <NavLink to="/" className={`logo-plate logo-notch ${styles.brand}`} end>
            <Logo />
          </NavLink>
          {lastDeck && location.pathname !== `/deck/${lastDeck.id}` && (
            <NavLink to={`/deck/${lastDeck.id}`} className={`btn-menu ${styles.navLink} ${styles.returnChip}`} title={lastDeck.name}>
              <span className={styles.cut}>{lastDeck.name}</span>
            </NavLink>
          )}
        </div>
        <nav className={styles.nav} aria-label="Main">
          {/* SEARCH dropdown */}
          <div className={styles.decksMenu} ref={searchRef}>
            <Button
              kind="menu"
              className={`${styles.navLink} ${styles.decksTrigger} ${
                searchMode || location.pathname.startsWith("/search") ? "is-selected" : ""
              }`}
              aria-haspopup="menu"
              aria-expanded={searchOpen}
              onClick={(e) => {
                e.stopPropagation();
                setSearchOpen((v) => !v);
                setMyOpen(false);
                setCommunityOpen(false);
              }}
            >
              {searchLabel}
              <span className={`${styles.chevron} ${searchOpen ? styles.chevronOpen : ""}`} aria-hidden>▾</span>
            </Button>
            {searchOpen && (
              <div className={styles.decksDropdown} role="menu" onMouseDown={(e) => e.stopPropagation()}>
                {menuLink("/search?mode=explore", "Explore")}
                {menuLink("/search?mode=simple", "Simple")}
                {menuLink("/search?mode=standard", "Standard")}
                {menuLink("/search?mode=advanced", "Advanced")}
                {lastResults && menuLink(lastResults, "Results")}
              </div>
            )}
          </div>

          {/* MY dropdown */}
          {user && (
            <div className={styles.decksMenu} ref={myRef}>
              <Button
                kind="menu"
                className={`${styles.navLink} ${styles.decksTrigger} ${
                  myActive
                    ? "is-selected"
                    : ""
                }`}
                aria-haspopup="menu"
                aria-expanded={myOpen}
                onClick={(e) => {
                  e.stopPropagation();
                  setMyOpen((v) => !v);
                  setSearchOpen(false);
                  setCommunityOpen(false);
                }}
              >
                My
                <span className={`${styles.chevron} ${myOpen ? styles.chevronOpen : ""}`} aria-hidden>▾</span>
              </Button>
              {myOpen && (
                <div className={styles.decksDropdown} role="menu" onMouseDown={(e) => e.stopPropagation()}>
                  {menuLink("/my-decks", "Decks")}
                  {menuLink("/drawers", "Drawers")}
                  {menuLink("/collections", "Collections")}
                  {menuLink("/combos", "Combos")}
                </div>
              )}
            </div>
          )}

          {/* Community dropdown */}
          <div className={styles.decksMenu} ref={communityRef}>
            <Button
              kind="menu"
              className={`${styles.navLink} ${styles.decksTrigger} ${
                communityActive
                  ? "is-selected"
                  : ""
              }`}
              aria-haspopup="menu"
              aria-expanded={communityOpen}
              onClick={(e) => {
                e.stopPropagation();
                setCommunityOpen((v) => !v);
                setSearchOpen(false);
                setMyOpen(false);
              }}
            >
              Community
              <span className={`${styles.chevron} ${communityOpen ? styles.chevronOpen : ""}`} aria-hidden>▾</span>
            </Button>
            {communityOpen && (
              <div className={styles.decksDropdown} role="menu" onMouseDown={(e) => e.stopPropagation()}>
                {menuLink("/social", "Social")}
                {menuLink("/decks", "Decks")}
                {menuLink("/formats", "Formats")}
              </div>
            )}
          </div>

          {user ? (
            <Button
              to="/login"
              kind="menu"
              className={`${styles.navLink} ${youActive ? "is-selected" : ""}`}
              title={user.email ?? name}
            >
              <span className={styles.cut}>{name}</span>
            </Button>
          ) : (
            <Button to="/login" kind="menu" className={styles.navLink}>
              Log in
            </Button>
          )}
          <SettingsButton onClick={() => setSettingsOpen(true)} />
        </nav>
        <span className={styles.mobileSettings}>
          <SettingsButton onClick={() => setSettingsOpen(true)} />
        </span>
      </header>
      {isPlay && (
        <button
          type="button"
          className={`btn-icon ${styles.playNavToggle}`}
          aria-label={playNavHidden ? "Show navigation" : "Hide navigation"}
          onClick={() => setPlayNavHidden((v) => !v)}
        >
          {playNavHidden ? "▾" : "▴"}
        </button>
      )}
      </div>
      <SettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <main className={styles.main}>
        <Outlet />
      </main>
      {!isPlay && (
        <div className={styles.mobileNav} ref={sheetRef}>
          {(searchOpen || myOpen || communityOpen) && (
            <div className={styles.tabSheet} role="menu">
              {searchOpen && (
                <>
                  {menuLink("/search?mode=explore", "Explore")}
                  {menuLink("/search?mode=simple", "Simple")}
                  {menuLink("/search?mode=standard", "Standard")}
                  {menuLink("/search?mode=advanced", "Advanced")}
                  {lastResults && menuLink(lastResults, "Results")}
                </>
              )}
              {myOpen && (
                <>
                  {menuLink("/my-decks", "Decks")}
                  {menuLink("/drawers", "Drawers")}
                  {menuLink("/collections", "Collections")}
                  {menuLink("/combos", "Combos")}
                </>
              )}
              {communityOpen && (
                <>
                  {menuLink("/social", "Social")}
                  {menuLink("/decks", "Decks")}
                  {menuLink("/formats", "Formats")}
                </>
              )}
            </div>
          )}
          <nav className={styles.tabBar} aria-label="Mobile">
            <NavLink
              to="/"
              end
              className={`btn-menu ${styles.tabItem} ${homeActive ? "is-selected" : ""}`}
              onClick={closeSheets}
            >
              <TabIcon>
                <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z" />
              </TabIcon>
              Home
            </NavLink>
            <button
              type="button"
              className={`btn-menu ${styles.tabItem} ${searchMode || location.pathname.startsWith("/search") ? "is-selected" : ""}`}
              aria-haspopup="menu"
              aria-expanded={searchOpen}
              onClick={() => {
                setSearchOpen((v) => !v);
                setMyOpen(false);
                setCommunityOpen(false);
              }}
            >
              <TabIcon>
                <circle cx="11" cy="11" r="6" />
                <path d="m20 20-3.5-3.5" />
              </TabIcon>
              Search
              <span className={`${styles.tabMore} ${searchOpen ? styles.tabMoreOn : ""}`} aria-hidden>▾</span>
            </button>
            {user && (
              <button
                type="button"
                className={`btn-menu ${styles.tabItem} ${myActive ? "is-selected" : ""}`}
                aria-haspopup="menu"
                aria-expanded={myOpen}
                onClick={() => {
                  setMyOpen((v) => !v);
                  setSearchOpen(false);
                  setCommunityOpen(false);
                }}
              >
                <TabIcon>
                  <path d="m12 3-9 5 9 5 9-5-9-5z" />
                  <path d="m3 12 9 5 9-5" />
                  <path d="m3 16 9 5 9-5" />
                </TabIcon>
                My
                <span className={`${styles.tabMore} ${myOpen ? styles.tabMoreOn : ""}`} aria-hidden>▾</span>
              </button>
            )}
            <button
              type="button"
              className={`btn-menu ${styles.tabItem} ${communityActive ? "is-selected" : ""}`}
              aria-haspopup="menu"
              aria-expanded={communityOpen}
              onClick={() => {
                setCommunityOpen((v) => !v);
                setSearchOpen(false);
                setMyOpen(false);
              }}
            >
              <TabIcon>
                <path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="3" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a3 3 0 0 1 0 5.75" />
              </TabIcon>
              Community
              <span className={`${styles.tabMore} ${communityOpen ? styles.tabMoreOn : ""}`} aria-hidden>▾</span>
            </button>
            <NavLink
              to="/login"
              className={`btn-menu ${styles.tabItem} ${youActive ? "is-selected" : ""}`}
              onClick={closeSheets}
            >
              <TabIcon>
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </TabIcon>
              {user ? "You" : "Log in"}
            </NavLink>
          </nav>
        </div>
      )}
    </div>
  );
}

function TabIcon({ children }: { children: ReactNode }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}
