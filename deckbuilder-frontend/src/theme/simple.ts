/** The five places a theme color can be put by hand. */
export const COLOR_SLOTS = [
  { id: "deck", label: "Name: Deck" },
  { id: "app", label: "Name: App" },
  { id: "bar", label: "Top bar" },
  { id: "button", label: "Buttons" },
  { id: "hover", label: "Hover and links" },
] as const;

/** The first slots, the name and the bar, can also go without a theme color. */
export const PLAIN_SLOTS = 3;

/** Where theme colors show: on the bar and buttons, behind the page, on both, or nowhere. */
export type ThemeScope = "buttons" | "background" | "both" | "neither";

export function readThemeScope(value: unknown): ThemeScope {
  if (value === "buttons" || value === "background" || value === "both" || value === "neither") return value;
  return "both";
}

export const scopeOf = (onButtons: boolean, onPage: boolean): ThemeScope =>
  onButtons ? (onPage ? "both" : "buttons") : onPage ? "background" : "neither";
export const onButtons = (scope: ThemeScope) => scope === "buttons" || scope === "both";
export const onPage = (scope: ThemeScope) => scope === "background" || scope === "both";

export type SlotChoice = number | "standard" | "active";
export type SimpleSlots = [SlotChoice, SlotChoice, SlotChoice, SlotChoice, SlotChoice];

export function autoSlots(count: number): SimpleSlots {
  const last = Math.max(0, count - 1);
  if (count <= 1) return ["standard", "standard", 0, 0, 0];
  return [0, 1, Math.min(2, last), Math.min(3, last), Math.min(4, last)];
}

export function readSimpleSlots(value: unknown, count: number, motion?: unknown): SimpleSlots {
  const fallback = autoSlots(count);
  const source = Array.isArray(value) ? value : [];
  const slots = fallback.map((item, index) => {
    const next = source[index];
    if (next === "active") return "active";
    if (next === "standard" && index < PLAIN_SLOTS) return "standard";
    if (typeof next === "number" && next >= 0 && next < count) return next;
    return item;
  }) as SimpleSlots;
  const moving = motion === "active" || motion === "alive";
  if (moving && source.length > 0 && source.every((item) => typeof item === "number")) slots[4] = "active";
  return slots;
}
