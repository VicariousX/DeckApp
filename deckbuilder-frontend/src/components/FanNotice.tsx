import styles from "./FanNotice.module.css";

const POLICY = "https://company.wizards.com/en/legal/fancontentpolicy";

/** The words Wizards of the Coast asks fan projects to show. Keep them as they are. */
export function FanNotice() {
  return (
    <p className={styles.notice}>
      DeckApp is unofficial Fan Content permitted under the <a href={POLICY} target="_blank" rel="noreferrer">Fan Content Policy</a>. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
    </p>
  );
}
