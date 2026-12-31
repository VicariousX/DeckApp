import { useEffect, useState } from "react";
import type { ConfirmedCombo } from "../lib/confirmed";
import { confirmCombos } from "../services/comboCheck";

const NONE: ConfirmedCombo[] = [];
/** While a deck is being changed, only the last change is asked about. */
const SETTLE = 900;

/** The listed combos among these cards, asked for only while `open`. */
export function useConfirmedCombos(cards: string[], commanders: string[], open: boolean) {
  const key = JSON.stringify([[...new Set(cards)].sort(), [...new Set(commanders)].sort()]);
  const [got, setGot] = useState<{ key: string; list: ConfirmedCombo[]; failed: boolean } | null>(null);
  const [turn, setTurn] = useState(0);
  const wanted = open && new Set([...cards, ...commanders]).size > 1;
  const first = !got;

  useEffect(() => {
    if (!wanted) return;
    let gone = false;
    const wait = setTimeout(() => {
      const [main, lead] = JSON.parse(key) as [string[], string[]];
      confirmCombos(main, lead).then(
        (list) => !gone && setGot({ key, list, failed: false }),
        () => !gone && setGot((was) => ({ key, list: was?.list ?? NONE, failed: true }))
      );
    }, first ? 0 : SETTLE);
    return () => {
      gone = true;
      clearTimeout(wait);
    };
    // Only the first question goes out at once, which is not a reason to ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, wanted, turn]);

  return {
    list: wanted ? got?.list ?? NONE : NONE,
    busy: wanted && got?.key !== key,
    failed: wanted && got?.key === key && got.failed,
    retry: () => {
      setGot((was) => was && { ...was, key: "" });
      setTurn((n) => n + 1);
    },
  };
}
