import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { linkArtOf } from "../../lib/linkArt";
import { CARD_R, drawBubble } from "../../lib/web/bubbleLayout";
import { bubblesOf, type Bubble } from "../../lib/web/bubbles";
import { isResult, type WebCard, type WebGraph } from "../../lib/web/graph";
import type { WebFocus } from "../../lib/web/view";
import styles from "./BubbleMap.module.css";

type Props = {
  graph: WebGraph;
  focus: WebFocus;
  onFocus: (focus: WebFocus) => void;
  /** Cards in the link being made. While there is one, a tap puts a card in or takes it out. */
  picked: ReadonlySet<string> | null;
  onPick: (card: string) => void;
  /** A card pointed at elsewhere, such as in the outline. */
  lit: string | null;
  hovered: string | null;
  onHover: (card: string | null, at?: DOMRect) => void;
};

/** What a pick lights up in a bubble, or null when the bubble shows all of itself. */
function litIn(bubble: Bubble, focus: WebFocus): { ties: Set<number>; cards: Set<string> } | null {
  if (!focus) return null;
  const { outcome, nodes, ties } = bubble;
  if (focus.result && !focus.trace) return outcome.id === focus.result ? null : { ties: new Set(), cards: new Set() };
  const link = focus.link ?? focus.trace;
  const at = new Map(nodes.map((node) => [node.key, node.cards]));
  const lit = { ties: new Set<number>(), cards: new Set<string>() };
  ties.forEach((tie, i) => {
    if (link && !tie.links.includes(link)) return;
    const own = tie.nodes.map((key) => at.get(key)!);
    if (focus.card && !own.some((cards) => cards.includes(focus.card!))) return;
    lit.ties.add(i);
    // In a cluster with the picked card, the others only stand in for it.
    for (const cards of own) for (const card of focus.card && cards.includes(focus.card) ? [focus.card] : cards) lit.cards.add(card);
  });
  if (focus.card && outcome.cards.includes(focus.card) && (!link || outcome.links.some((item) => item.id === link))) lit.cards.add(focus.card);
  return lit;
}

/** Every result as a bubble, with the combos that give it as lines inside. A card stands in each bubble it has a part in. */
export function BubbleMap({ graph, focus, onFocus, picked, onPick, lit, hovered, onHover }: Props) {
  const clip = useId();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!;
    const read = () => setWidth(el.clientWidth || 1000);
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const bubbles = useMemo(() => bubblesOf(graph), [graph]);
  const room = Math.max(230, width - (width < 700 ? 44 : 76));
  const drawings = useMemo(() => bubbles.map((bubble) => drawBubble(bubble, room, (card) => graph.cards.get(card)!.lines.length)), [bubbles, room, graph]);
  const pick = picked ? null : focus;

  // Opening the details makes the bubbles move over, so the one that was picked is kept in sight.
  const from = useRef<string | null>(null);
  const asked = pick ? `${pick.result ?? ""}|${pick.trace ?? ""}|${pick.link ?? ""}|${pick.card ?? ""}` : "";
  useEffect(() => {
    if (!asked) return;
    const all = [...(box.current?.querySelectorAll<HTMLElement>("[data-bubble]") ?? [])];
    const own = all.find((el) => el.dataset.bubble === from.current) ?? all.find((el) => !el.dataset.faint);
    from.current = null;
    own?.scrollIntoView?.({ block: "nearest" });
    // On a phone only part of it fits over the details.
    own?.querySelector("[data-card][data-marked]")?.scrollIntoView?.({ block: "nearest" });
  }, [asked]);

  function press(target: Element): boolean {
    const el = target.closest<HTMLElement | SVGElement>("[data-card], [data-tie], [data-outcome]");
    if (!el) return false;
    onHover(null);
    from.current = el.closest<HTMLElement>("[data-bubble]")!.dataset.bubble!;
    const { card, tie, outcome } = el.dataset;
    if (card) {
      if (picked) onPick(card);
      else if (focus?.link) onFocus({ link: focus.link, card: focus.card === card ? undefined : card });
      else onFocus(focus?.card === card ? null : { card });
    } else if (!picked && outcome) onFocus(isResult(outcome) ? { result: outcome } : { link: outcome });
    else if (!picked && tie) onFocus(isResult(from.current) ? { result: from.current, trace: tie } : { link: tie });
    return true;
  }

  function keyDown(e: KeyboardEvent) {
    if (e.key === "Escape" && pick) onFocus(null);
    if ((e.key !== "Enter" && e.key !== " ") || !(e.target as Element).matches("[data-card]")) return;
    e.preventDefault();
    press(e.target as Element);
  }

  return (
    <div
      ref={box}
      className={styles.map}
      data-open={pick ? "" : undefined}
      role="group"
      aria-label="Results and the cards that give them"
      onClick={(e) => {
        if (!press(e.target as Element) && pick) onFocus(null);
      }}
      onKeyDown={keyDown}
      onPointerOver={(e) => {
        if (e.pointerType !== "mouse" || e.buttons) return;
        const el = (e.target as Element).closest<SVGElement>("[data-card]");
        if (el) onHover(el.dataset.card!, el.querySelector("circle")!.getBoundingClientRect());
        else onHover(null);
      }}
      onPointerLeave={() => onHover(null)}
    >
      <svg width={0} height={0} className={styles.defs} aria-hidden>
        <clipPath id={clip}><circle r={CARD_R} /></clipPath>
      </svg>
      {width > 0 && bubbles.map((bubble, i) => {
        const { outcome, ways } = bubble;
        const { w, h, nodes, dots, lines } = drawings[i];
        const on = litIn(bubble, pick);
        const faintTie = (tie: number) => (on && !on.ties.has(tie) ? "" : undefined);
        const count = outcome.suggested ? "suggested" : outcome.kind !== "combo" ? "synergy" : ways > 1 ? `${ways} combos` : "combo";
        return (
          <section
            key={outcome.id}
            className={styles.bubble}
            data-bubble={outcome.id}
            data-kind={outcome.kind}
            data-open={outcome.suggested || !outcome.ready || undefined}
            data-faint={(on && !on.cards.size) || undefined}
            style={{ flexGrow: Math.round(w) }}
          >
            <button type="button" className={styles.name} data-outcome={outcome.id} aria-label={`${outcome.name}, ${count}`}>
              <strong>{outcome.name}</strong> <span>{count}</span>
            </button>
            <svg viewBox={`-4 -4 ${w + 8} ${h + 8}`} width={w + 8} role="group" aria-label={`Cards for ${outcome.name}`}>
              {lines.map((line, j) => (
                <g key={j} data-tie={bubble.ties[line.tie].links[0]} data-faint={faintTie(line.tie)}>
                  <path d={line.d} className={styles.reach} />
                  <path d={line.d} className={styles.line} data-missing={bubble.ties[line.tie].missing || undefined} />
                </g>
              ))}
              {dots.map((dot) => <circle key={dot.tie} cx={dot.x} cy={dot.y} r={7} className={styles.dot} data-tie={bubble.ties[dot.tie].links[0]} data-faint={faintTie(dot.tie)} />)}
              {nodes.map((node) => (
                <g key={node.key} transform={`translate(${node.x} ${node.y})`}>
                  {node.frame && (
                    <g className={styles.cluster} data-faint={on && !node.cards.some((card) => on.cards.has(card.id)) ? "" : undefined}>
                      <rect x={node.frame.x} y={node.frame.y} width={node.frame.w} height={node.frame.h} rx={24} />
                      <text y={node.frame.y + 20}>Any one of these</text>
                    </g>
                  )}
                  {node.cards.map(({ id, x, y }) => (
                    <Card
                      key={id}
                      card={graph.cards.get(id)!}
                      x={x}
                      y={y}
                      clip={clip}
                      marked={lit === id || hovered === id || (picked ? picked.has(id) : focus?.card === id)}
                      faint={Boolean(on && !on.cards.has(id))}
                    />
                  ))}
                </g>
              ))}
            </svg>
          </section>
        );
      })}
    </div>
  );
}

function Card({ card, x, y, clip, marked, faint }: { card: WebCard; x: number; y: number; clip: string; marked: boolean; faint: boolean }) {
  return (
    <g
      className={styles.card}
      transform={`translate(${x} ${y})`}
      data-card={card.id}
      data-marked={marked || undefined}
      data-faint={faint ? "" : undefined}
      data-missing={card.missing || undefined}
      role="button"
      tabIndex={0}
      aria-label={`${card.card.name}${card.missing ? ", not in this deck" : ""}`}
    >
      <circle r={CARD_R} className={styles.back} />
      <image href={linkArtOf(card.card)} x={-CARD_R * 1.37} y={-CARD_R} width={CARD_R * 2.74} height={CARD_R * 2} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clip})`} />
      <circle r={CARD_R} className={styles.edge} />
      <text>{card.lines.map((text, i) => <tspan key={i} x={0} y={CARD_R + 17 + i * 15}>{text}</tspan>)}</text>
    </g>
  );
}
