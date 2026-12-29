import { useState } from "react";
import type { ScryfallCard } from "../../types/scryfallCard";
import { Button } from "../Button";
import styles from "./Proxy.module.css";

/** The image server the owner runs on their own computer. */
const LOCAL_SERVER = "http://127.0.0.1:8787/generate";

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

const COLOR_PALETTE: Record<string, string> = {
  W: "warm gold, ivory and soft cream",
  U: "deep cobalt and ocean teal",
  B: "charcoal, deep violet-black and muted plum",
  R: "ember red, burnt orange and warm gold",
  G: "forest green, moss and earth brown",
  C: "platinum, graphite and void tones, never reading as white",
};

function paletteFromCard(card: { color_identity?: string[]; colors?: string[] } | null): string {
  const colors = card?.color_identity?.length ? card.color_identity : card?.colors ?? [];
  if (!colors.length) return COLOR_PALETTE.C;
  return colors.map((c) => COLOR_PALETTE[c] || c).join(", ");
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

/** Makes art with the image server on this computer, in one of the saved styles. */
export function ArtGenerator({ card, onArt }: { card: ScryfallCard; onArt: (file: File) => void }) {
  const [prompt, setPrompt] = useState(card.name);
  const [presets, setPresets] = useState(() => withDefaults(loadPresets()));
  const [active, setActive] = useState("");
  const [draft, setDraft] = useState<StylePreset | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const preset = presets.find((p) => p.id === active);
  const palette = paletteFromCard(card);
  const full = [preset?.prefix, prompt, preset?.suffix]
    .map((part) => (part ?? "").replaceAll("{PALETTE}", palette).trim())
    .filter(Boolean)
    .join(". ");

  function keep(list: StylePreset[]) {
    setPresets(list);
    savePresets(list);
  }

  async function generate() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${LOCAL_SERVER}?prompt=${encodeURIComponent(full)}`).catch(() => {
        throw new Error("The image server on this computer is not answering. Start it and try again.");
      });
      if (!res.ok) throw new Error(`The image server answered with an error (${res.status}).`);
      const blob = await res.blob();
      if (!blob.type.startsWith("image/")) throw new Error("The image server did not return an image.");
      onArt(new File([blob], "generated.jpg", { type: blob.type }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No image was made.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.column}>
      <p className={styles.note}>Uses the image server running on this computer.</p>
      <textarea className={styles.input} rows={3} aria-label="What to draw" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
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
      <Button kind="action" disabled={busy || !prompt.trim()} onClick={() => void generate()}>
        {busy ? "Drawing…" : "Generate"}
      </Button>
      {error && <p className={`${styles.note} ${styles.warn}`} role="alert">{error}</p>}
      <details className={styles.more}>
        <summary>Full prompt</summary>
        <p className={styles.note}>{full}</p>
      </details>
    </div>
  );
}
