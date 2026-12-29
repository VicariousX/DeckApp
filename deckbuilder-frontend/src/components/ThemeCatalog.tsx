import { useState } from "react";
import { useTheme } from "../theme/ThemeProvider";
import { ColorPips } from "./ColorPips";
import { combinationsDone, THEME_GROUPS, THEMES, themesInGroup, type AppThemeId, type ThemeMeta } from "../theme/themes";
import styles from "./ThemeCatalog.module.css";

function howToUnlock(item: ThemeMeta) {
  return item.identity
    ? "Locked. Complete a legal deck in exactly these colors."
    : `Locked. Complete legal decks in ${item.milestone} different color combinations.`;
}

function Cards({
  themes,
  theme,
  unlocked,
  onSelect,
}: {
  themes: ThemeMeta[];
  theme: AppThemeId;
  unlocked: AppThemeId[];
  onSelect: (id: AppThemeId) => void;
}) {
  const done = combinationsDone(unlocked);
  return (
    <div className={styles.grid}>
      {themes.map((item) => {
        const open = unlocked.includes(item.id);
        const selected = theme === item.id;
        return (
          <button
            key={item.id}
            type="button"
            className={`${styles.card}${selected ? ` ${styles.on}` : ""}${open ? "" : ` ${styles.locked}`}`}
            title={open ? item.blurb : howToUnlock(item)}
            aria-pressed={selected}
            disabled={!open}
            onClick={() => onSelect(item.id)}
          >
            <span className={styles.swatch} style={{ background: item.swatch }} aria-hidden />
            <span className={styles.copy}>
              <span className={styles.name}>{item.label}</span>
              {open ? (
                <span className={styles.blurb}>{item.blurb}</span>
              ) : (
                <span className={styles.need}>
                  {item.identity ? (
                    <>
                      Locked <ColorPips identity={item.identity} size={12} />
                    </>
                  ) : (
                    `${done} of ${item.milestone} combinations`
                  )}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The themes this person can use, one tap each. */
export function MyThemes() {
  const { theme, setTheme, unlocked } = useTheme();
  return <Cards themes={THEMES.filter((item) => unlocked.includes(item.id))} theme={theme} unlocked={unlocked} onSelect={setTheme} />;
}

/** The themes still to earn, folded away until asked for. */
export function LockedThemes() {
  const { theme, setTheme, unlocked } = useTheme();
  const [open, setOpen] = useState(false);
  const left = THEMES.length - unlocked.length;
  if (left <= 0) return null;
  return (
    <div className={styles.catalog}>
      <button type="button" className={styles.more} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide locked themes" : `See locked themes (${left} to earn)`}
      </button>
      {open && (
        <>
          <p className={styles.how}>
            Mark a legal deck complete to unlock the theme in exactly its colors. Every third color combination also unlocks a
            House theme.
          </p>
          {THEME_GROUPS.map((group) => {
            const locked = themesInGroup(group.id).filter((item) => !unlocked.includes(item.id));
            return (
              locked.length > 0 && (
                <section key={group.id} className={styles.group}>
                  <h3 className={styles.heading}>{group.label}</h3>
                  <Cards themes={locked} theme={theme} unlocked={unlocked} onSelect={setTheme} />
                </section>
              )
            );
          })}
        </>
      )}
    </div>
  );
}
