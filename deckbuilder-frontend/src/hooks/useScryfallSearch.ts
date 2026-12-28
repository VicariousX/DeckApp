import { useCallback, useRef, useState } from "react";
import { rememberCards } from "../lib/scryfallApi";
import { fetchProxiedScryfall } from "../lib/scryfallProxy";
import type { ScryfallCard } from "../types/scryfallCard";

type SearchJson = {
  data?: ScryfallCard[];
  total_cards?: number;
  has_more?: boolean;
};

export function useScryfallSearch() {
  const [cards, setCards] = useState<ScryfallCard[]>([]);
  /** The query `cards` belongs to, which trails `query` while a search loads. */
  const [cardsQuery, setCardsQuery] = useState("");
  const latest = useRef(0);
  const [total, setTotal] = useState(0);
  const [hasMoreApi, setHasMoreApi] = useState(false);
  const [apiPage, setApiPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [isError, setIsError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState("");
  const [dir, setDir] = useState<"asc" | "desc">("asc");

  const fetchPage = useCallback(
    async (
      q: string,
      page: number,
      ord: string,
      direction: "asc" | "desc"
    ) => {
      const request = ++latest.current;
      const trimmed = q.trim();
      if (!trimmed) {
        setCards([]);
        setTotal(0);
        setIsError(false);
        setErrorMessage(null);
        return;
      }
      setIsLoading(true);
      setIsError(false);
      setErrorMessage(null);
      try {
        const qs = new URLSearchParams({
          q: trimmed,
          page: String(page),
        });
        if (ord) {
          qs.set("order", ord);
          qs.set("dir", direction);
        }
        const response = await fetchProxiedScryfall(`/api/scryfall?${qs.toString()}`);
        // Scryfall answers 404 when nothing matches.
        const none = response.status === 404;
        if (!response.ok && !none) {
          const body = (await response.json().catch(() => null)) as { details?: string; error?: string } | null;
          throw new Error(body?.details || body?.error || `Search failed (${response.status}).`);
        }
        const json: SearchJson = none ? {} : await response.json();
        if (request !== latest.current) return;
        rememberCards(json.data ?? []);
        setCards(json.data ?? []);
        setCardsQuery(trimmed);
        setTotal(json.total_cards ?? json.data?.length ?? 0);
        setHasMoreApi(Boolean(json.has_more));
        setApiPage(page);
      } catch (err) {
        if (request !== latest.current) return;
        const msg = err instanceof Error ? err.message : "Unknown error";
        console.error("Scryfall search failed:", msg, err);
        setIsError(true);
        setErrorMessage(msg);
        setCards([]);
      } finally {
        if (request === latest.current) setIsLoading(false);
      }
    },
    []
  );

  const run = useCallback(
    async (q: string, ord = "", direction: "asc" | "desc" = "asc") => {
      setQuery(q.trim());
      setOrder(ord);
      setDir(direction);
      setApiPage(1);
      await fetchPage(q, 1, ord, direction);
    },
    [fetchPage]
  );

  const goApiPage = useCallback(
    async (page: number) => {
      if (page < 1 || isLoading) return;
      await fetchPage(query, page, order, dir);
    },
    [dir, fetchPage, isLoading, order, query]
  );

  return {
    cards,
    cardsQuery,
    total,
    hasMoreApi,
    apiPage,
    isLoading,
    isError,
    errorMessage,
    query,
    run,
    goApiPage,
  };
}