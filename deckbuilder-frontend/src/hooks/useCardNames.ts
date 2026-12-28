import { useEffect, useState } from "react";
import { fetchAutocomplete } from "../lib/scryfallApi";

const WAIT = 180;

/**
 * Card names starting with what has been typed. Pass "" when suggestions are
 * not wanted. An answer that arrives after the text has moved on is dropped.
 */
export function useCardNames(typed: string, limit = 12): string[] {
  const query = typed.trim();
  const [found, setFound] = useState<{ query: string; names: string[] }>({ query: "", names: [] });

  useEffect(() => {
    if (query.length < 2) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void fetchAutocomplete(query).then(({ names }) => {
        if (!cancelled) setFound({ query, names });
      });
    }, WAIT);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  // The last answer stays up while the next one loads, as long as it is still about the same start.
  const current = query.length >= 2 && found.query.length >= 2 && query.toLowerCase().startsWith(found.query.toLowerCase());
  return current ? found.names.slice(0, limit) : NONE;
}

const NONE: string[] = [];
