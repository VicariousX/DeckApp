import { useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { SimpleSearchForm } from "../components/search/SimpleSearchForm";
import { decodeSimpleState, encodeSimpleState } from "../lib/search/simpleQuery";
import transitions from "../styles/pageTransitions.module.css";
import pageStyles from "./SearchPage.module.css";

export function SimpleSearchPage({ embedded = false }: { embedded?: boolean }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const saved = params.get("ss") ?? "";
  const initial = useMemo(() => (saved ? decodeSimpleState(saved) : null), [saved]);

  const form = (
    <SimpleSearchForm
      key={saved}
      initial={initial}
      onSearch={(query, state) =>
        navigate(
          `/search/results?q=${encodeURIComponent(query)}&mode=simple&ss=${encodeURIComponent(encodeSimpleState(state))}`
        )
      }
    />
  );

  if (embedded) return form;
  return <div className={`${transitions.page} ${pageStyles.page}`}>{form}</div>;
}
