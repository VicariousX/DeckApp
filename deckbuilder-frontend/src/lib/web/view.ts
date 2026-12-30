import { cardKey, hubKey, linksOf, type WebCard, type WebGraph, type WebLink } from "./graph";
import type { LayoutInput, LayoutNode, Spots } from "./layout";

/** What is picked on the web: a link, with maybe one of its cards open, or a card. */
export type WebFocus = { link: string; card?: string } | { card: string; link?: undefined } | null;

export const radiusOf = (card: WebCard) => 24 + Math.min(card.degree, 6) * 4.5;
/** Words are drawn larger on phones, where the whole web is shown smaller. */
export const wordScale = (phone: boolean) => (phone ? 1.55 : 1.08);
export const LINE_HEIGHT = 15;

export const labelWidth = (link: WebLink) => link.label.length * 7.7 + 24;

/** Phones name only the cards that join links, until one is picked. */
export const namedInOverview = (card: WebCard, phone: boolean) => !phone || card.degree > 1;

function cardBox(card: WebCard, phone: boolean, focused: boolean): LayoutNode {
  const r = radiusOf(card);
  const named = focused || namedInOverview(card, phone);
  const words = named ? (card.lines.length * LINE_HEIGHT + 7 + (focused ? 15 : 0)) * wordScale(phone) : 0;
  const longest = Math.max(...card.lines.map((line) => line.length));
  return {
    id: cardKey(card.id),
    hub: false,
    w: Math.max(2 * r, named ? longest * 7.4 * wordScale(phone) : 0) + 12,
    h: 2 * r + words + 8,
    drop: words / 2,
  };
}

function hubBox(link: WebLink, phone: boolean): LayoutNode {
  const id = hubKey(link.id);
  if (link.kind !== "combo" && !link.suggested) return { id, hub: true, w: 24, h: 24, drop: 0 };
  return { id, hub: true, w: labelWidth(link) * wordScale(phone) + 10, h: 28 * wordScale(phone) + 10, drop: 0 };
}

export function boxesOf(graph: WebGraph, phone: boolean, focused = false): LayoutNode[] {
  return [...[...graph.cards.values()].map((card) => cardBox(card, phone, focused)), ...graph.links.map((link) => hubBox(link, phone))];
}

/** Cards around a link stand in rings, so a link with many of them has room for each. */
const FIRST_RING = 10;
const NEXT_RING = 125;

function ringOut(at: number): number {
  let ring = 0;
  for (let left = at, holds = FIRST_RING; left >= holds; ring++) {
    left -= holds;
    holds += 6;
  }
  return ring && ring * NEXT_RING + 30;
}

export function layoutInput(graph: WebGraph, stage: { w: number; h: number }, phone: boolean): LayoutInput {
  return {
    nodes: boxesOf(graph, phone),
    lines: graph.links.flatMap((link) =>
      link.cards.map((id, i) => ({
        hub: hubKey(link.id),
        card: cardKey(id),
        length: radiusOf(graph.cards.get(id)!) + (link.kind === "combo" || link.suggested ? 74 : 52) + ringOut(i),
      }))
    ),
    stage,
    tall: phone,
  };
}

/** Where "one of three" stands on a picked link, by slot id. */
export type Ring = { spots: Spots; forks: { slot: string; x: number; y: number; count: number }[] };

/** A picked card or link gets its own tidy ring, however big the web is. */
export function ringOf(graph: WebGraph, focus: WebFocus, phone: boolean): Ring | null {
  if (!focus) return null;
  const sx = phone ? 1.2 : 1.22;
  const sy = phone && focus.link ? 1.12 : 0.92;
  const spots: Spots = {};
  const forks: Ring["forks"] = [];
  type Part = { cards: string[]; slot?: string; hub?: WebLink };
  let parts: Part[];
  const own = focus.link ? [] : linksOf(graph, focus.card!);
  const only = focus.link ? graph.links.find((link) => link.id === focus.link) : own.length === 1 ? own[0] : undefined;
  if (only) {
    spots[hubKey(only.id)] = { x: 0, y: 0 };
    const seen = new Set<string>();
    parts = only.slots.map((slot) => ({
      cards: slot.cards.filter((id) => !seen.has(id) && seen.add(id)),
      slot: slot.cards.length > 1 ? slot.id : undefined,
    }));
  } else {
    if (!focus.card || !own.length) return null;
    const middle = focus.card;
    spots[cardKey(middle)] = { x: 0, y: 0 };
    const seen = new Set([middle]);
    parts = own.map((link) => ({
      hub: link,
      cards: link.slots.filter((slot) => !slot.cards.includes(middle)).flatMap((slot) => slot.cards).filter((id) => !seen.has(id) && seen.add(id)),
    }));
  }
  const weights = parts.map((part) => Math.max(1.35, part.cards.length + (part.slot ? 0.7 : 0.35)));
  const all = weights.reduce((a, b) => a + b, 0);
  const least = only ? (phone ? 170 : 210) : phone ? 190 : 275;
  // Many cards stand three deep, or the ring gets too wide to read.
  const deep = all > 20;
  const R = Math.max(least, (all * (phone ? 74 : 122)) / (Math.PI * (deep ? 3.4 : 2)));
  let from = -Math.PI / 2 - (weights[0] / all) * Math.PI;
  let before = 0;
  parts.forEach((part, i) => {
    const span = (weights[i] / all) * Math.PI * 2;
    const middle = from + span / 2;
    const at = (angle: number, reach: number) => ({ x: Math.cos(angle) * reach * sx, y: Math.sin(angle) * reach * sy });
    if (part.hub) spots[hubKey(part.hub.id)] = at(middle, R * 0.55);
    if (part.slot) forks.push({ slot: part.slot, count: part.cards.length, ...at(middle, R * (phone ? 0.37 : 0.5)) });
    part.cards.forEach((id, j) => {
      const angle = part.cards.length === 1 ? middle : from + (span * (j + 0.5)) / part.cards.length;
      spots[cardKey(id)] = at(angle, R * (deep ? 1 + ((before + j) % 3) * 0.36 : !part.slot && part.cards.length > 1 && j % 2 ? 1.13 : 1));
    });
    from += span;
    before += part.cards.length;
  });
  return { spots, forks };
}
