import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { fitsColorIdentity } from "../lib/cards/cardSort";
import { getPreferredPrintsByOracle } from "../lib/catalog/db";
import { loadCombos, type ComboCard, type ComboLock } from "../lib/combos";
import { loadRemoteCombos } from "../services/comboService";
import type { DeckCard } from "../types/deck";
import styles from "./DeckComboPanel.module.css";

type Props = {
  cards: DeckCard[];
  commanderIdentity: string[];
  onAdd: (card: ComboCard) => void;
};

type Piece = {
  card: ComboCard;
  inDeck: boolean;
};

type Row = {
  combo: ComboLock;
  present: boolean;
  have: number;
  need: number;
  pieces: Piece[];
};

function piecesOf(combo: ComboLock, inDeck: Set<string>): Piece[] {
  const seen = new Set<string>();
  const pieces: Piece[] = [];
  for (const column of combo.columns) {
    for (const card of column.cards) {
      const key = card.oracle_id.toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      pieces.push({ card, inDeck: inDeck.has(key) });
    }
  }
  return pieces;
}

function columnFilled(combo: ComboLock, inDeck: Set<string>): { filled: number; total: number } {
  const columns = combo.columns.filter((column) => column.cards.length > 0);
  const filled = columns.filter((column) =>
    column.cards.some((card) => inDeck.has(card.oracle_id.toLowerCase()))
  ).length;
  return { filled, total: columns.length };
}

export function DeckComboPanel({ cards, commanderIdentity, onAdd }: Props) {
  const { user } = useAuth();
  const [combos, setCombos] = useState<ComboLock[]>([]);
  const [colors, setColors] = useState<Record<string, string[] | null>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    void loadRemoteCombos(user?.id ?? null).then((remote) => {
      if (cancel) return;
      setCombos(remote ?? loadCombos(user?.id ?? null));
      setLoading(false);
    });
    return () => {
      cancel = true;
    };
  }, [user?.id]);

  const oracleIds = useMemo(
    () => [...new Set(combos.flatMap((combo) => combo.columns.flatMap((column) => column.cards.map((card) => card.oracle_id.toLowerCase()))))],
    [combos]
  );

  useEffect(() => {
    if (!oracleIds.length) return;
    let cancel = false;
    void getPreferredPrintsByOracle(oracleIds).then((prints) => {
      if (cancel) return;
      const next: Record<string, string[] | null> = {};
      for (const [oracle, card] of prints) {
        next[oracle] = card.color_identity ?? [];
      }
      setColors(next);
    }).catch(() => {});
    return () => {
      cancel = true;
    };
  }, [oracleIds]);

  const inDeck = useMemo(
    () => new Set(cards.map((card) => card.oracle_id.toLowerCase())),
    [cards]
  );

  const rows = useMemo(() => {
    const out: Row[] = [];
    for (const combo of combos) {
      const progress = columnFilled(combo, inDeck);
      if (!progress.total) continue;
      const present = progress.filled === progress.total;
      const pieces = piecesOf(combo, inDeck);
      const have = pieces.filter((piece) => piece.inDeck).length;
      if (!present && have === 0) continue;
      if (!present && commanderIdentity.length) {
        const open = combo.columns.filter(
          (column) => column.cards.length > 0 && !column.cards.some((card) => inDeck.has(card.oracle_id.toLowerCase()))
        );
        const legal = open.every((column) =>
          column.cards.some((card) => {
            const identity = colors[card.oracle_id.toLowerCase()];
            return identity == null || fitsColorIdentity(identity, commanderIdentity);
          })
        );
        if (!legal) continue;
      }
      out.push({ combo, present, have, need: pieces.length, pieces });
    }
    out.sort((a, b) => Number(b.present) - Number(a.present) || b.have - a.have || a.combo.name.localeCompare(b.combo.name));
    return out;
  }, [combos, colors, commanderIdentity, inDeck]);

  const present = rows.filter((row) => row.present);
  const started = rows.filter((row) => !row.present);

  if (loading) return <p className={styles.note}>Loading your combos…</p>;
  if (!combos.length) {
    return (
      <p className={styles.note}>
        No combos on this account yet. Build them on the <Link to="/combos">Combos</Link> page.
      </p>
    );
  }
  if (!rows.length) {
    return (
      <p className={styles.note}>
        None of your combos share a card with this deck. <Link to="/combos">Edit combos</Link>
      </p>
    );
  }

  return (
    <div className={styles.list}>
      <p className={styles.note}>
        {present.length} in this deck · {started.length} started
      </p>
      {present.length > 0 && <Section title="In this deck" rows={present} onAdd={onAdd} />}
      {started.length > 0 && <Section title="One or more pieces" rows={started} onAdd={onAdd} />}
    </div>
  );
}

function Section({ title, rows, onAdd }: { title: string; rows: Row[]; onAdd: (card: ComboCard) => void }) {
  return (
    <section className={styles.section}>
      <h3 className={styles.heading}>{title}</h3>
      {rows.map((row) => (
        <article key={row.combo.id} className={styles.combo}>
          <header className={styles.comboHead}>
            <strong>{row.combo.name}</strong>
            <span>{row.present ? "Ready" : `${row.have} of ${row.need}`}</span>
          </header>
          <ul className={styles.pieces}>
            {row.pieces.map((piece) => (
              <li key={piece.card.oracle_id} className={piece.inDeck ? styles.in : styles.missing}>
                <span>{piece.card.name}</span>
                {piece.inDeck ? (
                  <em>In deck</em>
                ) : row.present ? null : (
                  <button type="button" onClick={() => onAdd(piece.card)}>
                    Add
                  </button>
                )}
              </li>
            ))}
          </ul>
        </article>
      ))}
    </section>
  );
}
