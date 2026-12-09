import { useEffect, useRef, useState } from "react";
import { StageControl } from "./StageControl";
import { SIMPLE_DESIGNS, SIMPLE_SLOTS, type SimpleDesign, type SlotChoice } from "../theme/simple";
import { themeById } from "../theme/themes";
import { useTheme } from "../theme/ThemeProvider";
import styles from "./SimpleLook.module.css";

export function SimpleLook() {
  const {
    theme,
    stage,
    setStage,
    lampTint,
    setLampTint,
    simpleDesign,
    setSimpleDesign,
    simpleSlots,
    setSimpleSlot,
  } = useTheme();
  const colors = themeById(theme).colors;
  const hint = SIMPLE_DESIGNS.find((item) => item.id === simpleDesign)?.hint;
  const designIndex = Math.max(0, SIMPLE_DESIGNS.findIndex((item) => item.id === simpleDesign));
  const [openSlot, setOpenSlot] = useState<number | null>(null);
  const slotsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (openSlot == null) return;
    const close = (event: PointerEvent) => {
      if (slotsRef.current?.contains(event.target as Node)) return;
      setOpenSlot(null);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [openSlot]);

  return (
    <div className={styles.look}>
      <StageControl stage={stage} onChange={setStage} lamp={lampTint} onLamp={setLampTint} />
      <div className={styles.pill} role="radiogroup" aria-label="Design">
        <span className={styles.thumb} style={{ transform: `translateX(${designIndex * 100}%)` }} />
        {SIMPLE_DESIGNS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="radio"
            data-chrome=""
            aria-checked={simpleDesign === item.id}
            className={simpleDesign === item.id ? styles.pillOn : undefined}
            onClick={() => setSimpleDesign(item.id as SimpleDesign)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className={styles.hint}>{hint}</p>
      <div className={styles.slots} ref={slotsRef}>
        {SIMPLE_SLOTS.map((slot, index) => {
          const choice = simpleSlots[index];
          const colorIndex = typeof choice === "number" ? Math.min(choice, Math.max(0, colors.length - 1)) : -1;
          const open = openSlot === index;
          const pick = (next: SlotChoice) => {
            setSimpleSlot(index, next);
            setOpenSlot(null);
          };
          return (
            <div key={slot.id} className={styles.slot}>
              <span>{slot.label}</span>
              <button
                type="button"
                data-chrome=""
                className={choice === "standard" ? styles.pickerStd : styles.picker}
                style={
                  choice === "active"
                    ? { background: `linear-gradient(90deg, ${colors.join(", ")})` }
                    : colorIndex >= 0
                      ? { background: colors[colorIndex] }
                      : undefined
                }
                aria-label={`${slot.label} color`}
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={() => setOpenSlot(open ? null : index)}
              >
                {choice === "standard" ? "Aa" : ""}
              </button>
              {open && (
                <div className={styles.menu} role="listbox" aria-label={`${slot.label} colors`}>
                  {index < 2 && (
                    <button
                      type="button"
                      data-chrome=""
                      role="option"
                      aria-selected={choice === "standard"}
                      className={choice === "standard" ? styles.namedOn : styles.named}
                      onClick={() => pick("standard")}
                    >
                      Standard
                    </button>
                  )}
                  {colors.map((color, swatch) => (
                    <button
                      key={`${slot.id}-${swatch}`}
                      type="button"
                      data-chrome=""
                      role="option"
                      aria-selected={colorIndex === swatch}
                      className={colorIndex === swatch ? styles.choiceOn : styles.choice}
                      style={{ background: color }}
                      aria-label={`${slot.label} swatch ${swatch + 1}`}
                      onClick={() => pick(swatch)}
                    />
                  ))}
                  <button
                    type="button"
                    data-chrome=""
                    role="option"
                    aria-selected={choice === "active"}
                    className={choice === "active" ? styles.namedOn : styles.named}
                    onClick={() => pick("active")}
                  >
                    Active
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className={styles.hint}>
        Standard keeps the logo readable. Active drifts through this theme’s colors.
      </p>
    </div>
  );
}
