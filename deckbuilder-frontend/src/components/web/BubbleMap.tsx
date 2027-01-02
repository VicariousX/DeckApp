import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { nearIn } from "../../hooks/useCardPull";
import { linkArtOf } from "../../lib/linkArt";
import { gapFor, LANE, routesOf, TOP, under, type Room, type Route, type Stand, type Start } from "../../lib/web/arrows";
import { CARD_R, drawBubble } from "../../lib/web/bubbleLayout";
import { bubblesOf, type Bubble } from "../../lib/web/bubbles";
import { reachOf, type Chain, type Pass, type Payoff } from "../../lib/web/chain";
import { isResult, type WebCard, type WebGraph, type WebOutcome } from "../../lib/web/graph";
import { tagOfOutcome, type Standings } from "../../lib/web/standing";
import type { WebFocus } from "../../lib/web/view";
import { LinkTag } from "./LinkTag";
import styles from "./BubbleMap.module.css";

type Props = {
  graph: WebGraph;
  /** What Commander Spellbook says about the combos. */
  standings: Standings;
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
  /** What limits a card in a bubble, by both their ids. */
  limits?: ReadonlyMap<string, string>;
  /** The card that is being pulled, and what a drop would change. */
  pulled?: { card: string; from?: string; over?: string; cards: string[] } | null;
  /** While links are changed here. A press then says where it was, and the bubbles keep their order. */
  edit?: {
    /** The card that was tapped to be put somewhere, and its bubble if it came from one. */
    chosen: { card: string; from?: string } | null;
    onPress: (at: { bubble: string; card?: string; near?: string; cut?: [string[], string[]]; /** The links of the line. */ tie?: string[] }) => void;
    head: (outcome: WebOutcome) => ReactNode;
    foot: (outcome: WebOutcome) => ReactNode;
  };
};

/** More cards than this in one group wait behind a button. */
const SHOWN = 6;
/** Columns narrower than this stand under each other instead. */
const COLUMN = 270;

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

const NO_ROOM: Room = {};

/** Draws the arrows from where the bubbles came to stand. */
function useArrows(columns: number, key: unknown) {
  const box = useRef<HTMLDivElement>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  /** Space kept for lines. It only grows while the same bubbles are shown, so that they settle. */
  const [kept, setKept] = useState<{ key: unknown; room: Room }>({ key, room: {} });
  const room = kept.key === key ? kept.room : NO_ROOM;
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
      const chipsOf = (bubble: HTMLElement) => [...bubble.querySelectorAll<HTMLElement>("[data-to]")];
      let next: Route[];
      if (columns < 2) {
        // Under each other, an arrow only says something between neighbors. The words say the rest.
        next = bubbles.flatMap((bubble, i) => chipsOf(bubble).filter((chip) => bubbles[i + 1]?.dataset.bubble === chip.dataset.to).map((chip) => {
          const c = at(chip);
          return { to: chip.dataset.to!, arrows: [{ from: bubble.dataset.bubble!, d: `M${(c.left + c.right) / 2} ${c.bottom}V${at(bubbles[i + 1]).top - 4}` }] };
        }));
      } else {
        const levelOf = (bubble: HTMLElement) => Number(bubble.dataset.level);
        const stands = [...el.querySelectorAll<HTMLElement>("[data-column]")].map(at);
        const starts = bubbles.flatMap((bubble) => chipsOf(bubble).map((chip): Start => ({ from: bubble.dataset.bubble!, to: chip.dataset.to!, x: at(chip).right, y: at(chip).mid, column: levelOf(bubble) })));
        const places = bubbles.map((bubble): Stand => {
          const { left, top, bottom } = at(bubble);
          return { id: bubble.dataset.bubble!, column: levelOf(bubble), x: left - 4, y: top + 34, top, bottom };
        });
        const made = routesOf(starts, places, stands.slice(1).map((stand, i) => ({ left: stands[i].right, right: stand.left })));
        next = made.routes;
        if (Object.entries(made.room).some(([id, lines]) => lines > (room[id] ?? 0)))
          setKept({ key, room: Object.fromEntries([...new Set([...Object.keys(room), ...Object.keys(made.room)])].map((id) => [id, Math.max(room[id] ?? 0, made.room[id] ?? 0)])) });
      }
      setRoutes((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    for (const item of [el, ...el.querySelectorAll("[data-bubble]")]) observer.observe(item);
    return () => observer.disconnect();
  }, [columns, key, room]);
  return { box, routes, room };
}

/** Every result as a bubble, with the combos that give it as lines inside. A card stands in each bubble it has a part in. */
export function BubbleMap({ graph, standings, focus, onFocus, picked, onPick, lit, hovered, onHover, chain, limits, pulled, edit }: Props) {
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

  const changing = Boolean(edit);
  const bubbles = useMemo(() => bubblesOf(graph, changing), [graph, changing]);
  const room = Math.max(230, width - (width < 700 ? 44 : 76));
  const depth = chain?.payoffs.length ? Math.max(...chain.payoffs.map((payoff) => payoff.level)) + 1 : 0;
  const gap = useMemo(() => {
    const levels = new Map(chain?.payoffs.map((item) => [item.id, item.level]));
    const leads = chain ? [...chain.sources.values(), ...chain.payoffs].flatMap(({ level, passes }) => passes.map((pass) => ({ from: level, to: pass.to }))) : [];
    return gapFor(leads, (id) => levels.get(id)!);
  }, [chain]);
  const wide = depth > 1 && (room - (depth - 1) * gap) / depth >= COLUMN;
  const column = wide ? (room - (depth - 1) * gap) / depth : room;
  const drawings = useMemo(
    () => bubbles.map((bubble) => drawBubble(bubble, chain?.sources.has(bubble.outcome.id) ? Math.max(230, column - 34) : room, (card) => graph.cards.get(card)!.lines.length)),
    [bubbles, room, column, graph, chain]
  );
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const { box: flow, routes, room: kept } = useArrows(wide ? depth : 1, drawings);
  const pick = picked || edit ? null : focus;
  /** The arrows pointed at, by the label they start at or the bubble they lead to. */
  const [aim, setAim] = useState<{ from?: string; to: string } | null>(null);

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
  const spaced = (id: string) => (wide ? { marginTop: kept[id] ? kept[id] * LANE : undefined, marginBottom: kept[under(id)] ? kept[under(id)] * LANE + 8 : undefined } : undefined);
  const sourcesOf = (id: string) => order.flat().flatMap((item) => ("outcome" in item ? (chain!.sources.get(item.outcome.id)!.passes.some((pass) => pass.to === id) ? [item.outcome.name] : []) : item.passes.some((pass) => pass.to === id) ? [item.name.replace("Helped by ", "")] : []));
  const start = pick && bubbles.find(({ outcome }) => outcome.id === pick.result || (pick.link && outcome.links.some((link) => link.id === pick.link)))?.outcome.id;
  const reach = chain && start ? reachOf(chain, start) : null;
  const faintArrow = (from: string, to: string) => {
    if (aim) return aim.to !== to || Boolean(aim.from && aim.from !== from);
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
    if (edit && !picked) {
      const tied = el.dataset.ends?.split(" ").map((key) => bubbles.find((bubble) => bubble.outcome.id === from.current)!.nodes[Number(key)].cards);
      const links = el.dataset.links?.split(" ");
      if (el.dataset.card || links) edit.onPress({ bubble: from.current, card: el.dataset.card, cut: tied && [tied[0], tied[1]], tie: links });
      return true;
    }
    const { card, tie, outcome } = el.dataset;
    if (card) {
      if (picked) onPick(card);
      else if (focus?.link) onFocus({ link: focus.link, card: focus.card === card ? undefined : card });
      else onFocus(focus?.card === card ? null : { card });
    } else if (!picked && outcome) onFocus(isResult(outcome) ? { result: outcome } : { link: outcome });
    else if (!picked && tie) onFocus(isResult(from.current) ? { result: from.current, trace: tie } : { link: tie });
    return true;
  }

  function aimAt(target: Element) {
    const el = target.closest<HTMLElement>("[data-to], h3");
    const bubble = el?.closest<HTMLElement>("[data-bubble]")?.dataset.bubble;
    const next = el && bubble ? (el.dataset.to ? { from: bubble, to: el.dataset.to } : { to: bubble }) : null;
    setAim((was) => (was?.from === next?.from && was?.to === next?.to ? was : next));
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
      data-map=""
      data-edit={edit ? "" : undefined}
      data-pulling={pulled ? "" : undefined}
      onClick={(e) => {
        if (edit && !picked && (e.target as Element).closest("[data-own]")) return;
        if (press(e.target as Element)) return;
        const bubble = edit && !picked ? (e.target as Element).closest<HTMLElement>("[data-bubble]") : null;
        if (bubble) edit!.onPress({ bubble: bubble.dataset.bubble!, near: nearIn(bubble, e.clientX, e.clientY) });
        else if (pick) onFocus(null);
      }}
      onKeyDown={keyDown}
      onFocus={(e) => e.target.matches(":focus-visible") && aimAt(e.target)}
      onBlur={() => setAim(null)}
      onPointerOver={(e) => {
        if (e.pointerType !== "mouse" || e.buttons) return;
        aimAt(e.target as Element);
        const el = (e.target as Element).closest<SVGElement>("[data-card]");
        if (el) onHover(el.dataset.card!, el.querySelector("circle")!.getBoundingClientRect());
        else onHover(null);
      }}
      onPointerLeave={() => {
        onHover(null);
        setAim(null);
      }}
    >
      <svg width={0} height={0} className={styles.defs} aria-hidden>
        <clipPath id={clip}><circle r={CARD_R} /></clipPath>
      </svg>
      {width > 0 && depth > 0 && (
        <div ref={flow} className={styles.flow} data-stacked={wide ? undefined : ""} style={wide ? { gridTemplateColumns: `repeat(${depth}, minmax(0, 1fr))`, columnGap: gap, paddingTop: kept[TOP] ? kept[TOP] * LANE + 8 : undefined } : undefined}>
          <svg className={styles.arrows} aria-hidden>
            <defs>
              <marker id={`${clip}a`} viewBox="0 0 10 10" refX={6} refY={5} markerWidth={4.2} markerHeight={4.2} orient="auto"><path d="M0 0L10 5L0 10z" /></marker>
              <marker id={`${clip}f`} viewBox="0 0 10 10" refX={6} refY={5} markerWidth={4.2} markerHeight={4.2} orient="auto" data-faint=""><path d="M0 0L10 5L0 10z" /></marker>
            </defs>
            {routes
              .map(({ to, arrows }) => ({ to, arrows: arrows.map((arrow) => ({ ...arrow, faint: faintArrow(arrow.from, to) })) }))
              // The ones that are lit go over the others, and each cuts the lines it crosses.
              .sort((a, b) => Number(a.arrows.some((arrow) => !arrow.faint)) - Number(b.arrows.some((arrow) => !arrow.faint)))
              .map(({ to, arrows }) => (
                <g key={to}>
                  {arrows.map((arrow) => <path key={arrow.from} d={arrow.d} className={styles.apart} />)}
                  {[...arrows].sort((a, b) => Number(b.faint) - Number(a.faint)).map((arrow) => <path key={arrow.from} d={arrow.d} className={styles.arrow} markerEnd={`url(#${clip}${arrow.faint ? "f" : "a"})`} data-faint={arrow.faint ? "" : undefined} />)}
                </g>
              ))}
          </svg>
          {order.map((items, level) => (
            <div key={level} className={styles.column} data-column>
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
          <button key={pass.to} type="button" data-to={pass.to} title={`See what is helped: ${pass.chip.toLowerCase()}${pass.some ? ". Only some of these combos give it" : ""}`}>{pass.chip}{pass.some && <small>some combos</small>}</button>
        ))}
      </div>
    );
  }

  function payoff(item: Payoff) {
    const faint = pick && !(reach ? reach.has(item.id) : item.groups.some((group) => group.cards.includes(pick.card ?? "")));
    const from = wide ? [] : sourcesOf(item.id);
    return (
      <section key={item.id} className={styles.bubble} data-bubble={item.id} data-level={item.level} data-kind="payoff" data-faint={faint || undefined} style={spaced(item.id)}>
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
    /** The two nodes of a line that can be cut. One that runs to a dot can't be, as it joins more. */
    const endsOf = (tie: number) => (bubble.ties[tie].nodes.length === 2 ? bubble.ties[tie].nodes.map((key) => bubble.nodes.findIndex((node) => node.key === key)).join(" ") : undefined);
    const faintTie = (tie: number) => (on && !on.ties.has(tie) ? "" : undefined);
    const tag = tagOfOutcome(outcome, standings, ways);
    return (
      <section
        key={outcome.id}
        className={styles.bubble}
        data-bubble={outcome.id}
        data-over={pulled?.over === outcome.id || undefined}
        data-level={source?.level}
        data-kind={outcome.kind}
        data-open={outcome.suggested || !outcome.ready || undefined}
        data-faint={(on && !on.cards.size) || undefined}
        style={{ flexGrow: source ? 0 : Math.round(w), ...(source && spaced(outcome.id)) }}
      >
        {edit ? <div data-own="">{edit.head(outcome)}</div> : (
          <button type="button" className={styles.name} data-outcome={outcome.id} aria-label={`${outcome.name}, ${tag.says}`}>
            <strong>{outcome.name}</strong> <LinkTag tag={tag} />
          </button>
        )}
        {source && wide && passes(source.passes)}
        <svg viewBox={`-4 -4 ${w + 8} ${h + 8}`} width={w + 8} role="group" aria-label={`Cards for ${outcome.name}`}>
          {lines.map((line, j) => (
            <g key={j} data-tie={bubble.ties[line.tie].links[0]} data-ends={edit && !outcome.suggested ? endsOf(line.tie) : undefined} data-links={edit ? bubble.ties[line.tie].links.join(" ") : undefined} data-faint={faintTie(line.tie)}>
              <path d={line.d} className={styles.reach} />
              <path d={line.d} className={styles.line} data-missing={bubble.ties[line.tie].missing || undefined} />
            </g>
          ))}
          {dots.map((dot) => <circle key={dot.tie} cx={dot.x} cy={dot.y} r={7} className={styles.dot} data-tie={bubble.ties[dot.tie].links[0]} data-links={edit ? bubble.ties[dot.tie].links.join(" ") : undefined} data-faint={faintTie(dot.tie)} />)}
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
                  marked={lit === id || hovered === id || (pulled?.over === outcome.id && pulled.cards.includes(id)) || (picked ? picked.has(id) : edit ? edit.chosen?.card === id && edit.chosen.from === outcome.id : focus?.card === id)}
                  faint={Boolean(on && !on.cards.has(id)) || (pulled?.card === id && pulled.from === outcome.id)}
                  limit={limits?.get(`${outcome.id} ${id}`)}
                  pull={!picked && (Boolean(edit) || outcome.suggested)}
                />
              ))}
            </g>
          ))}
        </svg>
        {source && !wide && passes(source.passes)}
        {edit && <div data-own="">{edit.foot(outcome)}</div>}
      </section>
    );
  }
}

function Card({ card, x, y, clip, marked, faint, limit, pull }: { card: WebCard; x: number; y: number; clip: string; marked: boolean; faint: boolean; limit?: string; /** Can be dragged. */ pull?: boolean }) {
  return (
    <g
      className={styles.card}
      transform={`translate(${x} ${y})`}
      data-card={card.id}
      data-pull={pull ? "" : undefined}
      data-marked={marked || undefined}
      data-faint={faint ? "" : undefined}
      data-missing={card.missing || undefined}
      role="button"
      tabIndex={0}
      aria-label={`${card.card.name}${card.missing ? ", not in this deck" : ""}${limit ? `, ${limit}` : ""}`}
    >
      <circle r={CARD_R} className={styles.back} />
      <image href={linkArtOf(card.card)} x={-CARD_R * 1.37} y={-CARD_R} width={CARD_R * 2.74} height={CARD_R * 2} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clip})`} />
      <circle r={CARD_R} className={styles.edge} />
      {limit && (
        <g className={styles.limit} transform={`translate(0 ${CARD_R - 9})`} aria-hidden>
          <rect x={-(limit.length * 3.4 + 8)} y={-9} width={limit.length * 6.8 + 16} height={18} rx={9} />
          <text y={4}>{limit}</text>
        </g>
      )}
      <text>{card.lines.map((text, i) => <tspan key={i} x={0} y={CARD_R + 17 + i * 15}>{text}</tspan>)}</text>
    </g>
  );
}
