import { useMemo } from "react";
import { SCRYFALL_ORDER, sortCards } from "../lib/search/sortCards";
import { useSearchStream } from "./useSearchStream";

/** Stands for the last page of whatever loads next. */
export const LAST_PAGE = Infinity;

type Options = {
  query: string;
  sortKey: string;
  sortDir: "asc" | "desc";
  pageSize: number;
  /** The page of cards shown, within what is loaded. */
  viewPage: number;
  setViewPage: (page: number) => void;
  scrolling: boolean;
};

/** Search results sorted and cut into pages, for the results page and the deck page's panel. */
export function useResultPages({ query, sortKey, sortDir, pageSize, viewPage, setViewPage, scrolling }: Options) {
  const stream = useSearchStream(query, SCRYFALL_ORDER.has(sortKey) ? sortKey : "", sortDir);
  const { collected, mechCards, cards, scrollCards, hasMoreApi, apiPage, goApiPage, total, totalIsLimit } = stream;

  const sorted = useMemo(
    () => sortCards(collected ? mechCards : cards, sortKey, sortDir),
    [cards, mechCards, collected, sortDir, sortKey]
  );

  const searching = stream.isLoading || stream.mechLoading;
  const failed = stream.isError || Boolean(stream.mechError);
  const pagesHere = Math.max(1, Math.ceil(sorted.length / pageSize));
  const page = Math.min(viewPage, pagesHere);
  const visible = sorted.slice((page - 1) * pageSize, page * pageSize);
  const start = sorted.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, sorted.length);
  const known = collected ? sorted.length : `${totalIsLimit && total ? "up to " : ""}${total || sorted.length}`;

  let resultCards = visible;
  if (scrolling && collected) resultCards = sorted;
  else if (scrolling && scrollCards.length) resultCards = scrollCards;

  const firstPage = stream.stream[0]?.page ?? apiPage;
  const lastPage = stream.stream.at(-1)?.page ?? apiPage;
  const streaming = scrolling && !collected && !searching;

  return {
    sorted,
    searching,
    failed,
    errorMessage: stream.mechError || stream.errorMessage || "Search failed. Edit the query and try again.",
    partial: stream.mechPartial && !searching,
    countLabel: searching ? "Searching…" : failed ? "Search failed." : `${start}–${end} of ${known}`,
    resultCards,
    scrollStartIndex: scrolling ? stream.scrollStartIndexFor(visible) : 0,
    onReachEnd: streaming && hasMoreApi ? () => void goApiPage(lastPage + 1) : undefined,
    onReachStart: streaming && firstPage > 1 ? () => void goApiPage(firstPage - 1) : undefined,
    canPrev: page > 1 || (!collected && apiPage > 1),
    canNext: page < pagesHere || (!collected && hasMoreApi),
    async nextPage() {
      if (page < pagesHere) return setViewPage(page + 1);
      if (collected || !hasMoreApi) return;
      setViewPage(1);
      await goApiPage(apiPage + 1);
    },
    async prevPage() {
      if (page > 1) return setViewPage(page - 1);
      if (collected || apiPage <= 1) return;
      setViewPage(LAST_PAGE);
      await goApiPage(apiPage - 1);
    },
    page,
  };
}
