export const SIMPLE_DESIGNS = [
  { id: "blank", label: "Blank", hint: "A plain page." },
  { id: "still", label: "Still", hint: "One color fades in from the top and one from the bottom." },
  { id: "flow", label: "Flow", hint: "The theme colors drift slowly across the top and bottom." },
] as const;

export const SIMPLE_SLOTS = [
  { id: "deck", label: "Name: Deck" },
  { id: "app", label: "Name: App" },
  { id: "bar", label: "Top bar" },
  { id: "button", label: "Buttons" },
  { id: "hover", label: "Hover" },
] as const;

export const THEME_SCOPES = [
  { id: "buttons", label: "Buttons", hint: "Theme colors are on the bar and buttons. The page behind stays plain." },
  { id: "background", label: "Background", hint: "Theme colors are behind the page. The bar and buttons stay plain." },
  { id: "both", label: "Both", hint: "Theme colors are on the bar, the buttons and behind the page." },
  { id: "neither", label: "Neither", hint: "Only the light level shows. Theme colors are off." },
] as const;

export type ThemeScope = (typeof THEME_SCOPES)[number]["id"];
export type SimpleDesign = (typeof SIMPLE_DESIGNS)[number]["id"];

export function readThemeScope(value: unknown): ThemeScope {
  if (value === "buttons" || value === "background" || value === "both" || value === "neither") return value;
  return "both";
}
export type SimpleMotion = "static" | "active";
export type SlotChoice = number | "standard" | "active";
export type SimpleSlots = [SlotChoice, SlotChoice, SlotChoice, SlotChoice, SlotChoice];

export function autoSlots(count: number): SimpleSlots {
  const last = Math.max(0, count - 1);
  if (count <= 1) return ["standard", "standard", 0, 0, 0];
  return [0, 1, Math.min(2, last), Math.min(3, last), Math.min(4, last)];
}

export function readSimpleDesign(value: unknown): SimpleDesign {
  if (value === "blank" || value === "still" || value === "flow") return value;
  if (value === "horizon") return "still";
  return "blank";
}

export function readSimpleMotion(value: unknown): SimpleMotion {
  return value === "active" || value === "alive" ? "active" : "static";
}

export function readSimpleSlots(value: unknown, count: number, motion?: unknown): SimpleSlots {
  const fallback = autoSlots(count);
  const source = Array.isArray(value) ? value : [];
  const slots = fallback.map((item, index) => {
    const next = source[index];
    if (next === "active") return "active";
    if (next === "standard" && index < 2) return "standard";
    if (typeof next === "number" && next >= 0 && next < count) return next;
    return item;
  }) as SimpleSlots;
  const legacyActive = readSimpleMotion(motion) === "active" && source.length > 0 && source.every((item) => typeof item === "number");
  if (legacyActive) slots[4] = "active";
  return slots;
}
