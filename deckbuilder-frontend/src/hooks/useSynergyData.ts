import { useEffect, useMemo, useState } from "react";
import { fetchCardsByNames } from "../lib/scryfallApi";
import type { CommunityMark } from "../lib/synergy/engine";
import { listMarksForOracles } from "../services/mechanicMarkService";

type CardRef = { name: string; oracle_id: string };

/** A list that keeps its identity until its members change, so quantity edits don't refetch. */
function useStableList(values: string[]): string[] {
  const key = JSON.stringify([...new Set(values.filter(Boolean))].sort());
  return useMemo(() => JSON.parse(key) as string[], [key]);
}

/** The marks people and the owner have accepted on these cards. Null until they are in. */
export function useAcceptedMarks(cards: { oracle_id: string }[]): { marks: CommunityMark[] | null; error: string | null } {
  const oracleIds = useStableList(cards.map((card) => card.oracle_id));
  const [got, setGot] = useState<{ marks: CommunityMark[] | null; error: string | null }>({ marks: null, error: null });

  useEffect(() => {
    if (!oracleIds.length) return;
    let cancelled = false;
    void listMarksForOracles(oracleIds).then(({ marks: found, error }) => {
      if (cancelled) return;
      if (error) {
        setGot((was) => ({ ...was, error }));
        return;
      }
      setGot({
        error: null,
        marks: found
          .filter((mark) => mark.status === "accepted" || mark.status === "locked")
          .map((mark) => ({ key: mark.oracle_id, mechanic: mark.mechanic_id, relation: mark.relation })),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [oracleIds]);

  return got;
}

const NO_MARKS: CommunityMark[] = [];

/**
 * Rules text, keywords (both by lower-case name) and accepted mechanic marks for
 * a set of cards.
 */
export function useSynergyData(cards: CardRef[]) {
  const names = useStableList(cards.map((card) => card.name));
  const { marks: accepted, error } = useAcceptedMarks(cards);
  const marks = accepted ?? NO_MARKS;
  const [text, setText] = useState<Record<string, string>>({});
  const [keywords, setKeywords] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (!names.length) return;
    let cancelled = false;
    void fetchCardsByNames(names).then(({ byName }) => {
      if (cancelled) return;
      const nextText: Record<string, string> = {};
      const nextKeywords: Record<string, string[]> = {};
      for (const [name, card] of byName) {
        nextText[name] = [card.oracle_text, ...(card.card_faces ?? []).map((face) => face.oracle_text)]
          .filter(Boolean)
          .join("\n");
        nextKeywords[name] = card.keywords ?? [];
      }
      setText(nextText);
      setKeywords(nextKeywords);
    });
    return () => {
      cancelled = true;
    };
  }, [names]);

  return { text, keywords, marks, marksIn: accepted !== null, marksFailed: accepted === null && error !== null };
}
