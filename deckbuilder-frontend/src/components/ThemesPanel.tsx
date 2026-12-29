import { useEffect, useState } from "react";
import { shuffled } from "../theme/scene";
import { onButtons } from "../theme/simple";
import { useTheme } from "../theme/ThemeProvider";
import { BackgroundPreview } from "./BackgroundPreview";
import { Button } from "./Button";
import { BarPicker, ButtonPicker } from "./ButtonPicker";
import { BackgroundTuning, FineTune } from "./FineTune";
import { BackgroundPicker, LightPicker, ShapePicker, useBackground } from "./LookPickers";
import { PresetList } from "./PresetList";
import { LockedThemes, MyThemes } from "./ThemeCatalog";
import styles from "./ThemesPanel.module.css";

export function ThemesPanel() {
  const { themeScope, scene, setScene, resetLook, claimFrom, saveError } = useTheme();
  const background = useBackground();
  const [previewing, setPreviewing] = useState(false);

  // Decks finished before themes could be earned, or while the check could not run, count from here.
  useEffect(() => {
    void claimFrom();
  }, [claimFrom]);

  return (
    <div className={styles.page} data-paint-controls>
      <header className={styles.intro}>
        <h1 className={styles.title}>Themes</h1>
        <p className={styles.note}>Tap a theme and you’re done. The rest is there if you want it.</p>
        {saveError && (
          <p className={styles.note} role="status">
            Your changes are kept in this browser, but have not reached your account. This will try again.
          </p>
        )}
      </header>

      <section className={styles.part}>
        <h2>Your themes</h2>
        <MyThemes />
        <LockedThemes />
      </section>

      <section className={styles.part}>
        <h2>Light</h2>
        <LightPicker />
      </section>

      <section className={styles.part}>
        <div className={styles.head}>
          <h2>Background</h2>
          <div className={styles.actions}>
            {background !== "plain" && background !== "map" && (
              <Button kind="action" className={styles.small} onClick={() => setScene(shuffled(scene))}>
                Shuffle
              </Button>
            )}
            <Button kind="action" className={styles.small} onClick={() => setPreviewing(true)}>
              Preview
            </Button>
          </div>
        </div>
        <BackgroundPicker />
        <BackgroundTuning />
        {previewing && <BackgroundPreview onClose={() => setPreviewing(false)} />}
      </section>

      <section className={styles.part}>
        <h2>Shape and panels</h2>
        <ShapePicker />
      </section>

      {onButtons(themeScope) && (
        <section className={styles.part}>
          <h2>Top bar and name</h2>
          <BarPicker />
        </section>
      )}

      <section className={styles.part}>
        <h2>Buttons</h2>
        <ButtonPicker />
      </section>

      <FineTune />
      <PresetList />
      <Button kind="action" className={styles.reset} onClick={resetLook}>
        Back to the theme’s own look
      </Button>
    </div>
  );
}
