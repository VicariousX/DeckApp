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

export function ThemeCatalog({
  theme,
  unlocked,
  onSelect,
}: {
  theme: AppThemeId;
  unlocked: AppThemeId[];
  onSelect: (id: AppThemeId) => void;
}) {
  return (
    <div className={styles.catalog}>
      {unlocked.length < THEMES.length && (
        <p className={styles.how}>
          Mark a legal deck complete to unlock the theme in exactly its colors. Every third color combination also unlocks a
          House theme. {unlocked.length} of {THEMES.length} unlocked.
        </p>
      )}
      {THEME_GROUPS.map((group) => (
        <section key={group.id} className={styles.group}>
          <h3 className={styles.heading}>{group.label}</h3>
          <Cards themes={themesInGroup(group.id)} theme={theme} unlocked={unlocked} onSelect={onSelect} />
        </section>
      ))}
    </div>
  );
}
