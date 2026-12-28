import { useEffect, useRef, useState } from "react";
import { StageControl } from "./StageControl";
import { SIMPLE_DESIGNS, SIMPLE_SLOTS, THEME_SCOPES, type SimpleDesign, type SlotChoice, type ThemeScope } from "../theme/simple";
import { useTheme } from "../theme/ThemeProvider";
import styles from "./SimpleLook.module.css";

export function ThemeScopePill() {
  const { themeScope, setThemeScope } = useTheme();
  const index = Math.max(0, THEME_SCOPES.findIndex((item) => item.id === themeScope));
  const hint = THEME_SCOPES.find((item) => item.id === themeScope)?.hint;
  return (
    <section className={styles.part}>
      <h3>Show theme colors on</h3>
      <div className={styles.pill4} role="radiogroup" aria-label="Where the theme applies">
        <span className={styles.thumb4} style={{ transform: `translateX(${index * 100}%)` }} />
        {THEME_SCOPES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="radio"
            data-chrome=""
            aria-checked={themeScope === item.id}
            className={themeScope === item.id ? styles.pillOn : undefined}
            onClick={() => setThemeScope(item.id as ThemeScope)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className={styles.hint}>{hint}</p>
    </section>
  );
}

export function DeckColorsToggle() {
  const { deckOverride, setDeckOverride } = useTheme();
  return (
    <section className={styles.part}>
      <h3>Open decks</h3>
      <button
        type="button"
        data-chrome=""
        className={deckOverride ? styles.overrideOn : styles.override}
        aria-pressed={deckOverride}
        onClick={() => setDeckOverride(!deckOverride)}
      >
        Use the deck’s colors
      </button>
      <p className={styles.hint}>
        {deckOverride
          ? "An open deck uses its color identity instead of the selected theme."
          : "Turn this on to paint an open deck with its own colors."}
      </p>
    </section>
  );
}

export function SimpleLook() {
  const {
    stage,
    setStage,
    lampTint,
    setLampTint,
    simpleDesign,
    setSimpleDesign,
    simpleSlots,
    setSimpleSlot,
    themeScope,
    activeColors,
  } = useTheme();
  const colors = activeColors;
  const hint = SIMPLE_DESIGNS.find((item) => item.id === simpleDesign)?.hint;
  const designIndex = Math.max(0, SIMPLE_DESIGNS.findIndex((item) => item.id === simpleDesign));
  const fieldOn = themeScope === "background" || themeScope === "both";
  const buttonsOn = themeScope === "buttons" || themeScope === "both";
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
      <section className={styles.part}>
        <h3>Light</h3>
        <StageControl stage={stage} onChange={setStage} lamp={lampTint} onLamp={setLampTint} />
      </section>
      <ThemeScopePill />
      {fieldOn && (
        <section className={styles.part}>
          <h3>Background</h3>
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
        </section>
      )}
      {buttonsOn && (
      <section className={styles.part}>
      <h3>Colors</h3>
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
                      Plain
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
                    Shifting
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className={styles.hint}>
        Plain uses the text color. Shifting moves through this theme’s colors. The name turns plain when its color would
        be lost on the bar.
      </p>
      </section>
      )}
      <DeckColorsToggle />
    </div>
  );
}
