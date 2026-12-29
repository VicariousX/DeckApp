import { Fragment } from "react";
import { BUILTIN_FORMATS } from "../lib/formats/rules";
import type { ScryfallCard } from "../types/scryfallCard";
import { getFaceImage, getFaces } from "../utils/scryfall";
import { parseManaCost, renderManaSymbol, renderTextWithSymbols } from "../utils/symbols";
import styles from "./CardDetail.module.css";

type Props = {
  card: ScryfallCard;
  /**
   * When true (custom upload or non-default preferred printing), hide
   * printing-specific flavor text and artist credit.
   */
  hidePrintingMeta?: boolean;
  compact?: boolean;
};

type Stats = { power?: string; toughness?: string; loyalty?: string; defense?: string };

function statsOf({ power, toughness, loyalty, defense }: Stats): { label: string; value: string } | null {
  if (power != null || toughness != null) return { label: "Power and toughness", value: `${power ?? "–"}/${toughness ?? "–"}` };
  if (loyalty != null) return { label: "Loyalty", value: `Loyalty ${loyalty}` };
  if (defense != null) return { label: "Defense", value: `Defense ${defense}` };
  return null;
}

const STATUS: Record<string, string> = { banned: "banned", restricted: "restricted" };

function Legality({ legalities }: { legalities: Record<string, string> }) {
  const formats = BUILTIN_FORMATS.filter((format) => format.legalityKey && legalities[format.legalityKey]);
  if (!formats.length) return null;
  return (
    <ul className={styles.legality} aria-label="Format legality">
      {formats.map((format) => {
        const status = legalities[format.legalityKey];
        const legal = status === "legal";
        return (
          <li key={format.id} className={legal ? styles.legal : STATUS[status] ? styles.banned : styles.notLegal}>
            <span aria-hidden>{legal ? "✓" : "✕"}</span> {format.name}
            {legal ? null : <span className={styles.legalityNote}> {STATUS[status] ?? "not legal"}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function CardDetail({ card, hidePrintingMeta = false, compact = false }: Props) {
  const faces = getFaces(card);
  const single = faces.length === 1;
  const bgUrl =
    faces[0]?.image_uris?.art_crop ||
    faces[0]?.image_uris?.normal ||
    faces[0]?.image_uris?.large ||
    getFaceImage(card, 0);
  const artists = [...new Set(faces.map((face) => face.artist).filter(Boolean))];

  return (
    <div className={`${styles.detailContainer}${compact ? ` ${styles.compact}` : ""}`}>
      <div
        className={styles.modalBackgroundImage}
        style={bgUrl ? { backgroundImage: `url(${bgUrl})` } : undefined}
      />

      {faces.map((face, i) => {
        const stats = statsOf(single ? { ...card, ...face, power: card.power ?? face.power, toughness: card.toughness ?? face.toughness } : face);
        const flavor = face.flavor_text ?? (single ? card.flavor_text : undefined);
        return (
          <Fragment key={`${face.name}-${i}`}>
            {i > 0 ? <div className={styles.divider} /> : null}
            <div className={styles.manaRow}>
              <div className={styles.cardName}>{face.name}</div>
              {face.mana_cost
                ? parseManaCost(face.mana_cost).map((symbol, at) => (
                    <span key={at} className={styles.manaSymbol}>
                      {renderManaSymbol(symbol, 22)}
                    </span>
                  ))
                : null}
            </div>
            {face.type_line || stats ? (
              <div className={styles.typeRow}>
                <div className={styles.typeLine}>{face.type_line}</div>
                {stats ? (
                  <div className={styles.stats} title={stats.label}>
                    {stats.value}
                  </div>
                ) : null}
              </div>
            ) : null}
            {face.oracle_text ? (
              <div className={styles.oracleText}>{renderTextWithSymbols(face.oracle_text, 16)}</div>
            ) : null}
            {!hidePrintingMeta && flavor ? <div className={styles.flavorText}>{flavor}</div> : null}
          </Fragment>
        );
      })}

      <div className={styles.divider} />

      {card.legalities ? <Legality legalities={card.legalities} /> : null}

      <div className={styles.infoRow}>
        <div className={styles.setName}>
          {hidePrintingMeta ? "Alternate art" : card.set_name}
        </div>
        {!hidePrintingMeta && (
          <div className={styles.rarityBadge}>{card.rarity}</div>
        )}
      </div>

      {!hidePrintingMeta && artists.length ? (
        <div className={styles.artistLine}>
          Illustrated by {artists.join(" and ")}
        </div>
      ) : null}
    </div>
  );
}
