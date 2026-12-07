import { THEME_GROUPS, themesInGroup, type AppThemeId, type ThemeMeta } from "../theme/themes";
import styles from "./ThemeCatalog.module.css";

const COUNTS = ["One", "Two", "Three", "Four", "Five"];

function Swatches({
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
    <div className={styles.swatches}>
      {themes.map((item) => {
        const open = unlocked.includes(item.id);
        const selected = theme === item.id;
        return (
          <button
            key={item.id}
            type="button"
            className={`${styles.swatch}${selected ? ` ${styles.on}` : ""}${open ? "" : ` ${styles.locked}`}`}
            style={{ background: item.swatch }}
            title={open ? item.label : `${item.label} · locked`}
            aria-label={open ? item.label : `${item.label}, locked`}
            aria-pressed={selected}
            disabled={!open}
            onClick={() => onSelect(item.id)}
          />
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
      {THEME_GROUPS.map((group) => {
        const themes = themesInGroup(group.id);
        if (group.id !== "deckapp") {
          return (
            <section key={group.id} className={styles.group}>
              <h3 className={styles.heading}>{group.label}</h3>
              <Swatches themes={themes} theme={theme} unlocked={unlocked} onSelect={onSelect} />
            </section>
          );
        }
        return (
          <section key={group.id} className={styles.group}>
            <h3 className={styles.heading}>{group.label}</h3>
            {COUNTS.map((label, index) => {
              const row = themes.filter((item) => item.colors.length === index + 1);
              if (row.length === 0) return null;
              return (
                <div key={label} className={styles.sub}>
                  <div className={styles.subhead}>{label}</div>
                  <Swatches themes={row} theme={theme} unlocked={unlocked} onSelect={onSelect} />
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
