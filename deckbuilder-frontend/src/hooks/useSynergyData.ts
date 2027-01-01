import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchCardsByNames } from "../lib/scryfallApi";
import type { Agrees } from "../lib/suggest";
import type { CommunityMark } from "../lib/synergy/engine";
import { listMarksForOracles, listScopes, onMarksChanged, scopeKey } from "../services/mechanicMarkService";

type CardRef = { name: string; oracle_id: string };

/** A list that keeps its identity until its members change, so quantity edits don't refetch. */
function useStableList(values: string[]): string[] {
  const key = JSON.stringify([...new Set(values.filter(Boolean))].sort());
  return useMemo(() => JSON.parse(key) as string[], [key]);
}

/** The marks people and the owner have accepted on these cards. Null until they are in. */
export function useAcceptedMarks(cards: { oracle_id: string }[]) {
  const oracleIds = useStableList(cards.map((card) => card.oracle_id));
  const [got, setGot] = useState<{ marks: CommunityMark[] | null; error: string | null; turn: number }>({ marks: null, error: null, turn: 0 });

  const [turn, setTurn] = useState(0);
  const refresh = useCallback(() => setTurn((n) => n + 1), []);
  // A mark changed on one of the cards here shows up without asking for it.
  useEffect(() => onMarksChanged(refresh), [refresh]);

  useEffect(() => {
    if (!oracleIds.length) return;
    let cancelled = false;
    void Promise.all([listMarksForOracles(oracleIds), listScopes(oracleIds)]).then(([{ marks: found, error }, scopes]) => {
      if (cancelled) return;
      if (error) {
        setGot((was) => ({ ...was, error, turn }));
        return;
      }
      setGot({
        error: null,
        turn,
        marks: found
          .filter((mark) => mark.status === "accepted" || mark.status === "locked")
          .map((mark) => ({ key: mark.oracle_id, mechanic: mark.mechanic_id, relation: mark.relation, ...scopes.get(scopeKey(mark.oracle_id, mark.mechanic_id)) })),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [oracleIds, turn]);

  return { ...got, busy: got.turn !== turn && oracleIds.length > 0, refresh };
}

const NO_MARKS: CommunityMark[] = [];

/**
 * Whether one of these cards helps another by its rules text. Null until the text is in, and for good
 * where it can't be read: `done` tells the two apart.
 */
export function useWording(cards: CardRef[]): { agrees: Agrees | null; done: boolean } {
  const names = useStableList(cards.map((card) => card.name));
  const [got, setGot] = useState<{ agrees: Agrees | null; done: boolean }>({ agrees: null, done: false });

  useEffect(() => {
    if (!names.length) return;
    let cancelled = false;
    // The reader is only needed here, so it is not in the page's first download.
    void Promise.all([fetchCardsByNames(names), import("../lib/wording/helps")])
      .then(([{ byName }, { wordingOf }]) => {
        if (cancelled) return;
        const found = [...new Map([...byName.values()].filter((card) => card.oracle_id).map((card) => [card.oracle_id!.toLowerCase(), card])).entries()];
        setGot({
          done: true,
          agrees: wordingOf(
            found.map(([id, card]) => {
              const faces = card.card_faces?.some((face) => face.oracle_text) ? card.card_faces : [card];
              return { id, name: card.name, cmc: card.cmc ?? 0, faces: faces.map((face) => ({ type: face.type_line ?? "", text: face.oracle_text ?? "" })) };
            })
          ),
        });
      })
      .catch(() => {
        if (!cancelled) setGot((was) => ({ ...was, done: true }));
      });
    return () => {
      cancelled = true;
    };
  }, [names]);

  return got;
}

/**
 * Rules text, keywords (both by lower-case name) and accepted mechanic marks for
 * a set of cards.
 */
export function useSynergyData(cards: CardRef[]) {
  const names = useStableList(cards.map((card) => card.name));
  const { marks: accepted, error, busy, refresh } = useAcceptedMarks(cards);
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

  return { text, keywords, marks, marksIn: accepted !== null, marksFailed: accepted === null && error !== null, marksBusy: busy, refreshMarks: refresh };
}
