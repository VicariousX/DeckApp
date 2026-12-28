import { useState } from "react";
import { useTheme } from "../theme/ThemeProvider";
import { Button } from "./Button";
import {
  BUTTON_ALIVES,
  BUTTON_EFFECTS,
  BUTTON_FILLS,
  BUTTON_PHASES,
  BUTTON_SHAPES,
  BUTTON_WEIGHTS,
  driftSeconds,
  type ButtonAlive,
  type ButtonEffect,
  type ButtonFill,
  type ButtonPhase,
  type ButtonShape,
  type ButtonStateStyle,
  type ButtonWeight,
  type ButtonWeights,
  type PlainInk,
} from "../theme/buttons";
import styles from "./ButtonCatalog.module.css";

function ChoiceRow<T extends string>({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className={styles.group}>
      <div className={styles.groupHead}>
        <span>{label}</span>
      </div>
      <div className={items.length < 4 ? styles.pair : styles.list} role="listbox" aria-label={label}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            data-choice
            role="option"
            aria-selected={item.id === value}
            className={item.id === value ? styles.on : undefined}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const SWATCH: Record<ButtonFill, string> = {
  app: "var(--color-surface)",
  none: "transparent",
  c1: "var(--theme-c1, var(--color-accent))",
  c2: "var(--theme-c2, var(--color-accent))",
  c3: "var(--theme-c3, var(--color-accent))",
  c4: "var(--theme-c4, var(--color-accent))",
  c5: "var(--theme-c5, var(--color-accent))",
};

const TABS: { id: ButtonWeight | "plain"; label: string; hint: string }[] = [
  ...BUTTON_WEIGHTS,
  { id: "plain", label: "Plain", hint: "The selected row. It stays clear until it is chosen." },
];

export function ButtonCatalog({
  weights,
  onChange,
}: {
  weights: ButtonWeights;
  onChange: (weights: ButtonWeights) => void;
}) {
  const [weight, setWeight] = useState<ButtonWeight | "plain">("primary");
  const [phase, setPhase] = useState<ButtonPhase>("rest");
  const { activeColors } = useTheme();
  /** A shorter theme repeats its last color, so only its own are offered. */
  const fillsFor = (current: ButtonFill) =>
    BUTTON_FILLS.filter((item) => item.id === current || !/^c\d$/.test(item.id) || Number(item.id[1]) <= activeColors.length);
  const plain = weight === "plain";
  const look = plain ? weights.primary : weights[weight];
  const state = look[phase];
  const hint = plain
    ? TABS[3].hint
    : BUTTON_PHASES.find((item) => item.id === phase)?.hint;
  const weightHint = TABS.find((item) => item.id === weight)?.hint;
  const alive = BUTTON_ALIVES.find((item) => item.id === state.alive);
  const moving = !plain && state.alive === "drift";
  const seconds = driftSeconds(look.speed);
  const showDepth = plain ? weights.plain.fill !== "app" : state.fill !== "app" || state.alive === "drift";

  function patch(next: Partial<ButtonStateStyle>) {
    if (plain) return;
    onChange({ ...weights, [weight]: { ...look, [phase]: { ...state, ...next } } });
  }

  function patchPlain(next: Partial<ButtonWeights["plain"]>) {
    onChange({ ...weights, plain: { ...weights.plain, ...next } });
  }

  return (
    <section className={styles.catalog}>
      <h2>Buttons</h2>
      <div className={styles.preview} role="tablist" aria-label="Button weight">
        {TABS.map((item) => (
          <Button
            key={item.id}
            level={item.id}
            data-choice=""
            data-selected={item.id === "plain" ? "" : undefined}
            role="tab"
            aria-selected={weight === item.id}
            className={weight === item.id ? styles.sampleOn : undefined}
            onClick={() => {
              setWeight(item.id);
              setPhase("rest");
            }}
          >
            {item.label}
          </Button>
        ))}
      </div>
      <p className={styles.hint}>{weightHint}</p>
      {plain ? (
        <>
          <div className={styles.group}>
            <div className={styles.groupHead}>
              <span>Fill</span>
            </div>
            <div className={styles.swatches} role="listbox" aria-label="Selected fill">
              {fillsFor(weights.plain.fill).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-choice
                  role="option"
                  aria-label={item.label}
                  aria-selected={weights.plain.fill === item.id}
                  className={weights.plain.fill === item.id ? `${styles.swatch} ${styles.on}` : styles.swatch}
                  onClick={() => patchPlain({ fill: item.id })}
                >
                  <i style={{ background: SWATCH[item.id] }} />
                  <span>{item.id === "app" ? "Page" : item.id === "none" ? "None" : ""}</span>
                </button>
              ))}
            </div>
          </div>
          {showDepth && (
            <label className={styles.speed}>
              <span>
                Depth
                <b>{weights.plain.depth}</b>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={weights.plain.depth}
                aria-label="Selected color depth"
                aria-valuetext={`${weights.plain.depth} percent of the theme color`}
                onChange={(event) => patchPlain({ depth: Number(event.target.value) })}
              />
            </label>
          )}
          <ChoiceRow
            label="Text"
            items={[
              { id: "page" as PlainInk, label: "Page" },
              { id: "auto" as PlainInk, label: "Auto" },
            ]}
            value={weights.plain.ink}
            onChange={(ink: PlainInk) => patchPlain({ ink })}
          />
          <p className={styles.hint}>Page keeps the normal text color. Auto picks a color that stays readable on the fill.</p>
        </>
      ) : (
        <>
      <div className={styles.phases} role="tablist" aria-label="Button state">
        {BUTTON_PHASES.map((item) => (
          <Button
            key={item.id}
            level={weight}
            phase={item.id}
            data-choice=""
            role="tab"
            aria-selected={phase === item.id}
            className={phase === item.id ? styles.phaseOn : undefined}
            onClick={() => setPhase(item.id)}
          >
            {item.label}
          </Button>
        ))}
      </div>
      <p className={styles.hint}>{hint}</p>
      {phase !== "rest" && (
        <button type="button" data-choice className={styles.match} onClick={() => onChange({ ...weights, [weight]: { ...look, [phase]: { ...look.rest } } })}>
          Match visible
        </button>
      )}

      <ChoiceRow
        label="Shape"
        items={BUTTON_SHAPES}
        value={state.shape}
        onChange={(shape: ButtonShape) => patch({ shape })}
      />

      <div className={styles.group}>
        <div className={styles.groupHead}>
          <span>Fill</span>
        </div>
        <div className={styles.swatches} role="listbox" aria-label="Fill">
          {fillsFor(state.fill).map((item) => (
            <button
              key={item.id}
              type="button"
              data-choice
              role="option"
              aria-label={item.label}
              aria-selected={state.fill === item.id}
              className={state.fill === item.id ? `${styles.swatch} ${styles.on}` : styles.swatch}
              onClick={() => patch({ fill: item.id as ButtonFill })}
            >
              <i style={{ background: SWATCH[item.id] }} />
              <span>{item.id === "app" ? "Page" : item.id === "none" ? "None" : ""}</span>
            </button>
          ))}
        </div>
      </div>

      {showDepth && (
        <label className={styles.speed}>
          <span>
            Depth
            <b>{state.depth}</b>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={state.depth}
            aria-label="Color depth"
            aria-valuetext={`${state.depth} percent of the theme color`}
            onChange={(event) => patch({ depth: Number(event.target.value) })}
          />
        </label>
      )}

      <ChoiceRow
        label="Effect"
        items={BUTTON_EFFECTS}
        value={state.effect}
        onChange={(effect: ButtonEffect) => patch({ effect })}
      />

      <ChoiceRow
        label="Motion"
        items={BUTTON_ALIVES}
        value={state.alive}
        onChange={(aliveId: ButtonAlive) => patch({ alive: aliveId })}
      />
      <p className={styles.hint}>{alive?.hint}</p>

      {moving && (
        <label className={styles.speed}>
          <span>
            Speed
            <b>{seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)}s</b>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={look.speed}
            aria-label="Alive speed"
            aria-valuetext={`${seconds.toFixed(1)} seconds`}
            onChange={(event) => onChange({ ...weights, [weight]: { ...look, speed: Number(event.target.value) } })}
          />
        </label>
      )}
        </>
      )}
    </section>
  );
}
