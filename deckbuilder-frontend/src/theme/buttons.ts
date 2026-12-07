export type ButtonBlend = "app" | "solid" | "tint" | "glass" | "ghost" | "wash";
export type ButtonForm = "app" | "soft" | "pill" | "sharp" | "outline" | "raised";
export type ButtonMotion = "app" | "fade" | "fill" | "press" | "drift" | "pulse" | "glow";

export type ButtonLook = {
  blend: ButtonBlend;
  form: ButtonForm;
  motion: ButtonMotion;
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

export const BUTTON_MOTIONS: { id: ButtonMotion; label: string; hint: string }[] = [
  { id: "app", label: "As built", hint: "Keep the current hover." },
  { id: "fade", label: "Hover fade", hint: "Lightens when the pointer is over it." },
  { id: "fill", label: "Hover fill", hint: "Fills with the accent on hover." },
  { id: "press", label: "Press", hint: "Shrinks for a click." },
  { id: "drift", label: "Drift", hint: "A slow color shift over time." },
  { id: "pulse", label: "Pulse", hint: "A soft ring, on a timer." },
  { id: "glow", label: "Glow", hint: "A halo on hover or focus." },
];

export const DEFAULT_BUTTONS: ButtonLook = { blend: "app", form: "app", motion: "app" };

const BLENDS = new Set(BUTTON_BLENDS.map((item) => item.id));
const FORMS = new Set(BUTTON_FORMS.map((item) => item.id));
const MOTIONS = new Set(BUTTON_MOTIONS.map((item) => item.id));

export function readButtonLook(value: unknown): ButtonLook {
  const raw = value && typeof value === "object" ? (value as Partial<ButtonLook>) : {};
  return {
    blend: BLENDS.has(raw.blend as ButtonBlend) ? (raw.blend as ButtonBlend) : "app",
    form: FORMS.has(raw.form as ButtonForm) ? (raw.form as ButtonForm) : "app",
    motion: MOTIONS.has(raw.motion as ButtonMotion) ? (raw.motion as ButtonMotion) : "app",
  };
}

export function applyButtonLook(look: ButtonLook) {
  const root = document.documentElement;
  if (look.blend === "app") delete root.dataset.btnBlend;
  else root.dataset.btnBlend = look.blend;
  if (look.form === "app") delete root.dataset.btnForm;
  else root.dataset.btnForm = look.form;
  if (look.motion === "app") delete root.dataset.btnMotion;
  else root.dataset.btnMotion = look.motion;
}
