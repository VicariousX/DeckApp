import { useState } from "react";
import { BarMenu } from "./BarMenu";
import { Button } from "./Button";
import { PillSwitch } from "./PillSwitch";
import styles from "./SettingsDrawer.module.css";

export type DeckMenuControls = {
  isOwner: boolean;
  canCopy: boolean;
  formatId: string;
  formats: { id: string; name: string }[];
  isPublic: boolean;
  isComplete: boolean;
  parentId: string | null;
  history: { at: string; label: string }[];
  onFormat: (id: string) => void;
  onToggleComplete: () => void;
  onTogglePublic: () => void;
  onImport: () => void;
  onExport: () => void;
  onClone: () => void;
  onBranches: () => void;
  onRestore: (at: string) => void;
};

/** Everything that is about the deck as a whole rather than one card. */
export function DeckMenu(props: DeckMenuControls) {
  const [historyOpen, setHistoryOpen] = useState(false);

  return (
    <BarMenu label="Deck">
      {(close) => {
        const act = (run: () => void) => () => {
          close();
          run();
        };
        return (
          <>
            {props.isOwner && (
              <div className={styles.field}>
                <div className={styles.sectionTitle}>Format</div>
                <select
                  className={styles.select}
                  aria-label="Format"
                  value={props.formatId}
                  onChange={(e) => props.onFormat(e.target.value)}
                >
                  {props.formats.map((format) => (
                    <option key={format.id} value={format.id}>{format.name}</option>
                  ))}
                </select>
                <PillSwitch checked={props.isComplete} onChange={props.onToggleComplete} label="Complete" />
                <PillSwitch checked={props.isPublic} onChange={props.onTogglePublic} label="Public" />
              </div>
            )}
            <div className={styles.field}>
              {props.isOwner && (
                <Button type="button" level="plain" className={styles.action} onClick={act(props.onImport)}>Import</Button>
              )}
              <Button type="button" level="plain" className={styles.action} onClick={act(props.onExport)}>Export</Button>
              {props.canCopy && (
                <>
                  <Button type="button" level="plain" className={styles.action} onClick={act(props.onClone)}>Clone</Button>
                  <Button type="button" level="plain" className={styles.action} onClick={act(props.onBranches)}>Branches</Button>
                </>
              )}
              {props.parentId && (
                <Button to={`/deck/${props.parentId}`} level="plain" className={styles.action}>Parent deck</Button>
              )}
              {props.isOwner && (
                <Button
                  type="button"
                  level="plain"
                  className={styles.action}
                  aria-expanded={historyOpen}
                  onClick={() => setHistoryOpen((open) => !open)}
                >
                  History
                </Button>
              )}
              {props.isOwner && historyOpen && (
                <ul className={styles.history}>
                  {props.history.length === 0 && <li>No saved versions yet. They appear here as you edit.</li>}
                  {props.history.map((snap) => (
                    <li key={snap.at}>
                      <Button type="button" level="plain" className={styles.action} onClick={act(() => props.onRestore(snap.at))}>
                        {new Date(snap.at).toLocaleString()} · {snap.label}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        );
      }}
    </BarMenu>
  );
}
