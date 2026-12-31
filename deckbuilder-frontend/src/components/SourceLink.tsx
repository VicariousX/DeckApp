import styles from "./SourceLink.module.css";

/** Credits a site that something came from, as a quiet link that opens beside the app. */
export function SourceLink({ href, says = "From", name = "Commander Spellbook" }: { href: string; says?: string; name?: string }) {
  return (
    <span className={styles.source}>
      {says}{" "}
      <a href={href} target="_blank" rel="noreferrer">
        {name}
        <svg viewBox="0 0 12 12" aria-hidden><path d="M4 2.5h5.5V8M9.2 2.8L3 9" /></svg>
      </a>
    </span>
  );
}
