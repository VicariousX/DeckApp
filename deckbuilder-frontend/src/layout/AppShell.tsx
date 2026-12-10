import { useEffect, useRef, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AmbientBackdrop } from "../components/AmbientBackdrop";
import { Button } from "../components/Button";
import { SettingsButton, SettingsDrawer } from "../components/SettingsDrawer";
import { useAuth } from "../auth/AuthProvider";
import { getDisplayName } from "../auth/userDisplay";
import { getLastViewedDeck } from "../lib/deckPreferences";
import styles from "./AppShell.module.css";

const LAST_SEARCH = "deckapp.lastSearch";
const LAST_RESULTS = "deckapp.lastResults";
const LAST_LIBRARY = "deckapp.lastLibrary";
const LAST_COMMUNITY = "deckapp.lastCommunity";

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
  const navigate = useNavigate();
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
    const tabs = sheetRef.current;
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
      if (location.pathname === "/search" || location.pathname.startsWith("/search/simple") || location.search.includes("mode=explore")) {
        localStorage.setItem(LAST_SEARCH, path);
      }
      if (location.pathname.startsWith("/search/results")) {
        localStorage.setItem(LAST_RESULTS, path);
        setLastResults(path);
      }
      if (
        location.pathname.startsWith("/my-decks") ||
        location.pathname.startsWith("/drawers") ||
        location.pathname.startsWith("/collections") ||
        location.pathname.startsWith("/combos")
      ) {
        localStorage.setItem(LAST_LIBRARY, location.pathname);
      }
      if (
        location.pathname.startsWith("/social") ||
        location.pathname.startsWith("/decks") ||
        location.pathname.startsWith("/formats")
      ) {
        localStorage.setItem(LAST_COMMUNITY, path);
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

  return (
    <div className={`${styles.shell}${isPlay ? "" : ` ${styles.shellWithTabs}`}`}>
      <AmbientBackdrop />
      <div className={styles.headerWrap}>
      <header ref={headerRef} className={styles.header} data-chrome-bar="">
        <div className={styles.brandGroup}>
          <NavLink to="/" className={styles.brand} data-logo="deck" end>
            Deck<span className={styles.brandAccent} data-logo="app">App</span>
          </NavLink>
          {lastDeck && location.pathname !== `/deck/${lastDeck.id}` && (
            <NavLink to={`/deck/${lastDeck.id}`} className={styles.returnChip} title={lastDeck.name}>
              {lastDeck.name}
            </NavLink>
          )}
        </div>
        <nav className={styles.nav} aria-label="Main">
          {/* SEARCH dropdown */}
          <div className={styles.decksMenu} ref={searchRef}>
            <Button
              level="primary"
              className={`${styles.navLink} ${styles.decksTrigger} ${
                searchMode || searchOpen ? styles.navLinkActive : ""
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
                <NavLink to="/search?mode=explore" role="menuitem" className={styles.decksItem} onClick={() => setSearchOpen(false)}>Explore</NavLink>
                <NavLink to="/search?mode=simple" role="menuitem" className={styles.decksItem} onClick={() => setSearchOpen(false)}>Simple</NavLink>
                <NavLink to="/search?mode=standard" role="menuitem" className={styles.decksItem} onClick={() => setSearchOpen(false)}>Standard</NavLink>
                <NavLink to="/search?mode=advanced" role="menuitem" className={styles.decksItem} onClick={() => setSearchOpen(false)}>Advanced</NavLink>
                {lastResults && (
                  <NavLink to={lastResults} role="menuitem" className={styles.decksItem} onClick={() => setSearchOpen(false)}>Results</NavLink>
                )}
              </div>
            )}
          </div>

          {/* MY dropdown */}
          {user && (
            <div className={styles.decksMenu} ref={myRef}>
              <Button
                level="primary"
                className={`${styles.navLink} ${styles.decksTrigger} ${
                  myOpen || location.pathname.startsWith("/my-decks") || location.pathname.startsWith("/drawers") || location.pathname.startsWith("/collections") || location.pathname.startsWith("/combos")
                    ? styles.navLinkActive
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
                  <NavLink to="/my-decks" role="menuitem" className={styles.decksItem} onClick={() => setMyOpen(false)}>Decks</NavLink>
                  <NavLink to="/drawers" role="menuitem" className={styles.decksItem} onClick={() => setMyOpen(false)}>Drawers</NavLink>
                  <NavLink to="/collections" role="menuitem" className={styles.decksItem} onClick={() => setMyOpen(false)}>Collections</NavLink>
                  <NavLink to="/combos" role="menuitem" className={styles.decksItem} onClick={() => setMyOpen(false)}>Combos</NavLink>
                </div>
              )}
            </div>
          )}

          {/* Community dropdown */}
          <div className={styles.decksMenu} ref={communityRef}>
            <Button
              level="primary"
              className={`${styles.navLink} ${styles.decksTrigger} ${
                communityOpen || location.pathname.startsWith("/social") || location.pathname.startsWith("/decks") || location.pathname.startsWith("/formats")
                  ? styles.navLinkActive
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
                <NavLink to="/social" role="menuitem" className={styles.decksItem} onClick={() => setCommunityOpen(false)}>Social</NavLink>
                <NavLink to="/decks" role="menuitem" className={styles.decksItem} onClick={() => setCommunityOpen(false)}>Decks</NavLink>
                <NavLink to="/formats" role="menuitem" className={styles.decksItem} onClick={() => setCommunityOpen(false)}>Formats</NavLink>
              </div>
            )}
          </div>

          {user ? (
            <Button
              to="/login"
              level="primary"
              className={styles.userLink}
              title={user.email ?? name}
            >
              {name}
            </Button>
          ) : (
            <Button to="/login" level="primary" className={styles.navLink}>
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
          className={styles.playNavToggle}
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
                  <NavLink to="/search?mode=explore" role="menuitem" className={styles.decksItem} onClick={closeSheets}>Explore</NavLink>
                  <NavLink to="/search?mode=simple" role="menuitem" className={styles.decksItem} onClick={closeSheets}>Simple</NavLink>
                  <NavLink to="/search?mode=standard" role="menuitem" className={styles.decksItem} onClick={closeSheets}>Standard</NavLink>
                  <NavLink to="/search?mode=advanced" role="menuitem" className={styles.decksItem} onClick={closeSheets}>Advanced</NavLink>
                  {lastResults && (
                    <NavLink to={lastResults} role="menuitem" className={styles.decksItem} onClick={closeSheets}>Results</NavLink>
                  )}
                </>
              )}
              {myOpen && (
                <>
                  <NavLink to="/my-decks" role="menuitem" className={styles.decksItem} onClick={closeSheets}>Decks</NavLink>
                  <NavLink to="/drawers" role="menuitem" className={styles.decksItem} onClick={closeSheets}>Drawers</NavLink>
                  <NavLink to="/collections" role="menuitem" className={styles.decksItem} onClick={closeSheets}>Collections</NavLink>
                  <NavLink to="/combos" role="menuitem" className={styles.decksItem} onClick={closeSheets}>Combos</NavLink>
                </>
              )}
              {communityOpen && (
                <>
                  <NavLink to="/social" role="menuitem" className={styles.decksItem} onClick={closeSheets}>Social</NavLink>
                  <NavLink to="/decks" role="menuitem" className={styles.decksItem} onClick={closeSheets}>Decks</NavLink>
                  <NavLink to="/formats" role="menuitem" className={styles.decksItem} onClick={closeSheets}>Formats</NavLink>
                </>
              )}
            </div>
          )}
          <nav className={styles.tabBar} aria-label="Mobile">
            <NavLink
              to="/"
              end
              className={`${styles.tabItem} ${homeActive ? styles.tabItemOn : ""}`}
              onClick={closeSheets}
            >
              <TabIcon>
                <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z" />
              </TabIcon>
              Home
            </NavLink>
            <div className={styles.tabSlot}>
              <button
                type="button"
                className={`${styles.tabItem} ${searchMode || location.pathname.startsWith("/search") ? styles.tabItemOn : ""}`}
                onClick={() => {
                  closeSheets();
                  navigate(readStored(LAST_SEARCH, "/search?mode=simple"));
                }}
              >
                <TabIcon>
                  <circle cx="11" cy="11" r="6" />
                  <path d="m20 20-3.5-3.5" />
                </TabIcon>
                Search
              </button>
              <button
                type="button"
                className={`${styles.tabMore} ${searchOpen ? styles.tabMoreOn : ""}`}
                aria-label="Search pages"
                aria-expanded={searchOpen}
                onClick={() => {
                  setSearchOpen((v) => !v);
                  setMyOpen(false);
                  setCommunityOpen(false);
                }}
              >
                ▾
              </button>
            </div>
            {user && (
              <div className={styles.tabSlot}>
                <button
                  type="button"
                  className={`${styles.tabItem} ${myActive ? styles.tabItemOn : ""}`}
                  onClick={() => {
                    closeSheets();
                    navigate(readStored(LAST_LIBRARY, "/my-decks"));
                  }}
                >
                  <TabIcon>
                    <path d="m12 3-9 5 9 5 9-5-9-5z" />
                    <path d="m3 12 9 5 9-5" />
                    <path d="m3 16 9 5 9-5" />
                  </TabIcon>
                  My
                </button>
                <button
                  type="button"
                  className={`${styles.tabMore} ${myOpen ? styles.tabMoreOn : ""}`}
                  aria-label="My pages"
                  aria-expanded={myOpen}
                  onClick={() => {
                    setMyOpen((v) => !v);
                    setSearchOpen(false);
                    setCommunityOpen(false);
                  }}
                >
                  ▾
                </button>
              </div>
            )}
            <div className={styles.tabSlot}>
              <button
                type="button"
                className={`${styles.tabItem} ${communityActive ? styles.tabItemOn : ""}`}
                onClick={() => {
                  closeSheets();
                  navigate(readStored(LAST_COMMUNITY, "/social"));
                }}
              >
                <TabIcon>
                  <path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="3" />
                  <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a3 3 0 0 1 0 5.75" />
                </TabIcon>
                Community
              </button>
              <button
                type="button"
                className={`${styles.tabMore} ${communityOpen ? styles.tabMoreOn : ""}`}
                aria-label="Community pages"
                aria-expanded={communityOpen}
                onClick={() => {
                  setCommunityOpen((v) => !v);
                  setSearchOpen(false);
                  setMyOpen(false);
                }}
              >
                ▾
              </button>
            </div>
            <NavLink
              to="/login"
              className={`${styles.tabItem} ${youActive ? styles.tabItemOn : ""}`}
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
