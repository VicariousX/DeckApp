import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ClaimResult, ClaimableDeck } from "../theme/deckUnlocks";
import type { ThemeMeta } from "../theme/themes";
import { useTheme } from "../theme/ThemeProvider";
import { Button } from "./Button";
import styles from "./ThemeUnlockNotice.module.css";

function names(themes: ThemeMeta[]) {
  const labels = themes.map((item) => item.label);
  return labels.length > 1 ? `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}` : labels[0];
}

/** Checks a deck for themes when it is marked complete, and says what came of it. */
export function useThemeUnlocks() {
  const { claimFrom, setTheme } = useTheme();
  const [result, setResult] = useState<ClaimResult | null>(null);
  const latest = useRef(0);

  const dismiss = useCallback(() => {
    latest.current += 1;
    setResult(null);
  }, []);

  const check = useCallback(
    async (deck: ClaimableDeck) => {
      dismiss();
      const turn = latest.current;
      const next = await claimFrom([deck]);
      if (latest.current === turn) setResult(next);
    },
    [claimFrom, dismiss]
  );

  const earned = result?.earned ?? [];
  const held = result?.held.find((item) => item.themes.length > 0);
  const notice =
    earned.length > 0 || held
      ? createPortal(
          <div className={styles.notice} role="status">
            {earned.length > 0 ? (
              <>
                <span className={styles.swatch} style={{ background: earned[0].swatch }} aria-hidden />
                <span className={styles.text}>
                  {names(earned)} unlocked
                </span>
                <Button
                  type="button"
                  kind="main"
                  className={styles.action}
                  onClick={() => {
                    setTheme(earned[0].id);
                    dismiss();
                  }}
                >
                  Use {earned[0].label}
                </Button>
              </>
            ) : (
              <span className={styles.text}>
                {names(held!.themes)} {held!.themes.length > 1 ? "stay" : "stays"} locked: {held!.reason}
              </span>
            )}
            <button type="button" className={`btn-icon ${styles.close}`} aria-label="Dismiss" onClick={dismiss}>
              ×
            </button>
          </div>,
          document.body
        )
      : null;

  return { check, dismiss, notice };
}
