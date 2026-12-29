import { useEffect, useRef, useState } from "react";
import { useArtPreferences } from "../auth/ArtPreferencesProvider";
import { artOnly, panFrame, readFrame, startFrame, tidyFrame, writeFrame, type ArtFrame } from "../lib/artFrame";
import type { DeckCard } from "../types/deck";
import styles from "./CommanderArt.module.css";

type Draft = Record<string, ArtFrame | null>;

type PaneProps = {
  src: string;
  frame: ArtFrame | null;
  editing: boolean;
  active: boolean;
  name: string;
  onActive: () => void;
  /** `from` is where the picture sits before its first move. */
  onFrame: (change: (current: ArtFrame) => ArtFrame, from: ArtFrame) => void;
};

function Pane({ src, frame, editing, active, name, onActive, onFrame }: PaneProps) {
  const box = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const [size, setSize] = useState<{ src: string; width: number; height: number } | null>(null);
  const [failed, setFailed] = useState("");
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const shown = frame ?? (size?.src === src ? startFrame(size.width, size.height) : startFrame(4, 3));

  const change = useRef<(edit: (current: ArtFrame) => ArtFrame) => void>(() => {});
  useEffect(() => {
    change.current = (edit) => onFrame(edit, shown);
  });

  function pan(dx: number, dy: number) {
    const el = box.current;
    const pic = img.current;
    if (!el || !pic?.naturalWidth) return;
    change.current((now) =>
      panFrame(now, dx, dy, { width: el.clientWidth, height: el.clientHeight }, { width: pic.naturalWidth, height: pic.naturalHeight })
    );
  }

  // React's own wheel listener can't hold the page still.
  useEffect(() => {
    const el = box.current;
    if (!el || !editing) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      onActive();
      change.current((now) => tidyFrame({ ...now, zoom: now.zoom * Math.exp(-e.deltaY / 600) }));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  if (failed === src) return null;
  return (
    <div
      ref={box}
      className={`${styles.pane}${editing && active ? ` ${styles.active}` : ""}`}
      role={editing ? "img" : undefined}
      aria-label={editing ? `${name} art` : undefined}
      onPointerDown={(e) => {
        if (!editing || e.button > 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        onActive();
      }}
      onPointerMove={(e) => {
        const last = fingers.current.get(e.pointerId);
        if (!editing || !last) return;
        const next = { x: e.clientX, y: e.clientY };
        const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
        fingers.current.set(e.pointerId, next);
        if (other) {
          const gap = (p: { x: number; y: number }) => Math.max(1, Math.hypot(p.x - other.x, p.y - other.y));
          const ratio = gap(next) / gap(last);
          change.current((now) => tidyFrame({ ...now, zoom: now.zoom * ratio }));
        } else {
          pan(next.x - last.x, next.y - last.y);
        }
      }}
      onPointerUp={(e) => fingers.current.delete(e.pointerId)}
      onPointerCancel={(e) => fingers.current.delete(e.pointerId)}
    >
      <img
        ref={img}
        src={src}
        alt=""
        draggable={false}
        style={{
          objectPosition: `${shown.x}% ${shown.y}%`,
          transform: shown.zoom > 1 ? `scale(${shown.zoom})` : undefined,
          transformOrigin: `${shown.x}% ${shown.y}%`,
        }}
        onLoad={(e) => setSize({ src, width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
        onError={() => setFailed(src)}
      />
    </div>
  );
}

type Props = {
  cards: DeckCard[];
  look: "header" | "banner";
  /** The picture shown on the card itself, so both always match. */
  imageFor: (card: DeckCard) => string | undefined;
  editing: boolean;
  onDone: () => void;
};

/** Commander art across the back of a header or banner. Partners share the width. */
export function CommanderArt({ cards, look, imageFor, editing, onDone }: Props) {
  const { artByOracleId, saveArtNotes } = useArtPreferences();
  const [draft, setDraft] = useState<Draft>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const panes = cards.slice(0, 2).flatMap((card) => {
    const image = imageFor(card);
    if (!image) return [];
    const src = artOnly(image);
    const saved = readFrame(artByOracleId.get(card.oracle_id.toLowerCase())?.notes, src);
    return [{ card, src, frame: card.id in draft ? draft[card.id] : saved }];
  });
  const active = panes.find((pane) => pane.card.id === activeId) ?? panes[0];

  const setFrame = (id: string, change: (current: ArtFrame) => ArtFrame, from: ArtFrame) =>
    setDraft((prev) => ({ ...prev, [id]: change(prev[id] ?? from) }));

  function close() {
    setDraft({});
    setProblem(null);
    onDone();
  }

  async function save() {
    setSaving(true);
    const results = await Promise.all(
      panes
        .filter((pane) => pane.card.id in draft)
        .map((pane) => saveArtNotes(pane.card.oracle_id, writeFrame(pane.src, draft[pane.card.id])))
    );
    setSaving(false);
    const failed = results.find((result) => result.error);
    if (failed) setProblem("Not saved. Try again.");
    else close();
  }

  const root = useRef<HTMLDivElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  /** Arrow keys and buttons act on the picture last touched. */
  function nudge(dx: number, dy: number, zoom = 1) {
    if (!active) return;
    const el = root.current?.children[panes.indexOf(active)];
    const pic = el?.querySelector("img");
    if (!el || !pic?.naturalWidth) return;
    const box = { width: el.clientWidth, height: el.clientHeight };
    const picture = { width: pic.naturalWidth, height: pic.naturalHeight };
    setFrame(
      active.card.id,
      (now) => (zoom !== 1 ? tidyFrame({ ...now, zoom: now.zoom * zoom }) : panFrame(now, dx, dy, box, picture)),
      active.frame ?? startFrame(picture.width, picture.height)
    );
  }

  const onKey = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    onKey.current = (e) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=true], [role=dialog]") || e.ctrlKey || e.metaKey || e.altKey) return;
      const step = e.shiftKey ? 24 : 6;
      const act = {
        ArrowLeft: () => nudge(-step, 0),
        ArrowRight: () => nudge(step, 0),
        ArrowUp: () => nudge(0, -step),
        ArrowDown: () => nudge(0, step),
        "+": () => nudge(0, 0, 1.1),
        "=": () => nudge(0, 0, 1.1),
        "-": () => nudge(0, 0, 1 / 1.1),
        Escape: close,
      }[e.key];
      if (!act) return;
      e.preventDefault();
      act();
    };
  });
  useEffect(() => {
    if (!editing) return;
    tools.current?.focus();
    const listen = (e: KeyboardEvent) => onKey.current(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, [editing]);

  if (!panes.length) return null;
  return (
    <>
      <div
        ref={root}
        data-art-layer=""
        data-editing={editing ? "" : undefined}
        className={`${styles.art} ${look === "header" ? styles.headerArt : styles.bannerArt}${editing ? ` ${styles.editing}` : ""}`}
        aria-hidden={editing ? undefined : true}
      >
        {panes.map((pane) => (
          <Pane
            key={pane.card.id}
            src={pane.src}
            frame={pane.frame}
            editing={editing}
            active={panes.length > 1 && pane === active}
            name={pane.card.name}
            onActive={() => setActiveId(pane.card.id)}
            onFrame={(change, from) => setFrame(pane.card.id, change, from)}
          />
        ))}
      </div>
      {editing && (
        <div
          ref={tools}
          tabIndex={-1}
          data-art-layer=""
          className={styles.tools}
          role="group"
          aria-label="Position the commander art. Drag it or use the arrow keys, and plus or minus to zoom."
        >
          <span className={`${styles.hint}${problem ? "" : ` ${styles.tip}`}`} role="status">{problem ?? "Drag or use the arrow keys"}</span>
          <div className="btn-group">
            <button type="button" className="btn-icon" aria-label="Zoom out" disabled={active?.frame?.zoom === 1} onClick={() => nudge(0, 0, 1 / 1.15)}>−</button>
            <button type="button" className="btn-icon" aria-label="Zoom in" onClick={() => nudge(0, 0, 1.15)}>+</button>
            <button type="button" className="btn-action" onClick={() => active && setDraft((prev) => ({ ...prev, [active.card.id]: null }))}>Reset</button>
            <button type="button" className="btn-action" onClick={close}>Cancel</button>
            <button type="button" className="btn-main" disabled={saving} onClick={() => void save()}>{saving ? "Saving" : "Done"}</button>
          </div>
        </div>
      )}
    </>
  );
}
