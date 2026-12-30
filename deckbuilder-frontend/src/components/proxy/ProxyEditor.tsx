import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { fetchNamedCard } from "../../lib/scryfallApi";
import { isDrivePickerConfigured, pickDriveImage } from "../../lib/googleDrivePicker";
import { CARD_H, CARD_W, elementHasContent, type OverlayTemplate, type ProxyFields } from "../../lib/overlayTemplates";
import { fieldsFromCard, hasBackFace } from "../../lib/proxyCard";
import { fillEdges, keepPicture, type ArtVersion } from "../../lib/artGeneration";
import { artBox, hasEmptyEdges, roomForWords } from "../../lib/artPlacement";
import { emptyDraft, toDesign, withArt, type SideDraft } from "../../lib/proxyDesign";
import { downloadBlob, fitForUpload, imageFromClipboard, loadArt, loadLinkedArt, ownArtUrl, uploadProxyImage } from "../../lib/proxyImages";
import { proxyBlob } from "../../lib/proxyRender";
import { loadProxyDesign, saveProxyDesign, upsertProxyCard, type ProxyCardDesign, type ProxySetCard, type SavedSide } from "../../services/proxySetService";
import type { ScryfallCard } from "../../types/scryfallCard";
import { Button } from "../Button";
import { ConfirmDialog } from "../ConfirmDialog";
import { ErrorNotice } from "../ErrorNotice";
import { ArtGenerator } from "./ArtGenerator";
import { CardNameField } from "./CardNameField";
import { ProxyCanvas } from "./ProxyCanvas";
import { Segments } from "./Segments";
import { TemplateEditor } from "./TemplateEditor";
import styles from "./Proxy.module.css";

type Side = "front" | "back";
type Drafts = { front: SideDraft; back: SideDraft };
/** What to open: a card in the set, a card by name, an image, or nothing yet. */
export type EditorStart = { saved?: ProxySetCard; name?: string; file?: Blob };

const NO_WORDS: ProxyFields = { name: "", mana: "", typeLine: "", rules: "", pt: "" };
const TEXT_ROWS = [
  ["name", "Name"],
  ["mana", "Mana"],
  ["typeLine", "Type"],
  ["rules", "Rules"],
  ["pt", "Power"],
] as const;
const MORE_ROWS = [
  ["flavor", "Flavor"],
  ["artist", "Artist"],
  ["setSymbol", "Set"],
  ["collector", "Number"],
  ["watermark", "Watermark"],
] as const;

async function reopen(saved: SavedSide): Promise<SideDraft> {
  return {
    art: await loadArt(saved.art_url),
    file: null,
    artUrl: saved.art_url,
    finished: saved.finished,
    templateId: saved.template?.id ?? "",
    fields: saved.fields,
    hideReminders: saved.hide_reminders,
    offset: saved.offset,
    scale: saved.scale,
    artColor: saved.art_color,
  };
}

export function ProxyEditor({
  setId,
  cards,
  start,
  templates,
  onSaveTemplate,
  onDeleteTemplate,
  onSaved,
  onClose,
}: {
  setId: string;
  cards: ProxySetCard[];
  start: EditorStart;
  templates: OverlayTemplate[];
  onSaveTemplate: (template: OverlayTemplate) => Promise<string | null>;
  onDeleteTemplate: (id: string) => Promise<string | null>;
  onSaved: (card: ProxySetCard, note: string) => void;
  onClose: () => void;
}) {
  const firstTemplate = templates[0]?.id ?? "";
  const [card, setCard] = useState<ScryfallCard | null>(null);
  const [side, setSide] = useState<Side>("front");
  const [drafts, setDrafts] = useState<Drafts>(() => ({
    front: emptyDraft(NO_WORDS, firstTemplate),
    back: emptyDraft(NO_WORDS, firstTemplate),
  }));
  const [changed, setChanged] = useState<Side[]>([]);
  const [past, setPast] = useState<{ side: Side; draft: SideDraft; changed: Side[] }[]>([]);
  const lastStep = useRef({ key: "", at: 0 });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<"" | "link" | "generate">("");
  const [link, setLink] = useState("");
  const [versions, setVersions] = useState<Record<Side, ArtVersion[]>>({ front: [], back: [] });
  const [dropping, setDropping] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const drag = useRef<{ x: number; y: number; offset: { x: number; y: number }; moved: boolean } | null>(null);
  const root = useRef<HTMLDivElement | null>(null);

  const draft = drafts[side];
  const template = templates.find((t) => t.id === draft.templateId) ?? templates[0];
  const design = useMemo(() => toDesign(draft, template), [draft, template]);
  const twoSided = Boolean(card && hasBackFace(card));
  const inSet = card ? cards.find((c) => c.oracle_id === (card.oracle_id || card.id).toLowerCase()) : undefined;

  /** Steps with the same key close together, such as typing or dragging, undo as one. */
  function change(key: string, next: (draft: SideDraft) => SideDraft) {
    const now = Date.now();
    const step = `${side}:${key}`;
    if (step !== lastStep.current.key || now - lastStep.current.at > 900) {
      setPast((all) => [...all.slice(-49), { side, draft, changed }]);
    }
    lastStep.current = { key: step, at: now };
    setDrafts((all) => ({ ...all, [side]: next(all[side]) }));
    setChanged((all) => (all.includes(side) ? all : [...all, side]));
  }

  function undo() {
    const last = past[past.length - 1];
    if (!last) return;
    lastStep.current = { key: "", at: 0 };
    setPast((all) => all.slice(0, -1));
    setDrafts((all) => ({ ...all, [last.side]: last.draft }));
    setChanged(last.changed);
    setSide(last.side);
  }

  async function run(what: string, work: () => Promise<void>) {
    setBusy(what);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy("");
    }
  }

  /** Changes the card and its words. The art stays, so an image can be chosen before its card. */
  async function pickCard(name: string) {
    await run("card", async () => {
      const { card: found, error: missing } = await fetchNamedCard(name);
      if (!found) throw new Error(missing ?? "That card was not found.");
      setCard(found);
      setSide("front");
      setPast([]);
      setVersions({ front: [], back: [] });
      setDrafts((all) => ({
        front: { ...all.front, fields: fieldsFromCard(found) },
        back: emptyDraft(fieldsFromCard(found, "back"), all.front.templateId),
      }));
      setChanged((all) => all.filter((s) => s === "front"));
    });
  }

  async function open() {
    if (start.file) await takeFile(start.file);
    if (start.name) await pickCard(start.name);
    if (!start.saved) return;
    const saved = start.saved;
    await run("card", async () => {
      const { card: found, error: missing } = await fetchNamedCard(saved.name);
      if (!found) throw new Error(missing ?? "That card was not found.");
      const design = await loadProxyDesign(saved);
      const load = async (which: Side, image: string | null): Promise<SideDraft> => {
        const made = design[which];
        if (made) return reopen(made);
        const blank = emptyDraft(fieldsFromCard(found, which), firstTemplate);
        return image ? { ...withArt(blank, await loadArt(image), { url: image }), finished: true } : blank;
      };
      const [front, back] = await Promise.all([load("front", saved.image_url), load("back", saved.back_image_url)]);
      setCard(found);
      setDrafts({ front, back });
    });
  }

  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void open();
  });

  useEffect(() => {
    if (!changed.length) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed.length]);

  async function takeFile(file: Blob, finished?: boolean) {
    if (!file.type.startsWith("image/")) {
      setError("That file is not an image.");
      return;
    }
    await run("art", async () => {
      const img = await loadArt(URL.createObjectURL(file));
      const fitted = await fitForUpload(file, img);
      change("art", (d) => ({ ...withArt(d, img, { file: fitted }), finished: finished ?? d.finished }));
    });
  }

  /** A picture can arrive seconds after it was asked for, so this looks at the card as it is by then. */
  async function takeMade(forCard: string, forSide: Side, file: Blob, label: string, from?: HTMLImageElement) {
    if (card?.id !== forCard) return;
    const added: ArtVersion[] = [];
    if (from && !versions[forSide].some((v) => v.file === draft.file)) {
      const before = (side === forSide && draft.art === from && draft.file) || (await keepPicture(from));
      added.push({ file: before, url: URL.createObjectURL(before), label: "Before changes" });
    }
    added.push({ file, url: URL.createObjectURL(file), label });
    setVersions((all) => ({ ...all, [forSide]: [...all[forSide], ...added] }));
    // A new drawing has no words on it yet. A changed picture stays what it was.
    if (side === forSide) await takeFile(file, from ? undefined : false);
  }
  const latestTakeMade = useRef(takeMade);
  useEffect(() => {
    latestTakeMade.current = takeMade;
  });

  async function fill() {
    const { art } = draft;
    if (!card || !art) return;
    await run("fill", async () => {
      const file = await fillEdges(art, artBox(art, draft));
      await latestTakeMade.current(card.id, side, file, "Edges filled", art);
    });
  }

  async function takeLink(url: string) {
    if (!card) return;
    await run("art", async () => {
      const found = await loadLinkedArt(url, card.oracle_id || card.id);
      change("art", (d) => withArt(d, found.img, { url: found.url }));
      setPanel("");
      setLink("");
    });
  }

  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (!file || editingTemplate) return;
      e.preventDefault();
      void takeFile(file);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  async function save() {
    if (!card) return;
    const oracleId = card.oracle_id || card.id;
    const sides = changed.filter((s) => drafts[s].art);
    await run("save", async () => {
      if (!sides.includes("front") && !inSet) throw new Error("Add the front of this card first.");
      const images: Partial<Record<Side, string>> = {};
      const made: ProxyCardDesign = inSet ? await loadProxyDesign(inSet) : {};
      for (const which of sides) {
        const d = drafts[which];
        const used = templates.find((t) => t.id === d.templateId) ?? templates[0];
        // A finished image nobody moved is kept as it came, at its full size.
        const untouched = d.finished && d.file && d.scale === 1 && !d.offset.x && !d.offset.y;
        images[which] = await uploadProxyImage(untouched && d.file ? d.file : await proxyBlob(toDesign(d, used)), oracleId, which);
        const artUrl = d.artUrl || (untouched ? images[which]! : await uploadProxyImage(d.file!, oracleId, "art"));
        made[which] = {
          image_url: images[which]!,
          art_url: artUrl,
          finished: d.finished,
          template: d.finished ? null : used ?? null,
          fields: d.fields,
          hide_reminders: d.hideReminders,
          offset: d.offset,
          scale: d.scale,
          art_color: d.artColor,
        };
      }
      const { card: row, error: failed } = await upsertProxyCard(setId, {
        oracle_id: oracleId,
        name: card.name,
        image_url: images.front ?? inSet!.image_url,
        back_image_url: images.back,
      });
      if (failed || !row) throw new Error(failed ?? "The card was not saved.");
      const kept = await saveProxyDesign(oracleId, made);
      onSaved(row, kept ? `${card.name} saved.` : `${card.name} saved, but only as an image. Save it again to be able to change its words later.`);
    });
  }

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    drag.current = { x: e.clientX, y: e.clientY, offset: draft.offset, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    const from = drag.current;
    if (!from) return;
    const ratio = CARD_W / e.currentTarget.getBoundingClientRect().width;
    const dx = (e.clientX - from.x) * ratio;
    const dy = (e.clientY - from.y) * ratio;
    if (!from.moved && Math.hypot(dx, dy) < 6) return;
    from.moved = true;
    if (draft.art) change("move", (d) => ({ ...d, offset: { x: from.offset.x + dx, y: from.offset.y + dy } }));
  }

  /** A click that did not move the art goes to the words under it. */
  function onPointerUp(e: PointerEvent<HTMLCanvasElement>) {
    const from = drag.current;
    drag.current = null;
    lastStep.current = { key: "", at: 0 };
    if (!from || from.moved || draft.finished || !template) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * CARD_W;
    const y = ((e.clientY - box.top) / box.height) * CARD_H;
    const hit = [...template.elements]
      .sort((a, b) => b.zIndex - a.zIndex)
      .find((el) => elementHasContent(el, draft.fields) && x >= el.x && x <= el.x + el.width && y >= el.y && y <= el.y + el.height && root.current?.querySelector(`[data-words="${el.type}"]`));
    const field = hit && root.current?.querySelector<HTMLElement>(`[data-words="${hit.type}"]`);
    if (!field) return;
    field.closest("details")?.setAttribute("open", "");
    field.focus();
  }

  if (editingTemplate && template) {
    return (
      <TemplateEditor
        templates={templates}
        startId={template.id}
        on={draft.art ? design : null}
        backLabel="Back to card"
        onSave={onSaveTemplate}
        onDelete={onDeleteTemplate}
        onSaved={(id) => change("template", (d) => ({ ...d, templateId: id }))}
        onClose={() => setEditingTemplate(false)}
      />
    );
  }

  const words = (rows: readonly (readonly [keyof ProxyFields, string])[]) =>
    rows.map(([key, label]) => (
      <label key={key} style={{ display: "contents" }}>
        <span>{label}</span>
        {key === "rules" ? (
          <textarea className={styles.input} rows={5} data-words={key} value={draft.fields[key] ?? ""} onChange={(e) => change(key, (d) => ({ ...d, fields: { ...d.fields, [key]: e.target.value } }))} />
        ) : (
          <input className={styles.input} data-words={key} value={draft.fields[key] ?? ""} onChange={(e) => change(key, (d) => ({ ...d, fields: { ...d.fields, [key]: e.target.value } }))} />
        )}
      </label>
    ));

  const gaps = Boolean(draft.art && !draft.finished && hasEmptyEdges(artBox(draft.art, draft)));
  const own = card && ownArtUrl(card, side);
  const ready = Boolean(card && changed.some((s) => drafts[s].art));

  return (
    <div ref={root}>
      <div className={styles.bar}>
        <Button kind="action" onClick={() => (changed.length ? setLeaving(true) : onClose())}>Back to set</Button>
        <div className={styles.barInput}>
          <CardNameField label="Card" value={card?.name ?? ""} onPick={(name) => void pickCard(name)} />
        </div>
        {inSet && !start.saved && <p className={styles.note}>Already in the set. Saving replaces it.</p>}
        <span className={styles.grow} />
        <Button kind="action" disabled={!past.length || Boolean(busy)} onClick={undo}>Undo</Button>
        <Button
          kind="action"
          disabled={!draft.art || Boolean(busy)}
          onClick={() => void run("download", async () => downloadBlob(await proxyBlob(design), draft.fields.name || "proxy"))}
        >
          Download
        </Button>
        <Button kind="main" disabled={!ready || Boolean(busy)} onClick={() => void save()}>
          {busy === "save" ? "Saving…" : "Save to set"}
        </Button>
      </div>
      <ErrorNotice message={error} onDismiss={() => setError(null)} />

      <div className={styles.editor}>
        <div className={styles.column}>
          <section
            className={styles.panel}
            onDragOver={(e) => { e.preventDefault(); setDropping(true); }}
            onDragLeave={() => setDropping(false)}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDropping(false);
              const file = e.dataTransfer.files[0];
              if (file) void takeFile(file);
            }}
          >
            <h2>Art</h2>
            <div className={`${styles.drop} ${dropping ? styles.dropping : ""}`}>
              <Button kind={draft.art ? "action" : "main"} onClick={() => fileInput.current?.click()}>
                {busy === "art" ? "Opening…" : draft.art ? "Choose another image" : "Choose an image"}
              </Button>
              <p className={styles.note}>or drop or paste one here</p>
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void takeFile(file);
                }}
              />
            </div>
            <div className={styles.wrap} style={{ marginTop: "0.75rem" }}>
              <Button kind="action" disabled={!own || Boolean(busy)} onClick={() => own && void takeLink(own)}>Card's own art</Button>
              <Button kind="action" onClick={() => void run("art", async () => { await takeFile(await imageFromClipboard()); })}>Paste</Button>
              <Button kind="action" disabled={!card} aria-expanded={panel === "link"} onClick={() => setPanel(panel === "link" ? "" : "link")}>Link</Button>
              {isDrivePickerConfigured() && (
                <Button kind="action" onClick={() => void run("art", async () => { const f = await pickDriveImage(); if (f) await takeFile(f); })}>Google Drive</Button>
              )}
              <Button kind="action" disabled={!card} aria-expanded={panel === "generate"} onClick={() => setPanel(panel === "generate" ? "" : "generate")}>Generate</Button>
            </div>
            {panel === "link" && (
              <form className={styles.wrap} style={{ marginTop: "0.75rem" }} onSubmit={(e) => { e.preventDefault(); if (link.trim()) void takeLink(link.trim()); }}>
                <input className={styles.input} style={{ flex: 1, width: "auto" }} type="url" aria-label="Image link" placeholder="https://… or a public Drive link" value={link} onChange={(e) => setLink(e.target.value)} />
                <Button kind="action" type="submit" disabled={!link.trim() || Boolean(busy)}>Use</Button>
              </form>
            )}
            {panel === "generate" && card && (
              <div style={{ marginTop: "0.75rem" }}>
                <ArtGenerator
                  key={`${card.id}-${side}`}
                  card={card}
                  side={side}
                  art={draft.art}
                  current={draft.file}
                  versions={versions[side]}
                  onMade={(file, label, from) => void latestTakeMade.current(card.id, side, file, label, from)}
                  onUse={(version) => void takeFile(version.file)}
                />
              </div>
            )}
          </section>

          <section className={styles.panel}>
            <h2>Use the image as</h2>
            <Segments
              label="Use the image as"
              value={draft.finished ? "finished" : "art"}
              options={[["art", "Art, add the text"], ["finished", "Finished card"]]}
              onChange={(v) => change("finished", (d) => ({ ...d, finished: v === "finished" }))}
            />
            {!draft.finished && draft.artUrl && draft.artUrl === start.saved?.image_url && (
              <p className={styles.note} style={{ marginTop: "0.6rem" }}>This image already has its words on it. Choose the original art to write them again.</p>
            )}
          </section>

          {twoSided && (
            <section className={styles.panel}>
              <h2>Side</h2>
              <Segments
                label="Side"
                value={side}
                options={[["front", card!.card_faces![0].name], ["back", card!.card_faces![1].name]]}
                onChange={(v) => { setSide(v); setPanel(""); }}
              />
              {!drafts.back.art && <p className={styles.note} style={{ marginTop: "0.6rem" }}>The back has no art yet.</p>}
            </section>
          )}
        </div>

        <div className={styles.stage}>
          <div className={styles.canvasBox}>
            <ProxyCanvas
              design={design}
              aria-label="The proxy"
              className={styles.movable}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => { drag.current = null; }}
              tabIndex={0}
              onKeyDown={(e) => {
                const by = e.shiftKey ? 10 : 2;
                const move = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[e.key];
                if (!move || !draft.art) return;
                e.preventDefault();
                change("move", (d) => ({ ...d, offset: { x: d.offset.x + move[0], y: d.offset.y + move[1] } }));
              }}
            />
          </div>
          <label className={styles.slider}>
            <span>Zoom</span>
            <input type="range" min={0.4} max={3} step={0.02} disabled={!draft.art} value={draft.scale} onChange={(e) => change("zoom", (d) => ({ ...d, scale: Number(e.target.value) }))} />
            <Button kind="action" disabled={!draft.art} onClick={() => change("reset", (d) => ({ ...d, scale: 1, offset: { x: 0, y: 0 } }))}>Reset</Button>
          </label>
          {draft.art && !draft.finished && (
            <div className={styles.wrap} style={{ justifyContent: "center" }}>
              {gaps ? (
                <Button kind="main" disabled={!card || Boolean(busy)} onClick={() => void fill()}>{busy === "fill" ? "Filling…" : "Fill the empty edges"}</Button>
              ) : (
                <Button kind="action" onClick={() => change("room", (d) => (d.art ? { ...d, ...roomForWords(d.art) } : d))}>Move above the words</Button>
              )}
            </div>
          )}
          <p className={styles.note} style={{ textAlign: "center" }}>
            {draft.finished ? "Drag the image to move it." : gaps ? "Drag and zoom the art to where you want it, then fill the rest." : "Drag the art to move it. Click any words to change them."}
          </p>
        </div>

        {!draft.finished && (
          <div className={styles.column}>
            <section className={styles.panel}>
              <h2>Template</h2>
              <div className={styles.thumbs}>
                {templates.map((t) => (
                  <Button key={t.id} kind="choice" className={styles.thumb} aria-pressed={t.id === template?.id} onClick={() => change("template", (d) => ({ ...d, templateId: t.id }))}>
                    <TemplateThumb draft={draft} template={t} />
                    {t.name}
                  </Button>
                ))}
              </div>
              <div className={styles.wrap} style={{ marginTop: "0.8rem" }}>
                <Button kind="action" onClick={() => setEditingTemplate(true)}>Edit this template</Button>
              </div>
            </section>
            <section className={styles.panel}>
              <h2>Words</h2>
              <div className={styles.fields}>
                {words(TEXT_ROWS)}
                <span>Reminders</span>
                <Segments
                  label="Reminder text"
                  value={draft.hideReminders ? "hide" : "show"}
                  options={[["show", "Show"], ["hide", "Hide"]]}
                  onChange={(v) => change("reminders", (d) => ({ ...d, hideReminders: v === "hide" }))}
                />
              </div>
              <details className={styles.more}>
                <summary>More</summary>
                <div className={styles.fields}>
                  {words(MORE_ROWS)}
                  <label style={{ display: "contents" }}>
                    <span>Art color</span>
                    <input type="color" value={toHex(draft.artColor)} onChange={(e) => change("color", (d) => ({ ...d, artColor: e.target.value }))} />
                  </label>
                </div>
                <p className={styles.note} style={{ marginTop: "0.6rem" }}>These show only on templates that have a place for them.</p>
              </details>
            </section>
          </div>
        )}
      </div>

      {leaving && (
        <ConfirmDialog
          title="Leave without saving?"
          message="Your changes to this proxy will be lost."
          confirmLabel="Leave"
          cancelLabel="Keep editing"
          onConfirm={onClose}
          onCancel={() => setLeaving(false)}
        />
      )}
    </div>
  );
}

function TemplateThumb({ draft, template }: { draft: SideDraft; template: OverlayTemplate }) {
  const design = useMemo(() => toDesign(draft, template), [draft, template]);
  return <ProxyCanvas design={design} wait={300} aria-hidden />;
}

function toHex(color: string): string {
  if (/^#[0-9a-f]{6}$/i.test(color)) return color;
  const parts = color.match(/\d+/g)?.slice(0, 3) ?? ["90", "90", "90"];
  return `#${parts.map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`;
}
