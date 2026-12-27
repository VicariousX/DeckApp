import { useEffect, useMemo, useState } from "react";
import { useScryfallSearch } from "./useScryfallSearch";
import { useScrollWindow } from "./useScrollWindow";
import { planSearch, type SearchPlan } from "../lib/mechanics/search";
import { collectBranches, markedIds } from "../lib/search/collect";
import type { ScryfallCard } from "../types/scryfallCard";

type PageChunk = { page: number; cards: ScryfallCard[] };

/**
 * Owns the accumulated Scryfall page stream, mechanic filtering, and the
 * flat scroll list. SearchResultsPage and SearchResultsPanel both consume
 * this so page-loading and start-index logic live in one place.
 */
export function useSearchStream(query: string, apiOrder: string, sortDir: "asc" | "desc") {
  const plan = useMemo(() => planSearch(query), [query]);
  const collected = plan.kind === "collect";
  const [mechCards, setMechCards] = useState<ScryfallCard[]>([]);
  const [mechPartial, setMechPartial] = useState(false);
  const [mechLoading, setMechLoading] = useState(false);
  const [mechError, setMechError] = useState<string | null>(null);
  const [excluded, setExcluded] = useState<{ plan: SearchPlan; ids: Set<string> } | null>(null);
  const [stream, setStream] = useState<PageChunk[]>([]);

  const { cards: pageCards, cardsQuery, total, hasMoreApi, apiPage, isLoading, isError, errorMessage, run, goApiPage } =
    useScryfallSearch();

  const excluding = plan.kind === "live" && plan.exclude.length > 0;
  const banned = excluding && excluded?.plan === plan ? excluded.ids : null;
  const cards = useMemo(() => {
    if (!excluding) return pageCards;
    // Until the marks are in, there is no telling which cards to leave out.
    return banned ? pageCards.filter((card) => !banned.has(card.oracle_id?.toLowerCase() ?? "")) : [];
  }, [pageCards, excluding, banned]);

  const rankByEdhrec = apiOrder === "edhrec";

  useEffect(() => {
    let cancel = false;
    setMechCards([]);
    setMechPartial(false);
    setMechError(plan.kind === "error" ? plan.message : null);
    if (plan.kind === "error" || (plan.kind === "live" && !plan.exclude.length)) {
      setMechLoading(false);
      return;
    }
    setMechLoading(true);
    void (async () => {
      try {
        if (plan.kind === "live") {
          const ids = await markedIds(plan.exclude);
          if (!cancel) setExcluded({ plan, ids });
          return;
        }
        const found = await collectBranches(plan.branches, rankByEdhrec, () => cancel);
        if (cancel) return;
        setMechCards(found.cards);
        setMechPartial(found.partial);
      } catch (err) {
        if (!cancel) setMechError(err instanceof Error ? err.message : "Mechanic search failed");
      } finally {
        if (!cancel) setMechLoading(false);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [plan, rankByEdhrec]);

  const liveQuery = plan.kind === "live" ? plan.query : "";
  useEffect(() => {
    setStream([]);
    if (liveQuery) void run(liveQuery, apiOrder, sortDir);
  }, [liveQuery, apiOrder, sortDir, run]);

  useEffect(() => {
    if (!cards.length || cardsQuery !== liveQuery) return;
    setStream((prev) => {
      const next = prev.filter((p) => p.page !== apiPage);
      next.push({ page: apiPage, cards });
      next.sort((a, b) => a.page - b.page);
      return next;
    });
  }, [cards, cardsQuery, liveQuery, apiPage]);

  // Leaving marked cards out can empty a whole page while later pages still have matches.
  const emptiedPage =
    banned !== null && cardsQuery === liveQuery && !isLoading && !isError && pageCards.length > 0 && !cards.length && hasMoreApi;
  useEffect(() => {
    if (emptiedPage) void goApiPage(apiPage + 1);
  }, [emptiedPage, apiPage, goApiPage]);

  const { scrollCards } = useScrollWindow(stream);

  /** Index of the first card of the current catalog page inside the scroll list. */
  function scrollStartIndexFor(visible: ScryfallCard[]): number {
    if (!scrollCards.length || !visible.length) return 0;
    const firstId = visible[0].id;
    const idx = scrollCards.findIndex((c) => c.id === firstId);
    return idx >= 0 ? idx : 0;
  }

  return {
    /** Results were gathered up front into mechCards, instead of arriving page by page. */
    collected,
    mechCards,
    mechPartial,
    mechLoading: mechLoading || emptiedPage,
    mechError,
    /** Scryfall counted cards that are left out here, so its total is only an upper limit. */
    totalIsLimit: Boolean(banned?.size),
    stream,
    cards,
    total,
    hasMoreApi,
    apiPage,
    isLoading,
    isError,
    errorMessage,
    goApiPage,
    scrollCards,
    scrollStartIndexFor,
  };
}
