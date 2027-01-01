import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { linkArtOf } from "../../lib/linkArt";
import { CARD_R, drawBubble } from "../../lib/web/bubbleLayout";
import { bubblesOf, type Bubble } from "../../lib/web/bubbles";
import { reachOf, type Chain, type Pass, type Payoff } from "../../lib/web/chain";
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
  /** What the combos lead to. Null where nothing here is helped by them, or it is turned off. */
  chain: Chain | null;
};

/** More cards than this in one group wait behind a button. */
const SHOWN = 6;
const GAP = 72;
/** Columns narrower than this stand under each other instead. */
const COLUMN = 270;
/** Lines that pass a column go over it, this far apart. */
const LANE = 16;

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

type Arrow = { from: string; to: string; d: string };

/** Draws the arrows from where the bubbles came to stand. */
function useArrows(columns: number, key: unknown) {
  const box = useRef<HTMLDivElement>(null);
  const [arrows, setArrows] = useState<Arrow[]>([]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => {
      const base = el.getBoundingClientRect();
      const at = (item: Element) => {
        const { left, right, top, bottom } = item.getBoundingClientRect();
        return { left: left - base.left, right: right - base.left, top: top - base.top, bottom: bottom - base.top, mid: (top + bottom) / 2 - base.top };
      };
      const bubbles = [...el.querySelectorAll<HTMLElement>("[data-bubble]")];
      const into = new Map<string, number>();
      let lanes = 0;
      const next = bubbles.flatMap((bubble, i) => [...bubble.querySelectorAll<HTMLElement>("[data-to]")].flatMap((chip): Arrow[] => {
        const to = chip.dataset.to!;
        const target = bubbles.find((item) => item.dataset.bubble === to);
        if (!target) return [];
        const [a, b, c] = [at(bubble), at(target), at(chip)];
        const from = bubble.dataset.bubble!;
        if (columns < 2) {
          // Under each other, an arrow only says something between neighbors. The words say the rest.
          const x = (c.left + c.right) / 2;
          return bubbles[i + 1] === target ? [{ from, to, d: `M${x} ${c.bottom}V${b.top - 4}` }] : [];
        }
        const nth = into.get(to) ?? 0;
        into.set(to, nth + 1);
        const y = b.top + 34 + nth * 18;
        const end = b.left - 4;
        if (Number(target.dataset.level) - Number(bubble.dataset.level) < 2) return [{ from, to, d: `M${c.right} ${c.mid}H${a.right}C${(a.right + end) / 2} ${c.mid} ${(a.right + end) / 2} ${y} ${end - 8} ${y}H${end}` }];
        const over = 6 + lanes++ * LANE;
        const [out, back] = [a.right + GAP * 0.3, b.left - GAP * 0.45];
        return [{ from, to, d: `M${c.right} ${c.mid}H${out - 10}Q${out} ${c.mid} ${out} ${c.mid - 10}V${over + 10}Q${out} ${over} ${out + 10} ${over}H${back - 10}Q${back} ${over} ${back} ${over + 10}V${y - 10}Q${back} ${y} ${back + 10} ${y}H${end}` }];
      }));
      setArrows((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    for (const item of [el, ...el.querySelectorAll("[data-bubble]")]) observer.observe(item);
    return () => observer.disconnect();
  }, [columns, key]);
  return { box, arrows };
}

/** Every result as a bubble, with the combos that give it as lines inside. A card stands in each bubble it has a part in. */
export function BubbleMap({ graph, focus, onFocus, picked, onPick, lit, hovered, onHover, chain }: Props) {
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
  const depth = chain?.payoffs.length ? Math.max(...chain.payoffs.map((payoff) => payoff.level)) + 1 : 0;
  const wide = depth > 1 && (room - (depth - 1) * GAP) / depth >= COLUMN;
  const column = wide ? (room - (depth - 1) * GAP) / depth : room;
  const drawings = useMemo(
    () => bubbles.map((bubble) => drawBubble(bubble, chain?.sources.has(bubble.outcome.id) ? Math.max(230, column - 34) : room, (card) => graph.cards.get(card)!.lines.length)),
    [bubbles, room, column, graph, chain]
  );
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const { box: flow, arrows } = useArrows(wide ? depth : 1, drawings);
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

  // What a bubble leads to stands across from it, and beside what else leads there.
  const order = useMemo(() => {
    const columns: (Bubble | Payoff)[][] = Array.from({ length: depth }, () => []);
    if (!chain) return columns;
    for (const bubble of bubbles) if (chain.sources.has(bubble.outcome.id)) columns[chain.sources.get(bubble.outcome.id)!.level].push(bubble);
    for (const item of chain.payoffs) columns[item.level].push(item);
    const at = new Map<string, number>();
    const passesOf = (item: Bubble | Payoff) => ("outcome" in item ? chain.sources.get(item.outcome.id)!.passes : item.passes);
    const idOf = (item: Bubble | Payoff) => ("outcome" in item ? item.outcome.id : item.id);
    columns.forEach((items, level) => {
      const mean = (item: Bubble | Payoff) => {
        const before = columns.slice(0, level).flat().filter((other) => passesOf(other).some((pass) => pass.to === idOf(item)));
        // Combos that start here go under the cards that came from before.
        return before.length ? before.reduce((sum, other) => sum + at.get(idOf(other))!, 0) / before.length : 1000;
      };
      items.sort((a, b) => mean(a) - mean(b));
      items.forEach((item, i) => at.set(idOf(item), i));
    });
    return columns;
  }, [chain, bubbles, depth]);
  const levels = new Map(order.flatMap((items, level) => items.map((item) => ["outcome" in item ? item.outcome.id : item.id, level] as const)));
  const lanes = order.flat().reduce((n, item) => {
    const [id, list] = "outcome" in item ? [item.outcome.id, chain!.sources.get(item.outcome.id)!.passes] : [item.id, item.passes];
    return n + list.filter((pass) => levels.get(pass.to)! - levels.get(id)! > 1).length;
  }, 0);
  const sourcesOf = (id: string) => order.flat().flatMap((item) => ("outcome" in item ? (chain!.sources.get(item.outcome.id)!.passes.some((pass) => pass.to === id) ? [item.outcome.name] : []) : item.passes.some((pass) => pass.to === id) ? [item.name.replace("Helped by ", "")] : []));
  const start = pick && bubbles.find(({ outcome }) => outcome.id === pick.result || (pick.link && outcome.links.some((link) => link.id === pick.link)))?.outcome.id;
  const reach = chain && start ? reachOf(chain, start) : null;
  const faintArrow = ({ from, to }: Arrow) => {
    if (!pick) return false;
    if (!reach) return true;
    return !(reach.has(to) && (reach.has(from) || from === start));
  };

  function press(target: Element): boolean {
    const el = target.closest<HTMLElement | SVGElement>("[data-card], [data-tie], [data-outcome], [data-to], [data-more]");
    if (!el) return false;
    onHover(null);
    if (el.dataset.more) {
      setOpened((was) => new Set(was).add(el.dataset.more!));
      return true;
    }
    if (el.dataset.to) {
      const to = [...flow.current!.querySelectorAll<HTMLElement>("[data-bubble]")].find((item) => item.dataset.bubble === el.dataset.to);
      to?.scrollIntoView?.({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      return true;
    }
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
      {width > 0 && depth > 0 && (
        <div ref={flow} className={styles.flow} data-stacked={wide ? undefined : ""} style={wide ? { gridTemplateColumns: `repeat(${depth}, minmax(0, 1fr))`, columnGap: GAP, paddingTop: lanes * LANE } : undefined}>
          <svg className={styles.arrows} aria-hidden>
            <defs>
              <marker id={`${clip}a`} viewBox="0 0 10 10" refX={6} refY={5} markerWidth={4.2} markerHeight={4.2} orient="auto"><path d="M0 0L10 5L0 10z" /></marker>
            </defs>
            {arrows.map((arrow) => <path key={`${arrow.from}>${arrow.to}`} d={arrow.d} markerEnd={`url(#${clip}a)`} data-faint={faintArrow(arrow) ? "" : undefined} />)}
          </svg>
          {order.map((items, level) => (
            <div key={level} className={styles.column}>
              {items.map((item) => ("outcome" in item ? result(item) : payoff(item)))}
            </div>
          ))}
        </div>
      )}
      {width > 0 && bubbles.filter(({ outcome }) => !chain?.sources.has(outcome.id)).map(result)}
    </div>
  );

  /** At the top beside the arrows, or at the bottom where the next bubble follows. */
  function passes(list: Pass[]) {
    if (!list.length) return null;
    const place = new Map(order.flat().map((item, i) => ["outcome" in item ? item.outcome.id : item.id, i]));
    return (
      <div className={styles.passes}>
        {[...list].sort((a, b) => place.get(a.to)! - place.get(b.to)!).map((pass) => (
          <button key={pass.to} type="button" data-to={pass.to} title={`See what is helped: ${pass.chip.toLowerCase()}`}>{pass.chip}</button>
        ))}
      </div>
    );
  }

  function payoff(item: Payoff) {
    const faint = pick && !(reach ? reach.has(item.id) : item.groups.some((group) => group.cards.includes(pick.card ?? "")));
    const from = wide ? [] : sourcesOf(item.id);
    return (
      <section key={item.id} className={styles.bubble} data-bubble={item.id} data-level={item.level} data-kind="payoff" data-faint={faint || undefined}>
        <h3 className={styles.title}>{item.name}</h3>
        {wide && passes(item.passes)}
        {from.length > 0 && <p className={styles.from}>From {from.join(", ")}</p>}
        {item.groups.map((group) => {
          const key = `${item.id}${group.label}`;
          const all = opened.has(key) || group.cards.length <= SHOWN + 1;
          return (
            <div key={key} className={styles.group} data-framed={group.label ? "" : undefined} role="group" aria-label={group.label || item.name}>
              {group.label && <p>{group.label}</p>}
              <div>
                {group.cards.slice(0, all ? undefined : SHOWN).map((id) => {
                  const card = graph.cards.get(id)!;
                  return (
                    <svg key={id} viewBox={`-54 ${-CARD_R - 4} 108 ${2 * CARD_R + 14 + card.lines.length * 15}`} width={108}>
                      <Card card={card} x={0} y={0} clip={clip} marked={lit === id || hovered === id || (picked ? picked.has(id) : focus?.card === id)} faint={Boolean(pick?.card && !reach && pick.card !== id)} />
                    </svg>
                  );
                })}
              </div>
              {!all && <button type="button" className={styles.more} data-more={key}>Show {group.cards.length - SHOWN} more</button>}
            </div>
          );
        })}
        {!wide && passes(item.passes)}
      </section>
    );
  }

  function result(bubble: Bubble) {
    const i = bubbles.indexOf(bubble);
    const source = chain?.sources.get(bubble.outcome.id);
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
        data-level={source?.level}
        data-kind={outcome.kind}
        data-open={outcome.suggested || !outcome.ready || undefined}
        data-faint={(on && !on.cards.size) || undefined}
        style={{ flexGrow: source ? 0 : Math.round(w) }}
      >
        <button type="button" className={styles.name} data-outcome={outcome.id} aria-label={`${outcome.name}, ${count}`}>
          <strong>{outcome.name}</strong> <span>{count}</span>
        </button>
        {source && wide && passes(source.passes)}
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
        {source && !wide && passes(source.passes)}
      </section>
    );
  }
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
