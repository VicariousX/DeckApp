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

export function stageFromLift(lift: number): number {
  const index = Math.round(Math.min(1, Math.max(0, lift)) * (STAGES.length - 1));
  return index;
}
