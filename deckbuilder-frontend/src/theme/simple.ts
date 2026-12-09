export const SIMPLE_DESIGNS = [
  { id: "blank", label: "Blank", colors: 0, hint: "Only the light stage." },
  { id: "veil", label: "Veil", colors: 1, hint: "One color, washed from the top." },
  { id: "horizon", label: "Horizon", colors: 2, hint: "One color in the sky, one in the ground." },
  { id: "arcs", label: "Arcs", colors: 3, hint: "Three arches across the page." },
  { id: "lotus", label: "Lotus", colors: 5, hint: "Petals open from the bottom. One theme color each." },
] as const;

export type SimpleDesign = (typeof SIMPLE_DESIGNS)[number]["id"];
export type SimpleMotion = "static" | "alive";

export function readSimpleDesign(value: unknown): SimpleDesign {
  return SIMPLE_DESIGNS.some((item) => item.id === value) ? (value as SimpleDesign) : "blank";
}

export function readSimpleMotion(value: unknown): SimpleMotion {
  return value === "alive" ? "alive" : "static";
}
