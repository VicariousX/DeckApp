import { useSearchParams } from "react-router-dom";
import { CardSearch } from "../components/CardSearch";
import { AdvancedSearch } from "../components/search/AdvancedSearch";
import { SEARCH_MODES } from "../lib/search/modes";
import { SearchModeSwitch } from "../components/SearchModeSwitch";
import { FlowPanel } from "../layout/FlowPanel";
import { SimpleSearchPage } from "./SimpleSearchPage";
import { MarkCatalog } from "../components/marks/MarkCatalog";
import { FeedPage } from "./FeedPage";
import transitions from "../styles/pageTransitions.module.css";
import styles from "./SearchPage.module.css";

export function SearchPage() {
  const [params] = useSearchParams();
  const raw = params.get("mode");
  const mode =
    raw === "advanced" ? "advanced" : raw === "simple" ? "simple" : raw === "explore" ? "explore" : raw === "marks" ? "marks" : "standard";
  const blurb =
    mode === "advanced"
      ? "Write a query in Scryfall’s search syntax."
      : mode === "explore"
        ? "A scrolling mix of new cards and synergies."
        : mode === "marks"
          ? params.get("view") === "check" ? "Compare cards with their marks." : params.get("view") === "suggestions" ? "Vote on marks people suggested or questioned." : "Pick a mark to find the cards that cause it or benefit from it."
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
      <FlowPanel id={mode} order={SEARCH_MODES.map((item) => item.id)} kind="mode">
      {mode === "advanced" ? (
        <AdvancedSearch initialQuery={params.get("q") ?? ""} />
      ) : mode === "explore" ? (
        <FeedPage embedded />
      ) : mode === "marks" ? (
        <MarkCatalog />
      ) : mode === "simple" ? (
        <SimpleSearchPage embedded />
      ) : (
        <CardSearch mode="standard" initialQuery={params.get("q") ?? ""} />
      )}
      </FlowPanel>
    </div>
  );
}