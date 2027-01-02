import { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent, type Ref } from "react";
import { linkArtOf } from "../../lib/linkArt";
import { hasSwaps } from "../../lib/ways";
import { areasOf, cardKey, clashesOf, drawn, gateText, hubKey, isHeld, isResult, lineKey, linksOf, pathOf, slotOf, type WebArea, type WebCard, type WebGate, type WebGraph, type WebLine, type WebOutcome } from "../../lib/web/graph";
import { BEND, type Spot, type Spots } from "../../lib/web/layout";
import { nameBox, nameSides, type Side } from "../../lib/web/names";
import { tagOfOutcome, type Standings, type Tag } from "../../lib/web/standing";
import { boxesOf, GATE_HEIGHT, gateWidth, labelWidth, LINE_HEIGHT, namedInOverview, radiusOf, ringOf, wordScale, type WebFocus } from "../../lib/web/view";
import styles from "./LinkWeb.module.css";

export type WebHandle = { zoom: (times: number) => void; fit: () => void };

type Props = {
  ref?: Ref<WebHandle>;
  graph: WebGraph;
  standings: Standings;
  spots: Spots;
  onMove: (spots: Spots) => void;
  focus: WebFocus;
  onFocus: (focus: WebFocus) => void;
  /** Cards in the link being made. While there is one, a tap puts a card in or takes it out. */
  picked: ReadonlySet<string> | null;
  onPick: (card: string) => void;
  /** Starts a link from a card, dragged onto another one or not. */
  onLink: (from: string, to?: string) => void;
  /** Says two cards of a link go together, or that they don't. */
  onPair: (link: string, a: string, b: string) => void;
  /** A card pointed at elsewhere, such as in the outline. */
  lit: string | null;
  /** The card pointed at here. */
  hovered: string | null;
  onHover: (card: string | null, at?: DOMRect) => void;
  phone: boolean;
};

type Camera = { x: number; y: number; s: number };
type Hit = { card?: string; outcome?: string; gate?: string; pair?: boolean };
type Drag = { keys: string[]; from: Spot; moved: boolean };

const still = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
/** Lines get thicker toward the result, so they read as leading to it. */
function taper(a: Spot, b: Spot, wide: number): string {
  const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const n = { x: -(b.y - a.y) / long, y: (b.x - a.x) / long };
  const c = { x: (a.x + b.x) / 2 + (b.y - a.y) * BEND, y: (a.y + b.y) / 2 - (b.x - a.x) * BEND };
  const off = (p: Spot, by: number) => `${p.x + n.x * by} ${p.y + n.y * by}`;
  const [from, mid, to] = [wide / 2, wide * 0.3, wide * 0.12];
  return `M${off(a, from)}Q${off(c, mid)} ${off(b, to)}L${off(b, -to)}Q${off(c, -mid)} ${off(a, -from)}Z`;
}
const curve = (a: Spot, b: Spot) => `Q${(a.x + b.x) / 2 + (b.y - a.y) * BEND} ${(a.y + b.y) / 2 - (b.x - a.x) * BEND} ${b.x} ${b.y}`;

/**
 * Every link as a label with lines to its cards. React draws what there is; where it is and the
 * camera are moved by hand on each frame, so a large web still follows the pointer.
 */
export function LinkWeb({ ref, graph, standings, spots, onMove, focus, onFocus, picked, onPick, onLink, onPair, lit, hovered, onHover, phone }: Props) {
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const view = useRef<SVGGElement>(null);
  const pull = useRef<SVGPathElement>(null);
  // Tracing a combo in a result lights it up and moves nothing.
  const { link: focusLink, card: focusCard, result: focusResult } = focus ?? {};
  const centre = useMemo<WebFocus>(
    () => (focusResult ? { result: focusResult } : focusLink ? { link: focusLink, card: focusCard } : focusCard ? { card: focusCard } : null),
    [focusLink, focusCard, focusResult]
  );
  const own = focusResult ? spots : undefined;
  const ring = useMemo(() => (picked ? null : ringOf(graph, centre, phone, own)), [graph, centre, phone, picked, own]);
  const scene = useMemo(() => sceneOf(graph, ring?.outcomes), [graph, ring]);

  /** Where things are now, on their way to where they belong. */
  const at = useRef<Spots>({});
  const goals = useRef<Spots>({});
  const camera = useRef<Camera>({ x: 0, y: 0, s: 1 });
  const cameraGoal = useRef<Camera | null>(null);
  const frame = useRef(0);
  const hands = useRef({
    points: new Map<number, Spot>(),
    pan: null as (Spot & { cx: number; cy: number }) | null,
    drag: null as Drag | null,
    pull: null as string | null,
    hit: null as Hit | null,
    pinch: 0,
    travelled: 0,
  });

  const words = wordScale(phone);
  const cards = useMemo(() => [...graph.cards.values()], [graph]);
  const clashes = useMemo(() => (picked ? new Set<string>() : clashesOf(graph, focus)), [graph, focus, picked]);
  // Pointing at a card asks about that one for as long as it lasts.
  const pointed = picked ? null : hovered ?? lit;
  const asked = picked ? null : pointed ? { link: focus?.link, card: pointed } : focus;
  const dimmed = pointed ? clashesOf(graph, asked) : clashes;
  const parted = (outcome: WebOutcome, line: WebLine) => Boolean(asked?.card && outcome.cards.includes(asked.card) && line.cards.every((card) => dimmed.has(card)));
  // Which cards go with the open one is asked and answered inside one link.
  const asks = ring && focus?.card ? (focus.link ? graph.links.filter((link) => link.id === focus.link) : linksOf(graph, focus.card)) : [];
  const paired = asks.length === 1 && !asks[0].suggested && hasSwaps(asks[0].combo) ? asks[0] : undefined;
  const pairable = (card: string) => Boolean(paired?.cards.includes(card) && !slotOf(paired, focus!.card!)?.cards.includes(card));
  const roles = useMemo(() => rolesFor(graph, centre), [graph, centre]);
  const traced = focus?.trace && !picked ? graph.links.find((link) => link.id === focus.trace) : undefined;
  const path = traced && ring ? pathOf(ring.outcomes[0], traced) : null;

  const hiddenBy = (card: string) => Boolean(ring && !ring.spots[cardKey(card)]);
  const named = useMemo(() => {
    const all = !phone || Boolean(centre?.link || centre?.result) || linksOf(graph, centre?.card ?? "").length === 1;
    return new Set(cards.filter((card) => (ring ? Boolean(ring.spots[cardKey(card.id)]) && (all || centre?.card === card.id) : namedInOverview(card, phone))).map((card) => card.id));
  }, [cards, graph, ring, centre, phone]);
  const cardWords = words * (phone ? 0.9 : 1);
  const buttons = picked ? "" : cards.filter((card) => pairable(card.id) || focus?.card === card.id).map((card) => card.id).join();
  const sides = useMemo(
    () =>
      nameSides({
        cards: cards.filter((card) => named.has(card.id)),
        nodes: boxesOf(graph, phone, ring?.outcomes),
        lines: scene.lines.filter((item) => !item.off && !isHeld(item.line)).map((item) => item.line),
        spots: ring?.spots ?? spots,
        words: cardWords,
        roles,
        marked: (card) => buttons.split(",").includes(card),
      }),
    [cards, named, graph, phone, ring, scene, spots, cardWords, roles, buttons]
  );

  const place = useCallback(() => {
    const root = view.current;
    if (!root) return;
    const { x, y, s } = camera.current;
    root.setAttribute("transform", `translate(${x} ${y}) scale(${s})`);
    for (const el of root.querySelectorAll<SVGGElement>("[data-at]")) {
      const spot = at.current[el.dataset.at!];
      // Something new has no place yet while the web makes room for it.
      el.style.visibility = spot ? "" : "hidden";
      if (spot) el.setAttribute("transform", `translate(${spot.x} ${spot.y})`);
    }
    for (const el of root.querySelectorAll<SVGPathElement>("[data-from]")) {
      const a = at.current[el.dataset.from!];
      const b = at.current[el.dataset.to!];
      if (!a || !b) continue;
      el.setAttribute("d", el.dataset.wide ? taper(a, b, Number(el.dataset.wide)) : `M${a.x} ${a.y}${curve(a, b)}`);
    }
  }, []);

  const move = useCallback(() => {
    if (frame.current) return;
    const step = () => {
      frame.current = 0;
      let more = false;
      const goal = cameraGoal.current;
      if (goal) {
        const c = camera.current;
        const near = Math.abs(goal.x - c.x) + Math.abs(goal.y - c.y) < 0.6 && Math.abs(goal.s - c.s) < 0.002;
        camera.current = near ? goal : { x: c.x + (goal.x - c.x) * 0.16, y: c.y + (goal.y - c.y) * 0.16, s: c.s + (goal.s - c.s) * 0.16 };
        if (near) cameraGoal.current = null;
        else more = true;
      }
      const held = hands.current.drag?.keys;
      for (const [key, to] of Object.entries(goals.current)) {
        const spot = at.current[key];
        if (!spot) at.current[key] = { ...to };
        else if (Math.abs(to.x - spot.x) + Math.abs(to.y - spot.y) > 0.4) {
          const pace = held?.includes(key) ? 1 : 0.18;
          at.current[key] = { x: spot.x + (to.x - spot.x) * pace, y: spot.y + (to.y - spot.y) * pace };
          more = true;
        }
      }
      place();
      if (more) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, [place]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    []
  );

  const sidesNow = useRef(sides);
  useLayoutEffect(() => {
    sidesNow.current = sides;
  });

  const fit = useCallback(
    (jump = false) => {
      const el = svg.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      // Panels lie over the web, so what they cover does not count as room.
      let right = box.right;
      let bottom = box.bottom;
      for (const cover of document.querySelectorAll("[data-web-cover]")) {
        const over = cover.getBoundingClientRect();
        if (over.right <= box.left || over.left >= box.right || over.bottom <= box.top || over.top >= box.bottom) continue;
        if (over.width > box.width * 0.75) bottom = Math.min(bottom, Math.max(over.top, box.top + 80));
        else if (over.left > box.left + box.width / 3) right = Math.min(right, over.left);
      }
      const w = right - box.left;
      const h = bottom - box.top;
      const shown = boxesOf(graph, phone, ring?.outcomes).flatMap((node) => {
        const spot = ring ? ring.spots[node.id] : goals.current[node.id];
        if (!spot) return [];
        const card = node.hub ? undefined : cards.find((item) => cardKey(item.id) === node.id);
        const side = card && sidesNow.current.get(card.id);
        if (!card || !side || side === "below") return [{ ...node, ...spot }];
        const r = radiusOf(card) + 6;
        const name = nameBox(card, side, cardWords, roles.get(card.id));
        const [x0, x1, y0, y1] = [Math.min(-r, name.x0), Math.max(r, name.x1), Math.min(-r, name.y0), Math.max(r, name.y1)];
        return [{ ...node, x: spot.x + (x0 + x1) / 2, y: spot.y, w: x1 - x0, h: y1 - y0, drop: (y0 + y1) / 2 }];
      });
      if (!shown.length || w < 40 || h < 40) return;
      const x0 = Math.min(...shown.map((node) => node.x - node.w / 2));
      const x1 = Math.max(...shown.map((node) => node.x + node.w / 2));
      const y0 = Math.min(...shown.map((node) => node.y + node.drop - node.h / 2));
      const y1 = Math.max(...shown.map((node) => node.y + node.drop + node.h / 2));
      const s = Math.min((w - 32) / (x1 - x0), (h - 32) / (y1 - y0), 1.4);
      const goal = { s, x: w / 2 - ((x0 + x1) / 2) * s, y: h / 2 - ((y0 + y1) / 2) * s };
      if (jump || still()) {
        camera.current = goal;
        cameraGoal.current = null;
        at.current = structuredClone(goals.current);
        place();
      } else {
        cameraGoal.current = goal;
        move();
      }
    },
    [graph, ring, phone, cards, cardWords, roles, move, place]
  );

  // New things to draw need places before they are painted.
  useLayoutEffect(() => {
    const first = !Object.keys(at.current).length;
    goals.current = { ...spots, ...ring?.spots };
    for (const [key, spot] of Object.entries(goals.current)) at.current[key] ??= { ...spot };
    place();
    if (first) fit(true);
    else move();
  }, [spots, ring, graph, place, move, fit]);

  // The camera follows what is picked or shown, not every small move of a card.
  const latestFit = useRef(fit);
  useLayoutEffect(() => {
    latestFit.current = fit;
  });
  // New links get their places a moment later, and only then can the camera take them in.
  const seen = `${graph.outcomes.filter((outcome) => spots[hubKey(outcome.id)]).map((outcome) => outcome.id).join()}|${focus?.link ?? focus?.result ?? ""}|${focus?.link ? "" : focus?.card ?? ""}|${Boolean(picked)}`;
  useEffect(() => {
    const timer = requestAnimationFrame(() => latestFit.current());
    return () => cancelAnimationFrame(timer);
  }, [seen]);
  useEffect(() => {
    const el = svg.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let first = true;
    const observer = new ResizeObserver(() => {
      if (first) first = false;
      else latestFit.current();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const zoomAt = useCallback(
    (times: number, point: Spot) => {
      const c = camera.current;
      const s = Math.min(2.6, Math.max(0.12, c.s * times));
      const k = s / c.s;
      camera.current = { s, x: point.x - (point.x - c.x) * k, y: point.y - (point.y - c.y) * k };
      cameraGoal.current = null;
      place();
    },
    [place]
  );

  useImperativeHandle(ref, () => ({
    zoom: (times) => {
      const box = svg.current?.getBoundingClientRect();
      if (box) zoomAt(times, { x: box.width / 2, y: box.height / 2 });
    },
    fit: () => fit(),
  }), [fit, zoomAt]);

  // React's own wheel handler can't stop the page from scrolling along.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), { x: e.clientX - box.left, y: e.clientY - box.top });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoomAt]);

  const pointOf = (e: { clientX: number; clientY: number }): Spot => {
    const box = svg.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const inWorld = (p: Spot): Spot => ({ x: (p.x - camera.current.x) / camera.current.s, y: (p.y - camera.current.y) / camera.current.s });

  function press(hit: Hit) {
    onHover(null);
    if (hit.pair && paired) onPair(paired.id, focus!.card!, hit.card!);
    else if (hit.outcome) {
      if (!picked) onFocus(isResult(hit.outcome) ? { result: hit.outcome } : { link: hit.outcome });
    } else if (hit.card) {
      if (picked) onPick(hit.card);
      else if (focus?.link) onFocus({ link: focus.link, card: focus.card === hit.card ? undefined : hit.card });
      else onFocus({ card: hit.card });
    }
  }

  function down(e: PointerEvent<SVGSVGElement>) {
    const hand = hands.current;
    const target = e.target as Element;
    const point = pointOf(e);
    hand.points.set(e.pointerId, point);
    svg.current?.setPointerCapture?.(e.pointerId);
    hand.travelled = 0;
    cameraGoal.current = null;
    onHover(null);
    if (hand.points.size === 2) {
      const [a, b] = [...hand.points.values()];
      hand.pinch = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      hand.pan = hand.drag = hand.hit = null;
      return;
    }
    const el = target.closest<SVGElement>("[data-card], [data-outcome]");
    hand.hit = el ? { card: el.dataset.card, outcome: el.dataset.outcome, gate: el.dataset.gate, pair: Boolean(target.closest("[data-pair]")) } : null;
    if (target.closest("[data-pull]") && hand.hit?.card) hand.pull = hand.hit.card;
    else if (hand.hit && !ring) {
      const { card, gate, outcome: id } = hand.hit;
      const outcome = graph.outcomes.find((item) => item.id === id);
      const alone = (own: string[]) => own.filter((item) => graph.outcomes.filter((other) => other.cards.includes(item)).length === 1).map(cardKey);
      // A label takes along its gates and the cards that only it uses, and a gate what is below it.
      const gates = outcome ? drawn(outcome, graph).gates : [];
      const from = gates.find((item) => item.key === gate);
      const keys = card
        ? [cardKey(card)]
        : from
          ? [from.key, ...alone(from.cards)]
          : [hubKey(outcome!.id), ...gates.map((item) => item.key), ...alone(outcome!.cards)];
      hand.drag = { keys, from: inWorld(point), moved: false };
    } else hand.pan = { ...point, cx: camera.current.x, cy: camera.current.y };
  }

  function drag(e: PointerEvent<SVGSVGElement>) {
    const hand = hands.current;
    const before = hand.points.get(e.pointerId);
    if (!before) return;
    const point = pointOf(e);
    hand.travelled += Math.hypot(point.x - before.x, point.y - before.y);
    hand.points.set(e.pointerId, point);
    if (hand.points.size === 2) {
      const [a, b] = [...hand.points.values()];
      const apart = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      zoomAt(apart / hand.pinch, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      hand.pinch = apart;
      return;
    }
    const world = inWorld(point);
    if (hand.pull) {
      const from = at.current[cardKey(hand.pull)];
      pull.current?.setAttribute("d", `M${from.x} ${from.y}L${world.x} ${world.y}`);
    } else if (hand.drag && hand.travelled > 6) {
      const { keys, from } = hand.drag;
      const next = { ...goals.current };
      for (const key of keys) if (next[key]) next[key] = { x: next[key].x + world.x - from.x, y: next[key].y + world.y - from.y };
      goals.current = next;
      hand.drag = { keys, from: world, moved: true };
      move();
    } else if (hand.pan) {
      camera.current = { ...camera.current, x: hand.pan.cx + point.x - hand.pan.x, y: hand.pan.cy + point.y - hand.pan.y };
      place();
    }
  }

  function up(e: PointerEvent<SVGSVGElement>) {
    const hand = hands.current;
    const point = hand.points.get(e.pointerId);
    hand.points.delete(e.pointerId);
    if (!point) return;
    const { pull: from, drag: dragged, hit } = hand;
    hand.pull = hand.drag = hand.pan = hand.hit = null;
    if (from) {
      pull.current?.removeAttribute("d");
      if (e.type === "pointercancel") return;
      const world = inWorld(point);
      const onto = cards.find((card) => {
        const spot = at.current[cardKey(card.id)];
        return card.id !== from && spot && !hiddenBy(card.id) && Math.hypot(spot.x - world.x, spot.y - world.y) < radiusOf(card) + 14;
      });
      if (onto) onLink(from, onto.id);
      else if (hand.travelled < 8) onLink(from);
      return;
    }
    if (dragged?.moved) {
      onMove(goals.current);
      return;
    }
    if (hand.travelled > 6 || e.type === "pointercancel" || hand.points.size) return;
    if (hit) press(hit);
    else if (focus && !picked) onFocus(null);
  }

  function keyDown(e: KeyboardEvent<SVGSVGElement>) {
    if (e.key === "Escape" && focus && !picked) onFocus(null);
    if (e.key !== "Enter" && e.key !== " ") return;
    const el = (e.target as Element).closest<SVGElement>("[data-card], [data-outcome]");
    if (!el) return;
    e.preventDefault();
    press({ card: el.dataset.card, outcome: el.dataset.outcome });
  }

  return (
    <svg
      ref={svg}
      className={styles.web}
      role="group"
      aria-label="Web of linked cards"
      onPointerDown={down}
      onPointerMove={drag}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={keyDown}
      onPointerOver={(e) => {
        if (e.pointerType !== "mouse" || e.buttons) return;
        const el = (e.target as Element).closest<SVGElement>("[data-card]");
        if (el && !(e.target as Element).closest("[data-pair]")) onHover(el.dataset.card!, el.querySelector("circle")!.getBoundingClientRect());
        else onHover(null);
      }}
      onPointerLeave={() => onHover(null)}
    >
      <g ref={view}>
        {scene.areas.map(({ area, outcome }) => (
          <Area key={`${outcome.id}|${area.key}`} area={area} outcome={outcome} graph={graph} words={cardWords} hubWords={words} sides={sides} roles={roles} faint={Boolean(path && !path.has(area.key))} />
        ))}
        {scene.lines.filter(({ line }) => !isHeld(line)).map(({ line, outcome, off }) => (
          <path
            key={lineKey(line)}
            className={styles.line}
            data-kind={outcome.kind}
            data-by={line.by}
            data-suggested={outcome.suggested || undefined}
            data-from={line.from}
            data-to={line.to}
            data-wide={line.missing || outcome.suggested ? undefined : outcome.kind !== "combo" ? 6 : line.by ? 9 : 11}
            data-missing={line.missing || undefined}
            data-clash={parted(outcome, line) || undefined}
            data-off={off || undefined}
            data-trace={path ? (path.has(lineKey(line)) ? "on" : "off") : undefined}
          />
        ))}
        <path ref={pull} className={styles.pull} />
        {scene.hubs.map(({ outcome, off }) => (
          <Hub key={outcome.id} outcome={outcome} tag={tagOfOutcome(outcome, standings)} words={words} off={off} named={outcome.kind === "combo" || outcome.suggested || (Boolean(ring) && (!phone || Boolean(focus?.link) || linksOf(graph, focus?.card ?? "").length === 1))} />
        ))}
        {scene.gates.map(({ gate, outcome, off }) => <GateMark key={gate.key} gate={gate} outcome={outcome} words={words} off={off} full={!phone || (Boolean(ring) && !off)} faint={Boolean(path && !path.has(gate.key))} />)}
        {cards.map((card) => (
          <Node
            key={card.id}
            card={card}
            clip={`${id}-${card.degree}`}
            words={cardWords}
            named={named.has(card.id)}
            side={sides.get(card.id) ?? "below"}
            faint={Boolean(path && !path.has(cardKey(card.id)))}
            role={roles.get(card.id) ?? ""}
            off={hiddenBy(card.id)}
            marked={lit === card.id || (picked ? picked.has(card.id) : focus?.card === card.id)}
            clash={dimmed.has(card.id)}
            pair={pairable(card.id) ? (clashes.has(card.id) ? "no" : "yes") : undefined}
            pullable={!picked && !focus?.link && focus?.card === card.id}
          />
        ))}
      </g>
      <defs>
        {[...new Map(cards.map((card) => [card.degree, card])).values()].map((card) => (
          <clipPath key={card.degree} id={`${id}-${card.degree}`}>
            <circle r={radiusOf(card)} />
          </clipPath>
        ))}
      </defs>
    </svg>
  );
}

/** What each card does for the pick, shown under its name. */
function rolesFor(graph: WebGraph, focus: WebFocus): Map<string, string> {
  const roles = new Map<string, string>();
  if (!focus) return roles;
  const links = focus.link
    ? graph.links.filter((link) => link.id === focus.link)
    : focus.result ? graph.outcomes.find((outcome) => outcome.id === focus.result)?.links ?? [] : linksOf(graph, focus.card!);
  for (const link of links) {
    for (const slot of link.slots) {
      for (const card of slot.cards) if (!roles.has(card) && (!focus.card || focus.link || card !== focus.card)) roles.set(card, slotOf(link, card)!.role);
    }
  }
  return roles;
}

type Scene = {
  areas: { area: WebArea; outcome: WebOutcome }[];
  hubs: { outcome: WebOutcome; off: boolean }[];
  gates: { gate: WebGate; outcome: WebOutcome; off: boolean }[];
  lines: { line: WebLine; outcome: WebOutcome; off: boolean }[];
};

/** All that is drawn. What a pick leaves out stays, unseen, so it can fade and come back. */
function sceneOf(graph: WebGraph, picked?: WebOutcome[]): Scene {
  const scene: Scene = { areas: [], hubs: [], gates: [], lines: [] };
  const seen = new Set<string>();
  const add = (outcome: WebOutcome, off: boolean) => {
    const { gates, lines } = drawn(outcome, graph);
    const fresh = (key: string) => !seen.has(key) && Boolean(seen.add(key));
    if (fresh(hubKey(outcome.id))) scene.hubs.push({ outcome, off });
    for (const gate of gates) if (fresh(gate.key)) scene.gates.push({ gate, outcome, off });
    for (const line of lines) if (fresh(lineKey(line))) scene.lines.push({ line, outcome, off });
  };
  for (const outcome of picked ?? []) add(outcome, false);
  for (const outcome of graph.outcomes) add(outcome, Boolean(picked));
  for (const outcome of picked ?? graph.outcomes) if (!outcome.suggested) for (const area of areasOf(outcome, graph)) scene.areas.push({ area, outcome });
  scene.areas.sort((a, b) => a.area.depth - b.area.depth);
  // The same order each time, or things would be taken out and put back while they move.
  const id = (item: { outcome: WebOutcome }) => item.outcome.id;
  scene.hubs.sort((a, b) => id(a).localeCompare(id(b)));
  scene.gates.sort((a, b) => a.gate.key.localeCompare(b.gate.key));
  scene.lines.sort((a, b) => id(a).localeCompare(id(b)) || `${a.line.from}${a.line.to}`.localeCompare(`${b.line.from}${b.line.to}`));
  return scene;
}

/** How far an area reaches past what it holds. Outer ones reach further, so each shows around the next. */
const REACH = [20, 13, 8, 5];

/** A shade behind things that belong together. It is drawn as fat lines and dots that run into one shape. */
function Area({ area, outcome, graph, words, hubWords, sides, roles, faint }: { area: WebArea; outcome: WebOutcome; graph: WebGraph; words: number; hubWords: number; sides: ReadonlyMap<string, Side>; roles: ReadonlyMap<string, string>; faint: boolean }) {
  const hub = labelWidth(outcome) * hubWords;
  const shape = (reach: number) => (
    <>
      {!area.op && outcome.kind === "combo" && <rect data-at={area.key} x={-hub / 2 - reach} y={-14 * hubWords - reach} width={hub + reach * 2} height={28 * hubWords + reach * 2} rx={14 + reach / 2} />}
      {area.lines.map((line) => {
        const card = line.to.startsWith("c:") ? graph.cards.get(line.cards[0]) : undefined;
        return <path key={lineKey(line)} data-from={line.from} data-to={line.to} strokeWidth={(card ? radiusOf(card) * 1.3 : GATE_HEIGHT * words) + reach * 2} />;
      })}
      {area.cards.map((id) => {
        const card = graph.cards.get(id)!;
        const side = sides.get(id);
        const name = side && nameBox(card, side, words, roles.get(id));
        return (
          <g key={id} data-at={cardKey(id)}>
            <circle r={radiusOf(card) + reach} />
            {name && <rect x={name.x0 - reach} y={name.y0 - reach / 2} width={name.x1 - name.x0 + reach * 2} height={name.y1 - name.y0 + reach * 1.2} rx={12 + reach / 2} />}
          </g>
        );
      })}
    </>
  );
  const reach = REACH[Math.min(area.depth, REACH.length - 1)];
  return (
    <g className={styles.area} data-kind={outcome.kind} data-op={area.op} data-trace={faint ? "off" : undefined} aria-hidden>
      <g className={styles.rim}>{shape(reach + 1.5)}</g>
      <g className={styles.shade}>{shape(reach)}</g>
    </g>
  );
}

/** Says whether one of the things under it is enough, or all of them are needed. */
function GateMark({ gate, outcome, words, off, full, faint }: { gate: WebGate; outcome: WebOutcome; words: number; off: boolean; full: boolean; faint: boolean }) {
  const text = gateText(gate, full);
  const w = gateWidth(text);
  return (
    <g className={styles.gate} data-at={gate.key} data-gate={gate.key} data-outcome={outcome.id} data-op={gate.op} data-off={off || undefined} data-trace={faint ? "off" : undefined}>
      <title>{gate.op === "any" ? "One of these is enough" : "These are needed together"}</title>
      <g transform={`scale(${words})`}>
        <rect x={-w / 2} y={-GATE_HEIGHT / 2} width={w} height={GATE_HEIGHT} rx={gate.op === "any" ? GATE_HEIGHT / 2 : 5} />
        <text y={4.5}>{text}</text>
      </g>
    </g>
  );
}

function Hub({ outcome, tag, words, off, named }: { outcome: WebOutcome; tag: Tag; words: number; off: boolean; named: boolean }) {
  const w = labelWidth(outcome);
  return (
    <g
      className={styles.hub}
      data-at={hubKey(outcome.id)}
      data-outcome={outcome.id}
      data-kind={outcome.kind}
      data-suggested={outcome.suggested || undefined}
      data-potential={tag.is === "potential" || undefined}
      data-ready={outcome.ready || undefined}
      data-off={off || undefined}
      role="button"
      tabIndex={off ? -1 : 0}
      aria-label={`${outcome.name}, ${tag.says}`}
    >
      <g transform={`scale(${words})`}>
        {named ? (
          <>
            <rect x={-w / 2} y={-14} width={w} height={28} rx={9} />
            <text y={5}>{outcome.label}</text>
            {tag.is === "verified" && (
              <g className={styles.seal} transform={`translate(${w / 2 - 3} -13)`}>
                <circle r={8.5} />
                <path d="M-3.8 0.2L-1 3L4 -2.800" />
              </g>
            )}
          </>
        ) : (
          <>
            <circle r={13} fill="transparent" />
            <circle r={5} className={styles.dot} />
          </>
        )}
      </g>
    </g>
  );
}

function Node({ card, clip, words, named, side, faint, role, off, marked, clash, pair, pullable }: {
  card: WebCard;
  clip: string;
  words: number;
  named: boolean;
  side: Side;
  /** Not in the combo that is traced. */
  faint: boolean;
  role: string;
  off: boolean;
  marked: boolean;
  /** Doesn't go with the card pointed at, or else the open one. */
  clash: boolean;
  /** The mark that says whether it goes with the open card. */
  pair?: "yes" | "no";
  pullable: boolean;
}) {
  const r = radiusOf(card);
  const line = LINE_HEIGHT * words;
  const box = nameBox(card, side, words, role);
  const x = side === "left" ? box.x1 : side === "right" ? box.x0 : 0;
  return (
    <g
      className={styles.card}
      data-at={cardKey(card.id)}
      data-card={card.id}
      data-missing={card.missing || undefined}
      data-off={off || undefined}
      data-marked={marked || undefined}
      data-clash={clash || undefined}
      data-trace={faint ? "off" : undefined}
      role="button"
      tabIndex={off ? -1 : 0}
      aria-label={`${card.card.name}${card.missing ? ", not in this deck" : ""}${pair === "no" ? ", doesn’t work with the open card" : ""}`}
    >
      <circle r={r} className={styles.back} />
      <image href={linkArtOf(card.card)} x={-r * 1.37} y={-r} width={r * 2.74} height={r * 2} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clip})`} />
      <circle r={r} className={styles.edge} />
      {named && (
        <text fontSize={13.5 * words} data-side={side}>
          {card.lines.map((text, i) => (
            <tspan key={i} x={x} y={box.y0 - 1 + line * (i + 1)}>{text}</tspan>
          ))}
          {role && <tspan x={x} y={box.y0 - 1 + line * (card.lines.length + 1)} className={styles.role} fontSize={12.5 * words}>{role}</tspan>}
        </text>
      )}
      {/* The side panel has the same switch for the keyboard. */}
      {pair && (
        <g data-pair={pair} className={styles.pair} transform={`translate(${r * 0.75} ${-r * 0.75}) scale(${words})`} aria-hidden>
          <title>{pair === "no" ? "They don’t work together" : "They work together"}</title>
          <circle r={18} fill="transparent" />
          <circle r={11} className={styles.disc} />
          <path d={pair === "no" ? "M-4-4l8 8M4-4l-8 8" : "M-5 .5l3.5 3.5 6.5-8"} />
        </g>
      )}
      {pullable && (
        <g data-pull="" className={styles.plus} transform={`translate(${r * 0.8} ${-r * 0.8})`}>
          <circle r={15} />
          <path d="M-6 0h12M0-6v12" />
        </g>
      )}
    </g>
  );
}
