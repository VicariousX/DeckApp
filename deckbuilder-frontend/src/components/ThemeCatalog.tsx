import { THEME_GROUPS, themesInGroup, type AppThemeId, type ThemeMeta } from "../theme/themes";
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
            title={open ? item.blurb : `${item.label} is locked`}
            aria-pressed={selected}
            disabled={!open}
            onClick={() => onSelect(item.id)}
          >
            <span className={styles.swatch} style={{ background: item.swatch }} aria-hidden />
            <span className={styles.copy}>
              <span className={styles.name}>{item.label}</span>
              <span className={styles.blurb}>{open ? item.blurb : "Locked"}</span>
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
      {THEME_GROUPS.map((group) => (
        <section key={group.id} className={styles.group}>
          <h3 className={styles.heading}>{group.label}</h3>
          <Cards themes={themesInGroup(group.id)} theme={theme} unlocked={unlocked} onSelect={onSelect} />
        </section>
      ))}
    </div>
  );
}
