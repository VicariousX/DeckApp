import { ColorPips } from "./ColorPips";
import { THEME_GROUPS, THEMES, themesInGroup, type AppThemeId, type ThemeMeta } from "../theme/themes";
import styles from "./ThemeCatalog.module.css";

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
            title={open ? item.blurb : "Locked. Complete a legal deck in exactly these colors."}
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
                  Locked <ColorPips identity={item.identity} size={12} />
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
          Mark a legal deck complete to unlock every theme in exactly its colors. {unlocked.length} of {THEMES.length} unlocked.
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
