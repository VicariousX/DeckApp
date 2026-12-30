import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { fetchNamedCard } from "../../lib/scryfallApi";
import {
  averageColor,
  CARD_H,
  CARD_W,
  newElement,
  type ColorSource,
  type OverlayElement,
  type OverlayElementType,
  type OverlayTemplate,
} from "../../lib/overlayTemplates";
import { isStarter, starterTemplates } from "../../lib/starterTemplates";
import { fieldsFromCard } from "../../lib/proxyCard";
import { backingForAll, backingOf, textColorForAll, withBacking } from "../../lib/proxyDesign";
import { loadArt } from "../../lib/proxyImages";
import type { ProxyDesign } from "../../lib/proxyRender";
import { isBackingStyle, type BackingStyle } from "../../lib/textBacking";
import { Button } from "../Button";
import { ConfirmDialog } from "../ConfirmDialog";
import { ErrorNotice } from "../ErrorNotice";
import { BackingSwatch } from "./BackingSwatch";
import { ProxyCanvas } from "./ProxyCanvas";
import { Segments } from "./Segments";
import styles from "./Proxy.module.css";

const PARTS: Record<OverlayElementType, string> = {
  name: "Name",
  mana: "Mana cost",
  typeLine: "Type line",
  rules: "Rules text",
  pt: "Power / toughness",
  flavor: "Flavor text",
  artist: "Artist",
  setSymbol: "Set code",
  collector: "Collector number",
  watermark: "Watermark",
  customText: "Own text",
  panel: "Panel",
  frameImage: "Frame image",
};
const BACKINGS: ["none" | "panel" | BackingStyle, string][] = [
  ["none", "None"],
  ["panel", "Panel"],
  ["stroke", "Paint"],
  ["ink", "Ink wash"],
  ["torn", "Torn paper"],
  ["glow", "Soft shade"],
  ["band", "Full band"],
];
const FONTS = [
  ["serif", "Serif"],
  ["Georgia, serif", "Georgia"],
  ["'Palatino Linotype', Palatino, serif", "Palatino"],
  ["sans-serif", "Sans"],
  ["monospace", "Mono"],
] as const;
const SAMPLES = [
  ["short", "Short text", "Beast Whisperer"],
  ["long", "Long text", "Questing Beast"],
  ["walker", "Planeswalker", "Jace, the Mind Sculptor"],
] as const;
const SAMPLE_ART = "/highlights/sample-clouds.png";
const BLANK = { name: "Card name", mana: "{2}{G}{G}", typeLine: "Creature — Elf Druid", rules: "Rules text goes here.", pt: "2/3" };

function label(el: OverlayElement): string {
  return el.type === "customText" && el.customText ? `“${el.customText}”` : PARTS[el.type];
}

/** Edits of the same kind close together, such as dragging, undo as one. */
type Step = { key: string; at: number };
const step = (key: string): Step => ({ key, at: Date.now() });
const continues = (last: Step, key: string) => last.key === key && Date.now() - last.at < 900;

/** Pulls an edge onto the middle, the margins or another part's edge when it is close. */
function snap(value: number, targets: number[]): number {
  const near = targets.reduce((best, t) => (Math.abs(t - value) < Math.abs(best - value) ? t : best), Infinity);
  return Math.abs(near - value) <= 6 ? near : value;
}

export function TemplateEditor({
  templates,
  startId,
  on,
  backLabel,
  onSave,
  onDelete,
  onSaved,
  onClose,
}: {
  templates: OverlayTemplate[];
  startId: string;
  /** The card being made, to edit the template on. Without one a sample card is shown. */
  on: ProxyDesign | null;
  backLabel: string;
  onSave: (template: OverlayTemplate) => Promise<string | null>;
  onDelete: (id: string) => Promise<string | null>;
  onSaved?: (id: string) => void;
  onClose: () => void;
}) {
  const first = templates.find((t) => t.id === startId) ?? templates[0];
  const [id, setId] = useState(first.id);
  const [name, setName] = useState(first.name);
  const [elements, setElements] = useState(first.elements);
  const [selected, setSelected] = useState<string | null>(null);
  const [past, setPast] = useState<OverlayElement[][]>([]);
  const [dirty, setDirty] = useState(false);
  const lastStep = useRef({ key: "", at: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState("");
  /** What to do once unsaved changes are let go, or the template is deleted. */
  const [asking, setAsking] = useState<null | { kind: "leave"; then: () => void } | { kind: "delete" }>(null);
  const [sample, setSample] = useState<string>(on ? "card" : "short");
  const [sampleFields, setSampleFields] = useState<ProxyDesign["fields"]>(BLANK);
  const [clouds, setClouds] = useState<HTMLImageElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ mode: "move" | "size"; x: number; y: number; el: OverlayElement } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadArt(SAMPLE_ART).then((img) => !cancelled && setClouds(img), () => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const pick = SAMPLES.find(([key]) => key === sample);
    if (!pick) return;
    let cancelled = false;
    void fetchNamedCard(pick[2]).then(({ card }) => {
      if (card && !cancelled) setSampleFields(fieldsFromCard(card));
    });
    return () => {
      cancelled = true;
    };
  }, [sample]);

  const design = useMemo<ProxyDesign>(() => {
    const template = { id, name, elements, updatedAt: "" };
    const base = on ?? { art: clouds, offset: { x: 0, y: 0 }, scale: 1, artColor: clouds ? averageColor(clouds) : "#5a5a5a" };
    return { ...base, template, fields: sample === "card" && on ? on.fields : sampleFields };
  }, [on, clouds, id, name, elements, sample, sampleFields]);

  const sel = elements.find((el) => el.id === selected) ?? null;
  const ordered = [...elements].sort((a, b) => b.zIndex - a.zIndex);

  function change(key: string, next: (all: OverlayElement[]) => OverlayElement[]) {
    if (!continues(lastStep.current, key)) setPast((all) => [...all.slice(-49), elements]);
    lastStep.current = step(key);
    setElements(next);
    setDirty(true);
    setSaved("");
  }

  function edit(patch: Partial<OverlayElement>) {
    if (!selected) return;
    change(`${selected}:${Object.keys(patch).join()}`, (all) => all.map((el) => (el.id === selected ? { ...el, ...patch } : el)));
  }

  function undo() {
    const last = past[past.length - 1];
    if (!last) return;
    lastStep.current = { key: "", at: 0 };
    setPast((all) => all.slice(0, -1));
    setElements(last);
  }

  function open(template: OverlayTemplate) {
    setId(template.id);
    setName(template.name);
    setElements(template.elements);
    setSelected(null);
    setPast([]);
    setDirty(false);
    setSaved("");
  }

  function guarded(then: () => void) {
    if (dirty) setAsking({ kind: "leave", then });
    else then();
  }

  async function save(asNew: boolean) {
    const plain = name.trim() || "Untitled";
    const taken = templates.some((t) => t.name === plain && (asNew || t.id !== id));
    const template: OverlayTemplate = {
      id: asNew ? crypto.randomUUID().slice(0, 8) : id,
      name: asNew && taken ? `${plain} copy` : plain,
      elements,
      updatedAt: new Date().toISOString(),
    };
    setBusy(true);
    const failed = await onSave(template);
    setBusy(false);
    if (failed) {
      setError(`The template was not saved. ${failed}`);
      return;
    }
    setError(null);
    setId(template.id);
    setName(template.name);
    setDirty(false);
    setSaved(`${template.name} saved.`);
    onSaved?.(template.id);
  }

  async function remove() {
    setAsking(null);
    const failed = await onDelete(id);
    if (failed) {
      setError(`The template was not ${isStarter(id) ? "put back" : "deleted"}. ${failed}`);
      return;
    }
    const next = starterTemplates().find((t) => t.id === id) ?? templates.find((t) => t.id !== id);
    if (next) open(next);
    else onClose();
  }

  function add(type: OverlayElementType) {
    const top = Math.max(0, ...elements.map((el) => el.zIndex));
    const under = Math.min(0, ...elements.map((el) => el.zIndex)) - 1;
    const el = newElement(type, type === "panel" ? under : top + 1);
    change("add", (all) => [...all, type === "panel" ? { ...el, height: 200, backgroundOpacity: 0.6, cornerRadius: 12 } : el]);
    setSelected(el.id);
  }

  function removePart() {
    change("remove", (all) => all.filter((el) => el.id !== selected));
    setSelected(null);
  }

  function reorder(dir: 1 | -1) {
    if (!sel) return;
    const order = [...elements].sort((a, b) => a.zIndex - b.zIndex).map((el) => el.id);
    const at = order.indexOf(sel.id);
    const to = at + dir;
    if (to < 0 || to >= order.length) return;
    [order[at], order[to]] = [order[to], order[at]];
    change("order", (all) => all.map((el) => ({ ...el, zIndex: order.indexOf(el.id) })));
  }

  function grab(e: PointerEvent, el: OverlayElement, mode: "move" | "size") {
    e.stopPropagation();
    setSelected(el.id);
    drag.current = { mode, x: e.clientX, y: e.clientY, el };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function dragTo(e: PointerEvent) {
    const from = drag.current;
    if (!from || !box.current) return;
    const ratio = CARD_W / box.current.getBoundingClientRect().width;
    const dx = (e.clientX - from.x) * ratio;
    const dy = (e.clientY - from.y) * ratio;
    if (Math.hypot(dx, dy) < 2) return;
    const { el, mode } = from;
    const free = e.altKey;
    const others = elements.filter((o) => o.id !== el.id);
    const xs = [30, CARD_W / 2, CARD_W - 30, ...others.flatMap((o) => [o.x, o.x + o.width])];
    const ys = [30, CARD_H / 2, CARD_H - 30, ...others.flatMap((o) => [o.y, o.y + o.height])];
    const patch: Partial<OverlayElement> = {};
    if (mode === "move") {
      let x = el.x + dx;
      let y = el.y + dy;
      if (!free) {
        const left = snap(x, xs);
        const middle = snap(x + el.width / 2, [CARD_W / 2]) - el.width / 2;
        x = left !== x ? left : middle !== x ? middle : snap(x + el.width, xs) - el.width;
        const upper = snap(y, ys);
        y = upper !== y ? upper : snap(y + el.height, ys) - el.height;
      }
      patch.x = Math.round(Math.max(20 - el.width, Math.min(CARD_W - 20, x)));
      patch.y = Math.round(Math.max(20 - el.height, Math.min(CARD_H - 20, y)));
    } else {
      const right = el.x + Math.max(40, el.width + dx);
      const bottom = el.y + Math.max(24, el.height + dy);
      patch.width = Math.round((free ? right : snap(right, xs)) - el.x);
      patch.height = Math.round((free ? bottom : snap(bottom, ys)) - el.y);
    }
    change(`drag:${el.id}`, (all) => all.map((o) => (o.id === el.id ? { ...o, ...patch } : o)));
  }

  function drop() {
    drag.current = null;
    lastStep.current = { key: "", at: 0 };
  }

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const backing = sel ? backingOf(sel) : "none";
  const isText = sel && !["mana", "panel", "frameImage"].includes(sel.type);
  const older = backing !== "none" && backing !== "panel" && !isBackingStyle(backing);
  // A template that came with the app can't be deleted, only put back to how it came.
  const starter = isStarter(id);
  const changedStarter = starter && !!templates.find((t) => t.id === id)?.updatedAt;

  return (
    <div>
      <div className={styles.bar}>
        <Button kind="action" onClick={() => guarded(onClose)}>{backLabel}</Button>
        <select
          className={`${styles.input} ${styles.barInput}`}
          aria-label="Template"
          value={id}
          onChange={(e) => {
            const next = templates.find((t) => t.id === e.target.value);
            if (next) guarded(() => open(next));
          }}
        >
          {!templates.some((t) => t.id === id) && <option value={id}>{name}</option>}
          {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <p className={styles.note} role="status">{dirty ? "Unsaved changes" : saved}</p>
        <span className={styles.grow} />
        <Button kind="action" disabled={!past.length} onClick={undo}>Undo</Button>
        <Button kind="action" disabled={busy} onClick={() => void save(true)}>Save as new</Button>
        <Button kind="main" disabled={busy || !dirty} onClick={() => void save(false)}>{busy ? "Saving…" : "Save"}</Button>
      </div>
      <ErrorNotice message={error} onDismiss={() => setError(null)} />

      <div className={styles.templateEditor}>
        <div className={styles.column}>
          <section className={styles.panel}>
            <h2>Parts</h2>
            <div className={styles.partList}>
              {ordered.map((el) => (
                <Button key={el.id} kind="choice" aria-pressed={el.id === selected} onClick={() => setSelected(el.id)}>{label(el)}</Button>
              ))}
              <select className={styles.input} aria-label="Add a part" value="" onChange={(e) => e.target.value && add(e.target.value as OverlayElementType)}>
                <option value="">Add a part…</option>
                {(Object.keys(PARTS) as OverlayElementType[]).map((type) => <option key={type} value={type}>{PARTS[type]}</option>)}
              </select>
            </div>
          </section>
          <section className={styles.panel}>
            <h2>Template name</h2>
            <input className={styles.input} aria-label="Template name" value={name} onChange={(e) => { setName(e.target.value); setDirty(true); }} />
            {(!starter || changedStarter) && (
              <Button kind="action" className="is-danger" style={{ marginTop: "0.6rem" }} onClick={() => setAsking({ kind: "delete" })}>{starter ? "Put back the original" : "Delete template"}</Button>
            )}
          </section>
        </div>

        <div className={styles.stage}>
          <div className={styles.canvasBox} ref={box} onPointerDown={() => setSelected(null)}>
            <ProxyCanvas design={design} aria-label="The template on a card" />
            {[...elements].sort((a, b) => a.zIndex - b.zIndex).map((el) => (
              <div
                key={el.id}
                role="button"
                tabIndex={0}
                aria-label={label(el)}
                aria-pressed={el.id === selected}
                className={`${styles.part} ${el.id === selected ? styles.partOn : ""}`}
                style={{
                  left: `${(el.x / CARD_W) * 100}%`,
                  top: `${(el.y / CARD_H) * 100}%`,
                  width: `${(el.width / CARD_W) * 100}%`,
                  height: `${(el.height / CARD_H) * 100}%`,
                }}
                onPointerDown={(e) => grab(e, el, "move")}
                onPointerMove={dragTo}
                onPointerUp={drop}
                onPointerCancel={drop}
                onFocus={() => setSelected(el.id)}
                onKeyDown={(e) => {
                  const by = e.shiftKey ? 10 : 1;
                  const move = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[e.key];
                  if (move) {
                    e.preventDefault();
                    edit({ x: el.x + move[0], y: el.y + move[1] });
                  } else if (e.key === "Delete" || e.key === "Backspace") {
                    e.preventDefault();
                    removePart();
                  }
                }}
              >
                {el.id === selected && (
                  <span className={styles.grip} onPointerDown={(e) => grab(e, el, "size")} onPointerMove={(e) => { e.stopPropagation(); dragTo(e); }} onPointerUp={drop} />
                )}
              </div>
            ))}
          </div>
          <Segments
            label="Try it on"
            value={sample}
            options={[...(on ? [["card", "This card"] as const] : []), ...SAMPLES.map(([key, text]) => [key as string, text] as const)]}
            onChange={setSample}
          />
          <p className={styles.note} style={{ textAlign: "center" }}>Drag a part to move it, or its corner to resize it. Hold Alt to place it freely.</p>
        </div>

        <div className={styles.column}>
          {!sel ? (
            <section className={styles.panel}>
              <p className={styles.note}>Click a part of the card to change how it looks.</p>
            </section>
          ) : (
            <>
              {(sel.type === "customText" || sel.type === "frameImage") && (
                <section className={styles.panel}>
                  <h2>{sel.type === "customText" ? "Your text" : "Image link"}</h2>
                  <input className={styles.input} aria-label={PARTS[sel.type]} value={sel.customText ?? ""} onChange={(e) => edit({ customText: e.target.value })} />
                </section>
              )}
              {sel.type !== "frameImage" && (
                <section className={styles.panel}>
                  <h2>{sel.type === "panel" ? "Panel" : `Behind the ${PARTS[sel.type].toLowerCase()}`}</h2>
                  {sel.type !== "panel" && (
                    <div className={styles.swatches}>
                      {BACKINGS.slice(0, sel.type === "mana" ? 2 : undefined).map(([kind, text]) => (
                        <Button key={kind} kind="choice" className={styles.thumb} aria-pressed={backing === kind} onClick={() => backing !== kind && edit(withBacking(sel, kind))}>
                          <BackingSwatch kind={kind} />
                          {text}
                        </Button>
                      ))}
                    </div>
                  )}
                  {older && (
                    <p className={styles.note} style={{ marginBottom: "0.9rem" }}>
                      {backing === "paint" ? "This is the earlier paint, tuned by hand. Choose Paint for one that lines up by itself." : "This template uses an earlier style. Choose one above to replace it."}
                    </p>
                  )}
                  <div className={styles.fields}>
                    {(sel.type === "panel" || backing === "panel") && [
                      <ColorRow key="Color" text="Color" source={sel.backgroundSource} value={sel.background} onChange={(backgroundSource, background) => edit({ backgroundSource, background })} />,
                      <Range key="Strength" text="Strength" value={sel.backgroundOpacity} min={0} max={1} step={0.02} onChange={(backgroundOpacity) => edit({ backgroundOpacity })} />,
                      <Range key="Corners" text="Corners" value={sel.cornerRadius} min={0} max={60} step={1} onChange={(cornerRadius) => edit({ cornerRadius })} />,
                      <Range key="Border" text="Border" value={sel.borderWidth} min={0} max={12} step={1} onChange={(borderWidth) => edit({ borderWidth, borderOpacity: borderWidth && !sel.borderOpacity ? 1 : sel.borderOpacity })} />,
                      ...(sel.borderWidth > 0
                        ? [<ColorRow key="Border color" text="Border color" source={sel.borderSource} value={sel.borderColor} onChange={(borderSource, borderColor) => edit({ borderSource, borderColor })} />]
                        : []),
                    ]}
                    {sel.type !== "panel" && backing !== "none" && backing !== "panel" && [
                      <ColorRow key="Color" text="Color" source={sel.highlightColorSource} value={sel.highlightColor} onChange={(highlightColorSource, highlightColor) => edit({ highlightColorSource, highlightColor })} />,
                      <Range key="Strength" text="Strength" value={sel.highlightOpacity} min={0} max={1} step={0.02} onChange={(highlightOpacity) => edit({ highlightOpacity })} />,
                      backing !== "band" && <Range key="Width" text="Width" value={sel.highlightSpread} min={0} max={older ? 200 : 100} step={1} onChange={(highlightSpread) => edit({ highlightSpread })} />,
                      <Range key="Height" text="Height" value={sel.highlightSpreadY} min={0} max={older ? 200 : 100} step={1} onChange={(highlightSpreadY) => edit({ highlightSpreadY })} />,
                    ]}
                  </div>
                  {isText && (
                    <Button kind="action" style={{ marginTop: "0.9rem", width: "100%" }} onClick={() => change("all", (all) => backingForAll(all, sel))}>
                      Apply to all text backs
                    </Button>
                  )}
                </section>
              )}
              {(isText || sel.type === "mana") && (
                <section className={styles.panel}>
                  <h2>{isText ? "Text" : "Symbols"}</h2>
                  <div className={styles.fields}>
                    <Range text="Size" value={sel.fontSize} min={10} max={90} step={1} onChange={(fontSize) => edit({ fontSize })} />
                    <span>Align</span>
                    <Segments label="Align" value={sel.textAlign} options={[["left", "Left"], ["center", "Center"], ["right", "Right"]]} onChange={(textAlign) => edit({ textAlign })} />
                    {isText && (
                      <>
                        <label style={{ display: "contents" }}>
                          <span>Font</span>
                          <select className={styles.input} value={sel.fontFamily} onChange={(e) => edit({ fontFamily: e.target.value })}>
                            {FONTS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                          </select>
                        </label>
                        <span>Style</span>
                        <span className={styles.wrap}>
                          <Button kind="choice" aria-pressed={isBold(sel)} onClick={() => edit({ fontWeight: isBold(sel) ? "normal" : "bold" })}>Bold</Button>
                          <Button kind="choice" aria-pressed={sel.fontStyle === "italic"} onClick={() => edit({ fontStyle: sel.fontStyle === "italic" ? "normal" : "italic" })}>Italic</Button>
                          <Button kind="choice" aria-pressed={sel.fitText} onClick={() => edit({ fitText: !sel.fitText })}>Shrink to fit</Button>
                        </span>
                        <ColorRow text="Color" source={sel.colorSource} value={sel.color} onChange={(colorSource, value) => edit({ colorSource, color: value })} />
                        <Range text="Outline" value={sel.textOutline ? sel.textOutlineWidth : 0} min={0} max={10} step={1} onChange={(textOutlineWidth) => edit({ textOutlineWidth, textOutline: sel.textOutline || "#000000" })} />
                      </>
                    )}
                  </div>
                  {isText && (
                    <Button kind="action" style={{ marginTop: "0.9rem", width: "100%" }} onClick={() => change("all", (all) => textColorForAll(all, sel))}>
                      Apply color and outline to all text
                    </Button>
                  )}
                </section>
              )}
              <details className={`${styles.panel} ${styles.more}`} style={{ margin: 0 }}>
                <summary>Fine-tune</summary>
                <div className={styles.fields} style={{ margin: "0.6rem 0" }}>
                  <NumberRow text="Left" value={sel.x} onChange={(x) => edit({ x })} />
                  <NumberRow text="Top" value={sel.y} onChange={(y) => edit({ y })} />
                  <NumberRow text="Width" value={sel.width} onChange={(width) => edit({ width })} />
                  <NumberRow text="Height" value={sel.height} onChange={(height) => edit({ height })} />
                  {isText && (
                    <>
                      <NumberRow text="Padding" value={sel.padding} onChange={(padding) => edit({ padding })} />
                      <span>Upright</span>
                      <Segments label="Upright" value={sel.verticalAlign} options={[["top", "Top"], ["middle", "Middle"], ["bottom", "Bottom"]]} onChange={(verticalAlign) => edit({ verticalAlign })} />
                      <Range text="Line gap" value={sel.lineHeight} min={0.9} max={2} step={0.05} onChange={(lineHeight) => edit({ lineHeight })} />
                      <NumberRow text="Letter gap" value={sel.letterSpacing} onChange={(letterSpacing) => edit({ letterSpacing })} />
                      <NumberRow text="Most lines" value={sel.maxLines} onChange={(maxLines) => edit({ maxLines })} />
                      <span>Box</span>
                      <span className={styles.wrap}>
                        <Button kind="choice" aria-pressed={sel.autoGrow} onClick={() => edit({ autoGrow: !sel.autoGrow })}>Grows with text</Button>
                        <Button kind="choice" aria-pressed={sel.fitWidth} onClick={() => edit({ fitWidth: !sel.fitWidth })}>Hugs text</Button>
                      </span>
                      <span>Shadow</span>
                      <Segments label="Shadow" value={sel.textShadow ? "on" : "off"} options={[["off", "Off"], ["on", "On"]]} onChange={(v) => edit({ textShadow: v === "on" ? "#000000" : "" })} />
                      {backing !== "none" && backing !== "panel" && (
                        <>
                          <NumberRow text="Shift right" value={sel.highlightOffsetX} onChange={(highlightOffsetX) => edit({ highlightOffsetX })} />
                          <NumberRow text="Shift down" value={sel.highlightOffsetY} onChange={(highlightOffsetY) => edit({ highlightOffsetY })} />
                          <Range text="Stretch" value={sel.highlightScaleX} min={0.25} max={4} step={0.05} onChange={(highlightScaleX) => edit({ highlightScaleX })} />
                          <Range text="Stretch up" value={sel.highlightScaleY} min={0.25} max={4} step={0.05} onChange={(highlightScaleY) => edit({ highlightScaleY })} />
                          <span>Strokes</span>
                          <Segments label="Strokes" value={sel.highlightMode} options={[["line", "One a line"], ["block", "One for all"]]} onChange={(highlightMode) => edit({ highlightMode })} />
                        </>
                      )}
                    </>
                  )}
                </div>
                <div className={styles.wrap}>
                  <Button kind="action" onClick={() => reorder(1)}>Bring forward</Button>
                  <Button kind="action" onClick={() => reorder(-1)}>Send back</Button>
                  <Button kind="action" className="is-danger" onClick={removePart}>Remove part</Button>
                </div>
              </details>
            </>
          )}
        </div>
      </div>

      {asking?.kind === "leave" && (
        <ConfirmDialog
          title="Leave without saving?"
          message={`Your changes to ${name || "this template"} will be lost.`}
          confirmLabel="Leave"
          cancelLabel="Keep editing"
          onConfirm={() => { asking.then(); setAsking(null); }}
          onCancel={() => setAsking(null)}
        />
      )}
      {asking?.kind === "delete" && (
        <ConfirmDialog
          title={starter ? "Put back the original?" : `Delete ${name}?`}
          message={`${starter ? "Your saved changes to this template will be lost. " : ""}Cards already made with it stay as they are. This can't be undone.`}
          confirmLabel={starter ? "Put it back" : "Delete"}
          onConfirm={() => void remove()}
          onCancel={() => setAsking(null)}
        />
      )}
    </div>
  );
}

function Range({ text, onChange, ...input }: { text: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  return (
    <label style={{ display: "contents" }}>
      <span>{text}</span>
      <input type="range" {...input} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function NumberRow({ text, value, onChange }: { text: string; value: number; onChange: (value: number) => void }) {
  return (
    <label style={{ display: "contents" }}>
      <span>{text}</span>
      <input className={styles.input} type="number" value={Math.round(value)} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function ColorRow({ text, source, value, onChange }: { text: string; source: ColorSource; value: string; onChange: (source: ColorSource, value: string) => void }) {
  return (
    <div style={{ display: "contents" }}>
      <span>{text}</span>
      <span className={styles.wrap}>
        <select className={styles.input} style={{ flex: 1, width: "auto" }} aria-label={text} value={source} onChange={(e) => onChange(e.target.value as ColorSource, value)}>
          <option value="custom">Picked</option>
          <option value="art">From the art</option>
          <option value="invert">Opposite of the art</option>
        </select>
        {source === "custom" && <input type="color" aria-label={`${text}, picked`} value={hex(value)} onChange={(e) => onChange(source, e.target.value)} />}
      </span>
    </div>
  );
}

function isBold(el: OverlayElement): boolean {
  return el.fontWeight === "bold" || el.fontWeight === "700";
}

function hex(color: string): string {
  if (/^#[0-9a-f]{6}$/i.test(color)) return color;
  const parts = color.match(/\d+/g)?.slice(0, 3);
  return parts?.length === 3 ? `#${parts.map((n) => Number(n).toString(16).padStart(2, "0")).join("")}` : "#000000";
}
