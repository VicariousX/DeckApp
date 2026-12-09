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

export type SimpleDesign = (typeof SIMPLE_DESIGNS)[number]["id"];
export type SimpleMotion = "static" | "active";
export type SimpleSlots = [number, number, number, number, number];

export function autoSlots(count: number): SimpleSlots {
  const last = Math.max(0, count - 1);
  return [0, 1, 2, 3, 4].map((index) => Math.min(index, last)) as SimpleSlots;
}

export function readSimpleDesign(value: unknown): SimpleDesign {
  if (value === "blank" || value === "still" || value === "flow") return value;
  if (value === "horizon") return "still";
  return "blank";
}

export function readSimpleMotion(value: unknown): SimpleMotion {
  return value === "active" || value === "alive" ? "active" : "static";
}

export function readSimpleSlots(value: unknown, count: number): SimpleSlots {
  const fallback = autoSlots(count);
  if (!Array.isArray(value)) return fallback;
  return fallback.map((item, index) => {
    const next = value[index];
    return typeof next === "number" && next >= 0 && next < count ? next : item;
  }) as SimpleSlots;
}
