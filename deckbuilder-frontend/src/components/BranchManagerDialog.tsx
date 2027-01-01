import { Link } from "react-router-dom";
import { Button } from "./Button";
import type { BranchNode } from "../services/deckBranches";
import styles from "../pages/DeckBuilderPage.module.css";

type Props = {
  open: boolean;
  deckId: string;
  tree: BranchNode[];
  onClose: () => void;
  onNewBranch: () => void;
};

export function BranchManagerDialog({ open, deckId, tree, onClose, onNewBranch }: Props) {
  if (!open) return null;
  return (
    <div className={styles.branchManager} role="dialog" aria-label="Branches">
      <div className={styles.branchManagerHead}>
        <h2>Branches</h2>
        <Button type="button" kind="action" className={styles.secondaryBtn} onClick={onClose}>Close</Button>
      </div>
      <p className={styles.hint}>View existing branches or start a new one from this deck.</p>
      <ul className={styles.branchList}>
        {tree.length === 0 && <li className={styles.hint}>No branches yet.</li>}
        {tree.map((node) => (
          <li key={node.id}>
            <Link className="btn-menu" to={`/deck/${node.id}`} onClick={onClose}>{node.name}</Link>
            <Link to={`/deck/${deckId}/branches`} className={`btn-menu ${styles.backLink}`} onClick={onClose}>Compare</Link>
          </li>
        ))}
      </ul>
      <div className={styles.branchManagerActions}>
        <Button type="button" kind="action" className={styles.secondaryBtn} onClick={onNewBranch}>New branch</Button>
        <Button to={`/deck/${deckId}/branches`} kind="action" className={styles.secondaryBtn} onClick={onClose}>Open branch tool</Button>
      </div>
    </div>
  );
}
