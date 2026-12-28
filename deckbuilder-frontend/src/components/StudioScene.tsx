import { memo, useId, type ReactNode } from "react";
import { adjustStage, mix } from "../theme/contrast";
import { mostInk, strengthOf, type Scene, type SceneStyle } from "../theme/scene";
import type { Stage } from "../theme/stages";

type Shades = { color: string; /** The most of it that text on top can take. */ most: number }[];

type Canvas = {
  width: number;
  height: number;
  shades: Shades;
  bg: string;
  /** 0 to 1. */
  strength: number;
  size: number;
  random: () => number;
  /** Makes an id for a gradient or filter unique on the page. */
  id: (name: string) => string;
};

/** The same seed always gives the same numbers, so a saved scene looks the same everywhere. */
function randomFrom(seed: number) {
  let state = (seed + 1) * 0x9e3779b1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const at = (value: number) => value.toFixed(1);
const pick = (shades: Shades, index: number) => shades[index % shades.length];
/** Opacity for shapes that can lie over one more of their kind without passing the limit together. */
const shared = (most: number) => 1 - Math.sqrt(1 - most);

/** Places round the edge of the page, evenly spread and a little uneven. */
function roundEdge({ width, height, random }: Canvas, count: number, out: number) {
  const start = random() * Math.PI * 2;
  return Array.from({ length: count }, (_, index) => {
    const angle = start + ((index + (random() - 0.5) * 0.4) / count) * Math.PI * 2;
    // A square-ish path instead of a circle, so corners get their share.
    const reach = out / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
    return {
      x: width / 2 + (Math.cos(angle) * reach * width) / 2,
      y: height / 2 + (Math.sin(angle) * reach * height) / 2,
    };
  });
}

function wave(random: () => number, width: number, tall: number) {
  const parts = [1.1, 2.3, 4.1].map((turns, index) => ({ turns, shift: random() * 7, tall: tall / (index + 1.4) }));
  return (x: number) => parts.reduce((sum, part) => sum + Math.sin((x / width) * part.turns * Math.PI + part.shift) * part.tall, 0);
}

function line(width: number, y: (x: number) => number, from = 0, to = width) {
  const steps = 48;
  return Array.from({ length: steps + 1 }, (_, step) => {
    const x = from + ((to - from) * step) / steps;
    return `${at(x)} ${at(y(x))}`;
  }).join("L");
}

function glow(canvas: Canvas) {
  const { width, height, shades, strength, size, id } = canvas;
  const radius = Math.max(width, height) * (0.26 + size * 0.36);
  return roundEdge(canvas, Math.max(3, shades.length), 0.98).map((spot, index) => {
    const { color, most } = pick(shades, index);
    const amount = shared(most) * strength * 1.5;
    return (
      <g key={index}>
        <radialGradient id={id(`g${index}`)}>
          <stop offset="0" stopColor={color} stopOpacity={Math.min(most, amount)} />
          <stop offset=".5" stopColor={color} stopOpacity={Math.min(most, amount) * 0.42} />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </radialGradient>
        <circle cx={at(spot.x)} cy={at(spot.y)} r={at(radius)} fill={`url(#${id(`g${index}`)})`} />
      </g>
    );
  });
}

/** Curtains of light that hang from the top, bright along the lower edge. */
function aurora({ width, height, shades, strength, size, random, id }: Canvas) {
  const count = Math.max(2, shades.length);
  const depth = height * (0.24 + size * 0.5);
  const tall = depth * 0.72;
  return (
    <>
      <filter id={id("soft")} x="-10%" y="-30%" width="120%" height="160%">
        <feGaussianBlur stdDeviation="14 9" />
      </filter>
      <filter id={id("edge")} x="-10%" y="-30%" width="120%" height="160%">
        <feGaussianBlur stdDeviation="5" />
      </filter>
      {Array.from({ length: count }, (_, index) => {
        const { color, most } = pick(shades, index);
        const base = depth * (0.3 + (0.7 * (index + 0.5)) / count);
        const sway = wave(random, width, depth * 0.13);
        const foot = line(width, (x) => base + sway(x), -40, width + 40);
        const head = line(width, (x) => base + sway(x) - tall, width + 40, -40);
        const amount = most * strength * 0.62;
        return (
          <g key={index}>
            <linearGradient id={id(`a${index}`)} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={at(base - tall * 0.9)} y2={at(base + depth * 0.1)}>
              <stop offset="0" stopColor={color} stopOpacity="0" />
              <stop offset=".6" stopColor={color} stopOpacity={amount * 0.45} />
              <stop offset="1" stopColor={color} stopOpacity={amount} />
            </linearGradient>
            <path d={`M${foot}L${head}Z`} fill={`url(#${id(`a${index}`)})`} filter={`url(#${id("soft")})`} />
            <path d={`M${foot}`} fill="none" stroke={color} strokeWidth="9" strokeOpacity={amount * 0.8} filter={`url(#${id("edge")})`} />
          </g>
        );
      })}
    </>
  );
}

/** Ridges at the foot of the page, the nearest one strongest. */
function hills({ width, height, shades, bg, strength, size, random }: Canvas) {
  const count = Math.max(3, shades.length);
  const tall = height * (0.16 + size * 0.5);
  return Array.from({ length: count }, (_, index) => {
    const { color, most } = pick(shades, index);
    const near = (index + 1) / count;
    const ridge = wave(random, width, tall * 0.16);
    const top = height - tall * (1 - (index / count) * 0.88) + tall * 0.14;
    // Solid, so a ridge hides the one behind it and the colors don't pile up.
    return (
      <path
        key={index}
        d={`M0 ${at(height)}L${line(width, (x) => Math.min(height, top + ridge(x)))}L${at(width)} ${at(height)}Z`}
        fill={mix(bg, color, most * strength * (0.5 + near * 0.5))}
      />
    );
  });
}

/** Leaded facets round the edge. The middle of the page stays clear for the cards. */
function glass({ width, height, shades, bg, strength, size, random }: Canvas) {
  const columns = Math.round(width / 95);
  const rows = Math.round(height / 95);
  const nudge = (index: number, last: number) => (index > 0 && index < last ? (random() - 0.5) * 62 : 0);
  const points = Array.from({ length: rows + 1 }, (_, row) =>
    Array.from({ length: columns + 1 }, (_, column) => ({
      x: (column * width) / columns + nudge(column, columns),
      y: (row * height) / rows + nudge(row, rows),
    }))
  );
  const turn = random();
  const clear = 0.86 - size * 0.62;
  const facets: ReactNode[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const [a, b, c, d] = [points[row][column], points[row][column + 1], points[row + 1][column + 1], points[row + 1][column]];
      const halves = (row + column) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]];
      halves.forEach((half, side) => {
        const x = (half[0].x + half[1].x + half[2].x) / 1.5 / width - 1;
        const y = (half[0].y + half[1].y + half[2].y) / 1.5 / height - 1;
        const shine = 0.55 + random() * 0.45;
        const edge = Math.min(1, (Math.hypot(x, y) - clear) * 2);
        if (edge <= 0) return;
        const place = Math.atan2(y, x) / (Math.PI * 2) + 0.5 + turn;
        const { color, most } = pick(shades, Math.floor((place % 1) * Math.max(3, shades.length)));
        facets.push(
          <path
            key={`${row}-${column}-${side}`}
            d={`M${half.map((point) => `${at(point.x)} ${at(point.y)}`).join("L")}Z`}
            fill={color}
            fillOpacity={(most * strength * shine * edge).toFixed(3)}
            stroke={bg}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        );
      });
    }
  }
  return facets;
}

/** Mana-like discs with fine rings, half off the page. */
function orbs(canvas: Canvas) {
  const { width, height, shades, strength, size, random, id } = canvas;
  const most = Math.min(width, height) * (0.12 + size * 0.24);
  return roundEdge(canvas, Math.max(3, shades.length), 0.86).map((spot, index) => {
    const shade = pick(shades, index);
    const radius = most * (0.7 + random() * 0.5);
    const amount = shared(shade.most) * strength * 1.5;
    const ring = { fill: "none", stroke: shade.color, strokeWidth: 1.6 };
    return (
      <g key={index} transform={`translate(${at(spot.x)} ${at(spot.y)})`}>
        <radialGradient id={id(`o${index}`)} cx=".38" cy=".34" r=".7">
          <stop offset="0" stopColor={shade.color} stopOpacity={Math.min(shade.most, amount)} />
          <stop offset="1" stopColor={shade.color} stopOpacity={Math.min(shade.most, amount) * 0.45} />
        </radialGradient>
        <circle r={at(radius)} fill={`url(#${id(`o${index}`)})`} />
        <circle r={at(radius * 1.14)} {...ring} strokeOpacity={amount} />
        <circle r={at(radius * 1.3)} {...ring} strokeOpacity={amount * 0.6} />
      </g>
    );
  });
}

/** Height lines of a map, one peak for each color. */
function contours(canvas: Canvas) {
  const { shades, strength, size, random } = canvas;
  const gap = 17 + size * 26;
  return roundEdge(canvas, Math.max(3, shades.length), 0.95).map((spot, index) => {
    const { color, most } = pick(shades, index);
    const [first, second] = [random() * 7, random() * 7];
    return Array.from({ length: 9 }, (_, ring) => {
      const radius = (ring + 0.7) * gap;
      const points = Array.from({ length: 60 }, (_, step) => {
        const angle = (step / 60) * Math.PI * 2;
        const far = radius * (1 + 0.15 * Math.sin(3 * angle + first) + 0.08 * Math.sin(5 * angle + second + ring * 0.25));
        return `${at(spot.x + Math.cos(angle) * far * 1.2)} ${at(spot.y + Math.sin(angle) * far)}`;
      });
      return (
        <path
          key={`${index}-${ring}`}
          d={`M${points.join("L")}Z`}
          fill="none"
          stroke={color}
          strokeWidth="1.8"
          strokeOpacity={(Math.min(0.85, most * 1.7) * strength * (1 - ring * 0.085)).toFixed(3)}
        />
      );
    });
  });
}

const DRAW: Record<SceneStyle, (canvas: Canvas) => ReactNode> = { glow, aurora, hills, glass, orbs, contours };

type Props = { scene: Scene; colors: string[]; stage: Stage; tall?: boolean; className?: string };

export const StudioScene = memo(function StudioScene({ scene, colors, stage, tall, className }: Props) {
  const name = useId();
  const [width, height] = tall ? [480, 960] : [960, 600];
  const first = scene.seed % colors.length;
  const { text, muted } = adjustStage(stage);
  const shades = [...colors.slice(first), ...colors.slice(0, first)]
    .slice(0, 5)
    .map((color) => ({ color, most: mostInk(color, { bg: stage.bg, text, muted }) }));
  return (
    <svg className={className} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid slice" aria-hidden focusable="false">
      {DRAW[scene.style]({
        width,
        height,
        shades,
        bg: stage.bg,
        strength: strengthOf(scene),
        size: scene.size / 100,
        random: randomFrom(scene.seed),
        id: (part) => `${name}${part}`,
      })}
    </svg>
  );
});
