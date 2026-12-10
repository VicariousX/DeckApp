import { useSearchParams } from "react-router-dom";
import { CardSearch } from "../components/CardSearch";
import { AdvancedSearch } from "../components/search/AdvancedSearch";
import { SearchModeSwitch } from "../components/SearchModeSwitch";
import { FlowPanel } from "../layout/FlowPanel";
import { SimpleSearchPage } from "./SimpleSearchPage";
import { FeedPage } from "./FeedPage";
import transitions from "../styles/pageTransitions.module.css";
import styles from "./SearchPage.module.css";

export function SearchPage() {
  const [params] = useSearchParams();
  const raw = params.get("mode");
  const mode =
    raw === "advanced" ? "advanced" : raw === "simple" ? "simple" : raw === "explore" ? "explore" : "standard";
  const blurb =
    mode === "advanced"
      ? "Build a Scryfall query with tokens."
      : mode === "explore"
        ? "A scrolling mix of new cards and synergies."
        : mode === "simple"
          ? "Colors, types, text, and mechanic marks."
          : "Look up a card by name.";

  return (
    <div className={`${transitions.page} ${styles.page}`}>
      <header className={`${styles.header}${mode === "explore" ? ` ${styles.headerRoom}` : ""}`} data-search-header="">
        <div>
          <h1>Search</h1>
          <p>{blurb}</p>
        </div>
        <SearchModeSwitch mode={mode} />
      </header>
      <FlowPanel id={mode} order={["simple", "standard", "advanced", "explore"]} kind="mode">
      {mode === "advanced" ? (
        <AdvancedSearch initialQuery={params.get("q") ?? ""} />
      ) : mode === "explore" ? (
        <FeedPage embedded />
      ) : mode === "simple" ? (
        <SimpleSearchPage embedded />
      ) : (
        <CardSearch mode="standard" />
      )}
      </FlowPanel>
    </div>
  );
}