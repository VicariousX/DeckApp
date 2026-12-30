import { useState } from "react";
import { drawArt, drawOnThisComputer, type ArtVersion } from "../../lib/artGeneration";
import { artPrompt, describeCard, paletteFromCard, VIEWS } from "../../lib/artPrompt";
import type { ScryfallCard } from "../../types/scryfallCard";
import { Button } from "../Button";
import styles from "./Proxy.module.css";

type StylePreset = { id: string; name: string; prefix: string; suffix: string };

const PRESETS_KEY = "deckapp.proxy.stylePresets";
function loadPresets(): StylePreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    return raw ? (JSON.parse(raw) as StylePreset[]) : [];
  } catch { return []; }
}
function savePresets(list: StylePreset[]) {
  localStorage.setItem(PRESETS_KEY, JSON.stringify(list));
}

const COSMIC_INK_SUFFIX = `Rendered in the Cosmic Ink style: a vertical 3:4 full-bleed fantasy illustration with no text, letters, card frame or border. Broad cosmic watercolor washes and soft alcohol-ink blooms with deep nebula depth, accented by a few sparse, smooth silver ink veins; no lightning, zigzag crackle, heavy spatter or dense line webs. Palette led by {PALETTE}, with violet only as a small accent. Serious, solemn, mythic tone. The subject is fully in frame with breathing room at the edges, staged in the middle of the image between roughly 13% and 65% of the height and kept within the central width. The top eighth is a calm sky or void wash, and the lower third continues the scene but stays decluttered, low-contrast and low-detail so overlaid text stays legible, never a blank flat fill.`;

const DEFAULT_PRESETS: StylePreset[] = [
  {
    id: "default-cosmic-ink",
    name: "Cosmic Ink",
    prefix: "",
    suffix: COSMIC_INK_SUFFIX,
  },
  {
    id: "default-cosmic-ink-character",
    name: "Cosmic Ink · Character",
    prefix: "",
    suffix: COSMIC_INK_SUFFIX + " The character is fully in frame, head to feet. Clearly adult, coverage pieces only, no nudity or sexual posing.",
  },
  {
    id: "default-cosmic-ink-scene",
    name: "Cosmic Ink · Scene",
    prefix: "",
    suffix: COSMIC_INK_SUFFIX + " Wide establishing view of the place or event, no single dominant figure required.",
  },
];

function withDefaults(list: StylePreset[]): StylePreset[] {
  const ids = new Set(list.map((p) => p.id));
  return [...DEFAULT_PRESETS.filter((d) => !ids.has(d.id)), ...list];
}

/** Draws art for the card from words, then changes it in words. Every version is kept. */
export function ArtGenerator({
  card,
  side,
  art,
  current,
  versions,
  onMade,
  onUse,
}: {
  card: ScryfallCard;
  side: "front" | "back";
  /** The picture on the card now, wherever it came from. */
  art: HTMLImageElement | null;
  current: Blob | null;
  versions: ArtVersion[];
  onMade: (file: Blob, label: string, from?: HTMLImageElement) => void;
  onUse: (version: ArtVersion) => void;
}) {
  const [prompt, setPrompt] = useState(() => describeCard(card, side));
  const [view, setView] = useState("");
  const [local, setLocal] = useState(false);
  const [wish, setWish] = useState("");
  const [presets, setPresets] = useState(() => withDefaults(loadPresets()));
  const [active, setActive] = useState("");
  const [draft, setDraft] = useState<StylePreset | null>(null);
  const [busy, setBusy] = useState<"" | "draw" | "change">("");
  const [error, setError] = useState("");

  const preset = presets.find((p) => p.id === active);
  const full = artPrompt(prompt, view, preset, paletteFromCard(card));

  function keep(list: StylePreset[]) {
    setPresets(list);
    savePresets(list);
  }

  async function make(what: "draw" | "change", work: () => Promise<void>) {
    setBusy(what);
    setError("");
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No picture was made.");
    } finally {
      setBusy("");
    }
  }

  const draw = () => make("draw", async () => onMade(await (local ? drawOnThisComputer(full) : drawArt(full)), prompt.trim()));

  const change = () =>
    make("change", async () => {
      if (!art) return;
      const words = wish.trim();
      const made = await drawArt(`${words.replace(/\.$/, "")}. Keep everything else the same, including the painting style.`, art);
      onMade(made, words, art);
      setWish("");
    });

  return (
    <div className={styles.column}>
      <textarea className={styles.input} rows={3} aria-label="What to draw" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      <select className={styles.input} aria-label="View" value={view} onChange={(e) => setView(e.target.value)}>
        {VIEWS.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
      </select>
      <div className={styles.wrap}>
        <select className={styles.input} style={{ flex: 1, width: "auto" }} aria-label="Art style" value={active} onChange={(e) => { setActive(e.target.value); setDraft(null); }}>
          <option value="">No style</option>
          {presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <Button
          kind="action"
          onClick={() => setDraft(draft ? null : preset ?? { id: crypto.randomUUID(), name: "", prefix: "", suffix: "" })}
        >
          {draft ? "Close style" : preset ? "Edit style" : "New style"}
        </Button>
      </div>
      {draft && (
        <div className={styles.column}>
          <input className={styles.input} aria-label="Style name" placeholder="Style name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <textarea className={styles.input} rows={2} aria-label="Words before" placeholder="Words before" value={draft.prefix} onChange={(e) => setDraft({ ...draft, prefix: e.target.value })} />
          <textarea className={styles.input} rows={3} aria-label="Words after" placeholder="Words after" value={draft.suffix} onChange={(e) => setDraft({ ...draft, suffix: e.target.value })} />
          <div className={styles.wrap}>
            <Button
              kind="action"
              disabled={!draft.name.trim()}
              onClick={() => {
                keep(presets.some((p) => p.id === draft.id) ? presets.map((p) => (p.id === draft.id ? draft : p)) : [...presets, draft]);
                setActive(draft.id);
                setDraft(null);
              }}
            >
              Save style
            </Button>
            {preset && !preset.id.startsWith("default-") && (
              <Button
                kind="action"
                className="is-danger"
                onClick={() => {
                  keep(presets.filter((p) => p.id !== preset.id));
                  setActive("");
                  setDraft(null);
                }}
              >
                Delete style
              </Button>
            )}
          </div>
        </div>
      )}
      <Button kind={art ? "action" : "main"} disabled={Boolean(busy) || !prompt.trim()} onClick={() => void draw()}>
        {busy === "draw" ? "Drawing…" : art ? "Draw a new picture" : "Draw it"}
      </Button>
      {art && (
        <form className={styles.column} onSubmit={(e) => { e.preventDefault(); void change(); }}>
          <h3 className={styles.small}>Change this picture</h3>
          <textarea className={styles.input} rows={2} aria-label="What to change" placeholder="Zoom out so the whole body shows" value={wish} onChange={(e) => setWish(e.target.value)} />
          <Button kind="main" type="submit" disabled={Boolean(busy) || !wish.trim()}>{busy === "change" ? "Changing…" : "Change it"}</Button>
          <p className={styles.note}>For a new camera angle, choose a view above and draw again.</p>
        </form>
      )}
      {error && <p className={`${styles.note} ${styles.warn}`} role="alert">{error}</p>}
      {versions.length > 0 && (
        <div>
          <h3 className={styles.small}>Versions</h3>
          <div className={styles.thumbs}>
            {versions.map((v, i) => (
              <Button key={v.url} kind="choice" className={styles.version} aria-pressed={v.file === current} aria-label={`Version ${i + 1}: ${v.label}`} title={v.label} onClick={() => onUse(v)}>
                <img src={v.url} alt="" />
              </Button>
            ))}
          </div>
          <p className={styles.note} style={{ marginTop: "0.5rem" }}>Kept until you leave this card.</p>
        </div>
      )}
      <details className={styles.more}>
        <summary>More</summary>
        <label className={styles.wrap}>
          <input type="checkbox" checked={local} onChange={(e) => setLocal(e.target.checked)} />
          Draw with the image server on this computer
        </label>
        <p className={styles.note} style={{ marginTop: "0.6rem" }}>What is asked for: {full}</p>
      </details>
    </div>
  );
}
