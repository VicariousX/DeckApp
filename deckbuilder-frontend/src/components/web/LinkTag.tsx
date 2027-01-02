import type { Tag } from "../../lib/web/standing";
import styles from "./LinkTag.module.css";

/** Says what a link is: a verified or potential combo, a synergy, or a potential one. */
export const LinkTag = ({ tag }: { tag: Tag }) => <span className={styles.tag} data-tag={tag.is}>{tag.says}</span>;
