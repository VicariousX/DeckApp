import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useTheme } from "../theme/ThemeProvider";
import { type AppThemeId } from "../theme/themes";
import { readCatalogTier, writeCatalogTier } from "../lib/catalog/preference";
import type { CatalogTier } from "../lib/catalog/types";
import styles from "./SettingsDrawer.module.css";
import { HapticToggle } from "./HapticToggle";
import { ThemeCatalog } from "./ThemeCatalog";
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
    <button type="button" className={styles.trigger} onClick={onClick} aria-label="Settings">
      <span className={styles.dots} aria-hidden>
        <span />
        <span />
        <span />
      </span>
    </button>
  );
}

export function SettingsDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const location = useLocation();
  const { theme, setTheme, mode, setMode, stage, setStage, lampTint, setLampTint, unlocked } = useTheme();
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
    writeCatalogTier(tier);
  }

  const pageSections = contributors
    .map((fn) => fn(location.pathname))
    .filter((s): s is SettingsSection => s !== null);
  const title = pageSections[0]?.title ?? "Settings";
  const appOpen = appChoice ?? pageSections.length === 0;

  const appControls = (
    <div className={styles.appBody}>
      <div className={styles.sectionTitle}>Standard</div>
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
        <div className={styles.body}>
          {pageSections.map((section) => (
            <div key={section.title} className={styles.pageBlock}>
              {section.content}
            </div>
          ))}
        </div>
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