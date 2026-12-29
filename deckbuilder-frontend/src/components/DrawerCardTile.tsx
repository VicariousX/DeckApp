import type { DrawerCardView } from "../types/drawer";
import { CardTile } from "./CardTile";

type Props = {
  card: DrawerCardView;
  showTierMark: boolean;
  onOpen: () => void;
  onRemove: () => void;
  onTier: (next: number) => void;
  onContextMenu?: (e: { preventDefault: () => void; clientX: number; clientY: number }) => void;
};

/** A card in a drawer: its tier, and its own way out, since the tier is not a number of copies. */
export function DrawerCardTile({
  card,
  showTierMark,
  onOpen,
  onRemove,
  onTier,
  onContextMenu,
}: Props) {
  return (
    <CardTile
      face={{
        name: card.name,
        imageUrl: card.image_url,
        scryfallId: card.scryfall_id,
        oracleId: card.oracle_id,
      }}
      ear={showTierMark ? card.tier ?? 1 : undefined}
      onOpen={onOpen}
      onContextMenu={onContextMenu}
      tools={{ tier: card.tier ?? 1, onTier, onRemove, removeLabel: "Remove from this drawer" }}
    />
  );
}

export { CardTileField as DrawerTileField } from "./CardTile";
