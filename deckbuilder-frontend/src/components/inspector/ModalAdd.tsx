import { addTools, useAddTarget } from "../../hooks/useAddTarget";
import type { ScryfallCard } from "../../types/scryfallCard";
import type { TileTools } from "../CardTools";
import type { ReactNode } from "react";

/** The add tools for pages that have none of their own. Shares the locked target with search. */
export function WithAddTools({ card, children }: { card: ScryfallCard; children: (tools: TileTools) => ReactNode }) {
  const adding = useAddTarget();
  return (
    <>
      {children(addTools(adding, card))}
      {adding.ui}
    </>
  );
}
