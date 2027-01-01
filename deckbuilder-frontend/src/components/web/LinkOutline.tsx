import { useState, type ReactNode } from "react";
import { cardKey, hubKey, linksOf, slotOf, type WebCard, type WebGraph, type WebLink, type WebSlot } from "../../lib/web/graph";
import { payoffsOf } from "../../lib/links";
import type { WebFocus } from "../../lib/web/view";
import { LinkArt } from "../LinkArt";
import styles from "./LinkOutline.module.css";

const COUNT = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

type Props = {
  graph: WebGraph;
  focus: WebFocus;
  onFocus: (focus: WebFocus) => void;
  /** Lights the card on the web while it is pointed at here. */
  onLit: (card: string | null) => void;
};

/** The same links as a list of folders: a link holds its cards, or a card holds its links. */
export function LinkOutline({ graph, focus, onFocus, onLit }: Props) {
  const [by, setBy] = useState<"link" | "card">("link");
  const [query, setQuery] = useState("");
  // Folders people opened or closed by hand. The picked one is open until they close it.
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const q = query.trim().toLowerCase();
  const hit = (text: string) => text.toLowerCase().includes(q);
  const cardOf = (id: string) => graph.cards.get(id)!;

  function fold(key: string, picked: boolean, head: ReactNode, count: number, onOpen: () => void, body: ReactNode, card?: string) {
    const open = Boolean(q) || (folds[key] ?? picked);
    return (
      <li key={key}>
        <div className={styles.folder} data-on={picked || undefined} onPointerEnter={() => card && onLit(card)} onPointerLeave={() => onLit(null)}>
          <button
            type="button"
            className={`btn-icon ${styles.toggle}`}
            aria-expanded={open}
            aria-label={open ? "Close" : "Open"}
            onClick={() => setFolds((was) => ({ ...was, [key]: !open }))}
          >
            <svg viewBox="0 0 12 12" aria-hidden><path d="M4 2l4.500 4L4 10" /></svg>
          </button>
          <button type="button" className={`btn-menu ${styles.name}`} onClick={onOpen}>{head}</button>
          <span className={styles.count}>{count}</span>
        </div>
        {open && <ul className={styles.inside}>{body}</ul>}
      </li>
    );
  }

  function file(link: WebLink, card: WebCard, note: string, deep = false) {
    return (
      <li key={card.id}>
        <button
          type="button"
          className={`btn-menu ${styles.file}`}
          data-deep={deep || undefined}
          data-missing={card.missing || undefined}
          data-on={(focus?.link === link.id && focus.card === card.id) || undefined}
          onPointerEnter={() => onLit(card.id)}
          onPointerLeave={() => onLit(null)}
          onClick={() => onFocus({ link: link.id, card: card.id })}
        >
          <LinkArt card={card.card} className={styles.art} />
          <span>{card.short}</span>
          <em>{card.missing ? "Not in deck" : note}</em>
        </button>
      </li>
    );
  }

  const inside = (link: WebLink, slot: WebSlot) =>
    slot.cards.length === 1
      ? [file(link, cardOf(slot.cards[0]), slot.role)]
      : slot.choices.length === 1
      ? slot.cards.map((id) => file(link, cardOf(id), slot.role))
      : [
          <li key={slot.id} className={styles.any}>
            <span>One of these {COUNT[slot.choices.length] ?? slot.choices.length}</span>
            <em>{slot.role}</em>
          </li>,
          ...slot.choices.flatMap((cards) => cards.map((id, i) => file(link, cardOf(id), cards.length > 1 ? (i ? `with ${cardOf(cards[0]).short}` : "together") : "", true))),
        ];

  const lead = (link: WebLink) =>
    link.slots.map((slot) => slot.choices[0].map((id) => cardOf(id).short).join(" and ") + (slot.choices.length > 1 ? ` or ${slot.choices.length - 1} more` : "")).join(" + ");

  const kinds = (["combo", "synergy"] as const).map((kind) => ({
    kind,
    links: graph.links.filter(
      (link) => link.kind === kind && (!q || hit(link.name) || payoffsOf(link.combo).some(hit) || link.cards.some((id) => hit(cardOf(id).card.name)) || link.slots.some((slot) => hit(slot.role)))
    ),
  }));
  const cards = [...graph.cards.values()]
    .filter((card) => !q || hit(card.card.name) || linksOf(graph, card.id).some((link) => hit(link.name) || hit(slotOf(link, card.id)!.role)))
    .sort((a, b) => b.degree - a.degree || a.short.localeCompare(b.short));
  const empty = by === "link" ? kinds.every((group) => !group.links.length) : !cards.length;

  return (
    <aside className={styles.outline} aria-label="Outline">
      <div className={`btn-group ${styles.by}`} role="group" aria-label="Group by">
        <button type="button" className="btn-choice" aria-pressed={by === "link"} onClick={() => setBy("link")}>By link</button>
        <button type="button" className="btn-choice" aria-pressed={by === "card"} onClick={() => setBy("card")}>By card</button>
      </div>
      <input className={styles.search} type="search" value={query} placeholder="Card, link or role" aria-label="Search the outline" onChange={(e) => setQuery(e.target.value)} />
      <div className={styles.list}>
        {empty && <p className={styles.nothing}>Nothing matches.</p>}
        {by === "link" &&
          kinds.filter((group) => group.links.length > 0).map(({ kind, links }) => (
            <section key={kind}>
              <h3 data-kind={kind}>{kind === "combo" ? "Combos" : "Other synergies"} <span>{links.length}</span></h3>
              <ul>
                {links.map((link) =>
                  fold(
                    hubKey(link.id),
                    focus?.link === link.id,
                    <><b>{link.name}</b><small>{lead(link)}</small></>,
                    link.cards.length,
                    () => onFocus({ link: link.id }),
                    link.slots.flatMap((slot) => inside(link, slot))
                  )
                )}
              </ul>
            </section>
          ))}
        {by === "card" && (
          <ul>
            {cards.map((card) =>
              fold(
                cardKey(card.id),
                !focus?.link && focus?.card === card.id,
                <span className={styles.cardName}><LinkArt card={card.card} className={styles.art} /><b>{card.short}</b></span>,
                card.degree,
                () => onFocus({ card: card.id }),
                linksOf(graph, card.id).map((link) => (
                  <li key={link.id}>
                    <button type="button" className={`btn-menu ${styles.file}`} onClick={() => onFocus({ link: link.id, card: card.id })}>
                      <i data-kind={link.kind} />
                      <span>{link.name}</span>
                      <em>{slotOf(link, card.id)!.role}</em>
                    </button>
                  </li>
                )),
                card.id
              )
            )}
          </ul>
        )}
      </div>
    </aside>
  );
}
