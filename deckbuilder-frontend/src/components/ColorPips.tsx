import { normalizeColorIdentity } from "../lib/cards/cardSort";
import { renderManaSymbol } from "../utils/symbols";

export function ColorPips({ identity, size = 14 }: { identity?: string[] | null; size?: number }) {
  const colors = normalizeColorIdentity(identity);
  const shown = colors.length > 0 ? colors : ["C"];
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }} aria-label={colors.length > 0 ? colors.join(" ") : "Colorless"}>
      {shown.map((color) => (
        <span key={color} style={{ display: "inline-flex" }}>
          {renderManaSymbol(`{${color}}`, size)}
        </span>
      ))}
    </span>
  );
}
