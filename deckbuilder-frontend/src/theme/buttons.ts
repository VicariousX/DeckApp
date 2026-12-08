export type ButtonBlend = "app" | "solid" | "tint" | "glass" | "ghost" | "wash";
export type ButtonForm = "app" | "soft" | "pill" | "sharp" | "outline" | "raised";
export type ButtonHover = "none" | "fade" | "fill" | "glow";
export type ButtonTempo = "static" | "drift";

export type ButtonLook = {
  blend: ButtonBlend;
  form: ButtonForm;
  hover: ButtonHover;
  tempo: ButtonTempo;
  speed: number;
};

export const BUTTON_BLENDS: { id: ButtonBlend; label: string; hint: string }[] = [
  { id: "app", label: "As built", hint: "Leave each button’s fill alone." },
  { id: "solid", label: "Solid", hint: "Flat accent fill." },
  { id: "tint", label: "Tint", hint: "A thin wash of the accent." },
  { id: "glass", label: "Glass", hint: "See-through, with blur." },
  { id: "ghost", label: "Ghost", hint: "No fill, only an edge." },
  { id: "wash", label: "Wash", hint: "A soft pass of the theme color." },
];

export const BUTTON_FORMS: { id: ButtonForm; label: string; hint: string }[] = [
  { id: "app", label: "As built", hint: "Keep the shape the page already uses." },
  { id: "soft", label: "Soft", hint: "A quiet rounded corner." },
  { id: "pill", label: "Pill", hint: "Fully rounded." },
  { id: "sharp", label: "Sharp", hint: "Almost square." },
  { id: "outline", label: "Outline", hint: "Edge only, no fill." },
  { id: "raised", label: "Raised", hint: "Sits up off the page." },
];

export const BUTTON_HOVERS: { id: ButtonHover; label: string; hint: string }[] = [
  { id: "none", label: "None", hint: "No change when the pointer arrives." },
  { id: "fade", label: "Fade", hint: "Lightens while the pointer is over it." },
  { id: "fill", label: "Fill", hint: "Fills with the accent on hover." },
  { id: "glow", label: "Glow", hint: "A halo on hover or keyboard focus." },
];

export const BUTTON_TEMPOS: { id: ButtonTempo; label: string; hint: string }[] = [
  { id: "static", label: "Static", hint: "Holds one color." },
  { id: "drift", label: "Drift", hint: "Walks through this theme’s colors." },
];

export const DEFAULT_BUTTONS: ButtonLook = {
  blend: "app",
  form: "app",
  hover: "none",
  tempo: "static",
  speed: 40,
};

export function driftSeconds(speed: number) {
  const t = Math.min(100, Math.max(0, speed)) / 100;
  return 16 - t * 14;
}

const BLENDS = new Set(BUTTON_BLENDS.map((item) => item.id));
const FORMS = new Set(BUTTON_FORMS.map((item) => item.id));
const HOVERS = new Set(BUTTON_HOVERS.map((item) => item.id));
const TEMPOS = new Set(BUTTON_TEMPOS.map((item) => item.id));

function fromMotion(motion: unknown): Pick<ButtonLook, "hover" | "tempo"> {
  if (motion === "fade") return { hover: "fade", tempo: "static" };
  if (motion === "fill") return { hover: "fill", tempo: "static" };
  if (motion === "glow") return { hover: "glow", tempo: "static" };
  if (motion === "drift" || motion === "sweep") return { hover: "none", tempo: "drift" };
  return { hover: "none", tempo: "static" };
}

export function readButtonLook(value: unknown): ButtonLook {
  const raw = value && typeof value === "object" ? (value as Partial<ButtonLook> & { motion?: string }) : {};
  const legacy = fromMotion(raw.motion);
  return {
    blend: BLENDS.has(raw.blend as ButtonBlend) ? (raw.blend as ButtonBlend) : "app",
    form: FORMS.has(raw.form as ButtonForm) ? (raw.form as ButtonForm) : "app",
    hover: HOVERS.has(raw.hover as ButtonHover) ? (raw.hover as ButtonHover) : legacy.hover,
    tempo: TEMPOS.has(raw.tempo as ButtonTempo) ? (raw.tempo as ButtonTempo) : legacy.tempo,
    speed: typeof raw.speed === "number" ? Math.min(100, Math.max(0, Math.round(raw.speed))) : 40,
  };
}

export function applyButtonLook(look: ButtonLook) {
  const root = document.documentElement;
  if (look.blend === "app") delete root.dataset.btnBlend;
  else root.dataset.btnBlend = look.blend;
  if (look.form === "app") delete root.dataset.btnForm;
  else root.dataset.btnForm = look.form;
  delete root.dataset.btnMotion;
  if (look.hover === "none") delete root.dataset.btnHover;
  else root.dataset.btnHover = look.hover;
  if (look.tempo === "static") delete root.dataset.btnTempo;
  else root.dataset.btnTempo = look.tempo;
  root.style.setProperty("--btn-speed", `${driftSeconds(look.speed).toFixed(2)}s`);
}