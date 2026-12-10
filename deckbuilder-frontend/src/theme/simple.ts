export const SIMPLE_DESIGNS = [
  { id: "blank", label: "Blank", hint: "Only the light stage." },
  { id: "still", label: "Still", hint: "A fixed horizon. One color in the sky, one along the ground." },
  { id: "flow", label: "Flow", hint: "The horizon drifts sideways through a blend of the theme colors." },
] as const;

export const SIMPLE_SLOTS = [
  { id: "deck", label: "Deck" },
  { id: "app", label: "App" },
  { id: "bar", label: "Bar" },
  { id: "button", label: "Buttons" },
  { id: "hover", label: "Hover" },
] as const;

export const THEME_SCOPES = [
  { id: "buttons", label: "Buttons", hint: "Theme colors stay on the controls. The field is only the light stage." },
  { id: "background", label: "Background", hint: "Theme colors stay on the field. Controls use the stage." },
  { id: "both", label: "Both", hint: "Theme colors are on the controls and the field." },
  { id: "neither", label: "Neither", hint: "Only the light stage. Theme colors stay off the controls and the field." },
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
