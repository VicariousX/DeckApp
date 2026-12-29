import { Link } from "react-router-dom";
import { SEARCH_MODES, type SearchModeId } from "../lib/search/modes";
import styles from "./SearchModeSwitch.module.css";

export function SearchModeSwitch({ mode }: { mode: SearchModeId }) {
  return (
    <div className={styles.switch} role="tablist" aria-label="Search mode">
      {SEARCH_MODES.map((item) => (
        <Link
          key={item.id}
          to={item.to}
          role="tab"
          aria-selected={item.id === mode}
          className={`btn-choice ${styles.link}`}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}
