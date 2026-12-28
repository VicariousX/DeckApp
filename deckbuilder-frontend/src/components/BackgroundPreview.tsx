import { useEffect, useRef } from "react";
import { BACKGROUNDS } from "../theme/background";
import { shuffled } from "../theme/scene";
import { useTheme } from "../theme/ThemeProvider";
import { BackdropArt } from "./AmbientBackdrop";
import { Button } from "./Button";
import { useBackground } from "./LookPickers";
import backdrop from "./AmbientBackdrop.module.css";
import styles from "./BackgroundPreview.module.css";

/** The background by itself on the whole screen. A tap anywhere, or Escape, goes back. */
export function BackgroundPreview({ onClose }: { onClose: () => void }) {
  const { scene, setScene, setBackground } = useTheme();
  const current = useBackground();
  const at = BACKGROUNDS.findIndex((item) => item.id === current);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    // Leaving the page closes it. Closing it here would call onClose when React runs this twice in development.
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  // Closing the dialog itself hands the keyboard back to the button that opened it.
  const close = () => dialog.current?.close();
  const step = (by: number) => setBackground(BACKGROUNDS[(at + by + BACKGROUNDS.length) % BACKGROUNDS.length].id);

  return (
    <dialog ref={dialog} className={styles.preview} aria-label="Background preview" onClose={onClose}>
      <div className={`${backdrop.root} ${styles.art}`} onClick={close}>
        <BackdropArt />
      </div>
      <div className={styles.bar}>
        <Button level="support" className={styles.arrow} aria-label="Previous background" onClick={() => step(-1)}>
          ‹
        </Button>
        <span className={styles.name} aria-live="polite">
          {BACKGROUNDS[at]?.label}
        </span>
        <Button level="support" className={styles.arrow} aria-label="Next background" onClick={() => step(1)}>
          ›
        </Button>
        {current !== "plain" && current !== "map" && (
          <Button level="support" className={styles.action} onClick={() => setScene(shuffled(scene))}>
            Shuffle
          </Button>
        )}
        <Button level="primary" className={styles.action} autoFocus onClick={close}>
          Done
        </Button>
      </div>
    </dialog>
  );
}
