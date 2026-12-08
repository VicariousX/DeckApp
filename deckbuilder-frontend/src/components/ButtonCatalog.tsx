import { useState } from "react";
import {
  BUTTON_ALIVES,
  BUTTON_EFFECTS,
  BUTTON_FILLS,
  BUTTON_PHASES,
  BUTTON_SHAPES,
  BUTTON_WEIGHTS,
  driftSeconds,
  describePhase,
  sampleStyle,
  type ButtonAlive,
  type ButtonEffect,
  type ButtonFill,
  type ButtonPhase,
  type ButtonShape,
  type ButtonStateStyle,
  type ButtonWeight,
  type ButtonWeights,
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

export function ButtonCatalog({
  weights,
  onChange,
}: {
  weights: ButtonWeights;
  onChange: (weights: ButtonWeights) => void;
}) {
  const [weight, setWeight] = useState<ButtonWeight>("primary");
  const [phase, setPhase] = useState<ButtonPhase>("rest");
  const look = weights[weight];
  const state = look[phase];
  const hint = BUTTON_PHASES.find((item) => item.id === phase)?.hint;
  const weightHint = BUTTON_WEIGHTS.find((item) => item.id === weight)?.hint;
  const alive = BUTTON_ALIVES.find((item) => item.id === state.alive);
  const moving = state.alive === "drift";
  const seconds = driftSeconds(look.speed);
  const showDepth = state.fill !== "app" || state.alive === "drift";

  function patch(next: Partial<ButtonStateStyle>) {
    onChange({ ...weights, [weight]: { ...look, [phase]: { ...state, ...next } } });
  }

  return (
    <section className={styles.catalog}>
      <h2>Buttons</h2>
      <div className={styles.preview} role="tablist" aria-label="Button weight">
        {BUTTON_WEIGHTS.map((item) => (
          <button
            key={item.id}
            type="button"
            data-choice
            role="tab"
            aria-selected={weight === item.id}
            data-sample=""
            data-fx={describePhase(weights[item.id].rest, item.id).fx}
            data-line={describePhase(weights[item.id].rest, item.id).line}
            data-drift={weights[item.id].rest.alive === "drift" ? "" : undefined}
            className={weight === item.id ? styles.sampleOn : undefined}
            style={sampleStyle(weights[item.id].rest, weights[item.id].speed, item.id)}
            onClick={() => {
              setWeight(item.id);
              setPhase("rest");
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className={styles.hint}>{weightHint}</p>
      <div className={styles.phases} role="tablist" aria-label="Button state">
        {BUTTON_PHASES.map((item) => (
          <button
            key={item.id}
            type="button"
            data-choice
            role="tab"
            aria-selected={phase === item.id}
            data-sample=""
            data-fx={describePhase(look[item.id], weight).fx}
            data-line={describePhase(look[item.id], weight).line}
            data-drift={look[item.id].alive === "drift" ? "" : undefined}
            className={phase === item.id ? styles.phaseOn : undefined}
            style={sampleStyle(look[item.id], look.speed, weight)}
            onClick={() => setPhase(item.id)}
          >
            {item.label}
          </button>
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
          {BUTTON_FILLS.map((item) => (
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
    </section>
  );
}
