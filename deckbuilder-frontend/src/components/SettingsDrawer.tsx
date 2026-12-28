import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { useTheme } from "../theme/ThemeProvider";
import { type AppThemeId } from "../theme/themes";
import { applyCatalogTier, readCatalogTier } from "../lib/catalog/manager";
import type { CatalogTier } from "../lib/catalog/types";
import styles from "./SettingsDrawer.module.css";
import { Button } from "./Button";
import { HapticToggle } from "./HapticToggle";
import { ThemeCatalog } from "./ThemeCatalog";
import { DeckColorsToggle, SimpleLook, ThemeScopePill } from "./SimpleLook";
import { StageControl } from "./StageControl";

type SettingsSection = {
  title: string;
  content: ReactNode;
};

type SettingsContributor = (pathname: string) => SettingsSection | null;

const contributors: SettingsContributor[] = [];

export function registerSettings(fn: SettingsContributor) {
  contributors.push(fn);
  return () => {
    const index = contributors.indexOf(fn);
    if (index >= 0) contributors.splice(index, 1);
  };
}

function coarsePointer() {
  return window.matchMedia("(pointer: coarse)").matches;
}

function subscribeCoarse(onChange: () => void) {
  const media = window.matchMedia("(pointer: coarse)");
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function SettingsButton({ onClick }: { onClick: () => void }) {
  return (
    <Button level="quiet" className={styles.trigger} onClick={onClick} aria-label="Settings">
      <svg className={styles.cog} viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.2 7.2 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.58.22-1.12.54-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.23.4.32.64.22l2.39-.96c.5.4 1.05.72 1.63.94l.36 2.54c.05.24.26.42.5.42h3.84c.24 0 .45-.18.5-.42l.36-2.54c.58-.22 1.12-.54 1.63-.94l2.39.96c.24.1.51 0 .64-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8a3.5 3.5 0 0 1 0 7.5Z"
        />
      </svg>
    </Button>
  );
}

export function SettingsDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const location = useLocation();
  const { user } = useAuth();
  const { theme, setTheme, mode, setMode, stage, setStage, lampTint, setLampTint, unlocked, simple, setSimple } = useTheme();
  const [catalogTier, setCatalogTier] = useState<CatalogTier>(() => readCatalogTier());
  const [appChoice, setAppChoice] = useState<boolean | null>(null);
  const touch = useSyncExternalStore(subscribeCoarse, coarsePointer, () => false);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setAppChoice(null);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  function setTier(tier: CatalogTier) {
    setCatalogTier(tier);
    void applyCatalogTier(tier);
  }

  const pageSections = contributors
    .map((fn) => fn(location.pathname))
    .filter((s): s is SettingsSection => s !== null);
  const title = pageSections[0]?.title ?? "Settings";
  const appOpen = appChoice ?? pageSections.length === 0;

  const appControls = (
    <div className={styles.appBody}>
      <div className={styles.sectionTitle}>Look</div>
      <div className={styles.seg} role="group" aria-label="Theme mode">
        <button type="button" className={simple ? styles.segOn : undefined} aria-pressed={simple} onClick={() => setSimple(true)}>
          Simple
        </button>
        <button type="button" className={!simple ? styles.segOn : undefined} aria-pressed={!simple} onClick={() => setSimple(false)}>
          Studio
        </button>
      </div>
      {simple ? <SimpleLook /> : (
        <>
      <ThemeScopePill />
      <div className={styles.sectionTitle}>Light</div>
      <div className={styles.seg} role="group" aria-label="Base">
        <button
          type="button"
          className={mode === "standard" ? styles.segOn : undefined}
          aria-pressed={mode === "standard"}
          onClick={() => setMode("standard")}
        >
          Standard
        </button>
        <button
          type="button"
          className={mode === "sky" ? styles.segOn : undefined}
          aria-pressed={mode === "sky"}
          onClick={() => setMode("sky")}
        >
          Image-Map
        </button>
      </div>
      <StageControl stage={stage} onChange={setStage} lamp={lampTint} onLamp={setLampTint} />
      <DeckColorsToggle />
        </>
      )}
      {user && (
        <Link to="/login?tab=themes" className={styles.action} onClick={onClose}>
          {simple ? "Presets" : "Background art, buttons and presets"} →
        </Link>
      )}
      <div className={styles.sectionTitle}>Accent</div>
      <ThemeCatalog theme={theme} unlocked={unlocked} onSelect={(id: AppThemeId) => setTheme(id)} />
      <div className={styles.sectionTitle}>Catalog</div>
      <div className={styles.seg} role="group" aria-label="Catalog tier">
        {(["live", "core"] as const).map((tier) => (
          <button
            key={tier}
            type="button"
            className={catalogTier === tier ? styles.segOn : undefined}
            aria-pressed={catalogTier === tier}
            onClick={() => setTier(tier)}
          >
            {tier === "live" ? "Live" : "Core"}
          </button>
        ))}
      </div>
      {touch && <HapticToggle />}
    </div>
  );

  return (
    <>
      <div className={`${styles.backdrop}${open ? ` ${styles.backdropOn}` : ""}`} onClick={onClose} />
      <aside
        ref={panelRef}
        className={`${styles.drawer}${open ? ` ${styles.drawerOn}` : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        {...(!open ? { inert: true } : {})}
      >
        <header className={styles.header}>
          <h2 className={styles.title}>{title}</h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        {pageSections.length > 0 && (
          <div className={styles.body}>
            {pageSections.map((section) => (
              <div key={section.title} className={styles.pageBlock}>
                {section.content}
              </div>
            ))}
          </div>
        )}
        <div className={pageSections.length > 0 ? styles.app : styles.appSolo}>
          {pageSections.length > 0 && (
            <button
              type="button"
              className={styles.appToggle}
              aria-expanded={appOpen}
              onClick={() => setAppChoice(!appOpen)}
            >
              App
            </button>
          )}
          {appOpen && appControls}
        </div>
      </aside>
    </>
  );
}