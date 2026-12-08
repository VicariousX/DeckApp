import type { AccentTone } from "./accent";

export type StageId = "night" | "dusk" | "lamp" | "day" | "paper";

export type Stage = {
  id: StageId;
  label: string;
  tone: AccentTone;
  /** How strongly the midgrounds show. Night is full, paper is quiet. */
  mid: number;
  bg: string;
  surface: string;
  surfaceAlt: string;
  highlight: string;
  border: string;
  borderStrong: string;
  text: string;
  muted: string;
};

export const STAGES: Stage[] = [
  {
    id: "night",
    label: "Night",
    tone: "dark",
    mid: 1,
    bg: "#121214",
    surface: "#1c1c20",
    surfaceAlt: "#26262b",
    highlight: "#313138",
    border: "#3a3a40",
    borderStrong: "#4e4e56",
    text: "#ececf0",
    muted: "#a4a4ae",
  },
  {
    id: "dusk",
    label: "Dusk",
    tone: "dark",
    mid: 0.82,
    bg: "#1a1b22",
    surface: "#242530",
    surfaceAlt: "#2e303c",
    highlight: "#3a3d4c",
    border: "#4a4e5e",
    borderStrong: "#5e6478",
    text: "#e7e4da",
    muted: "#a39f94",
  },
  {
    id: "lamp",
    label: "Lamp",
    tone: "dark",
    mid: 0.62,
    bg: "#3a342c",
    surface: "#4a4338",
    surfaceAlt: "#574f42",
    highlight: "#655c4c",
    border: "#7a6e5c",
    borderStrong: "#908268",
    text: "#f6f1e6",
    muted: "#d2c6b0",
  },
  {
    id: "day",
    label: "Day",
    tone: "light",
    mid: 0.4,
    bg: "#e7e2d6",
    surface: "#f4f0e6",
    surfaceAlt: "#ddd6c6",
    highlight: "#d3cbb8",
    border: "#b7ad98",
    borderStrong: "#8f8570",
    text: "#241f18",
    muted: "#5c564c",
  },
  {
    id: "paper",
    label: "Paper",
    tone: "light",
    mid: 0.28,
    bg: "#f3f0e8",
    surface: "#faf8f3",
    surfaceAlt: "#eae6dc",
    highlight: "#e0dbcf",
    border: "#c9c2b4",
    borderStrong: "#8f8778",
    text: "#1c1a16",
    muted: "#5c574e",
  },
];

export type LampTintId = "tan" | "stone" | "sage" | "slate" | "clay";

type LampColors = Pick<Stage, "bg" | "surface" | "surfaceAlt" | "highlight" | "border" | "borderStrong" | "text" | "muted">;

export const LAMP_TINTS: { id: LampTintId; label: string; colors: LampColors }[] = [
  {
    id: "tan",
    label: "Tan",
    colors: {
      bg: "#3a342c",
      surface: "#4a4338",
      surfaceAlt: "#574f42",
      highlight: "#655c4c",
      border: "#7a6e5c",
      borderStrong: "#908268",
      text: "#f6f1e6",
      muted: "#d2c6b0",
    },
  },
  {
    id: "stone",
    label: "Stone",
    colors: {
      bg: "#343436",
      surface: "#444448",
      surfaceAlt: "#515156",
      highlight: "#5e5e64",
      border: "#74747c",
      borderStrong: "#8c8c96",
      text: "#f3f3f5",
      muted: "#c6c6ce",
    },
  },
  {
    id: "sage",
    label: "Sage",
    colors: {
      bg: "#31382f",
      surface: "#40483c",
      surfaceAlt: "#4c5648",
      highlight: "#586454",
      border: "#6e7c68",
      borderStrong: "#84947c",
      text: "#f1f6ef",
      muted: "#c6d4c0",
    },
  },
  {
    id: "slate",
    label: "Slate",
    colors: {
      bg: "#2e343c",
      surface: "#3c444e",
      surfaceAlt: "#48525e",
      highlight: "#54606e",
      border: "#6a7888",
      borderStrong: "#8090a2",
      text: "#f0f3f6",
      muted: "#c2ccd6",
    },
  },
  {
    id: "clay",
    label: "Clay",
    colors: {
      bg: "#3a302e",
      surface: "#4a3e3a",
      surfaceAlt: "#574844",
      highlight: "#65544e",
      border: "#7a665e",
      borderStrong: "#90786e",
      text: "#f6f1ee",
      muted: "#d4c4be",
    },
  },
];

export function readLampTint(value: unknown): LampTintId {
  return LAMP_TINTS.some((item) => item.id === value) ? (value as LampTintId) : "tan";
}

export function withLampTint(stage: Stage, tint: LampTintId): Stage {
  if (stage.id !== "lamp") return stage;
  const found = LAMP_TINTS.find((item) => item.id === tint) ?? LAMP_TINTS[0];
  return { ...stage, ...found.colors };
}

export function stageFromLift(lift: number): number {
  const index = Math.round(Math.min(1, Math.max(0, lift)) * (STAGES.length - 1));
  return index;
}
