export type ButtonBlend = "app" | "solid" | "tint" | "glass" | "ghost" | "wash";
export type ButtonForm = "app" | "soft" | "pill" | "sharp" | "outline" | "raised";
export type ButtonMotion = "app" | "fade" | "fill" | "press" | "drift" | "sweep" | "pulse" | "glow";

export type ButtonLook = {
  blend: ButtonBlend;
  form: ButtonForm;
  motion: ButtonMotion;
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

export const BUTTON_MOTIONS: { id: ButtonMotion; label: string; hint: string; group: "rest" | "pointer" | "click" | "time" }[] = [
  { id: "app", label: "As built", hint: "Keep the motion the page already uses.", group: "rest" },
  { id: "fade", label: "Fade", hint: "Lightens while the pointer is over it.", group: "pointer" },
  { id: "fill", label: "Fill", hint: "Fills with the accent on hover.", group: "pointer" },
  { id: "glow", label: "Glow", hint: "A halo on hover or keyboard focus.", group: "pointer" },
  { id: "sweep", label: "Drift", hint: "Walks the theme colors while the pointer is over it.", group: "pointer" },
  { id: "press", label: "Press", hint: "Shrinks for the click, then lets go.", group: "click" },
  { id: "drift", label: "Drift", hint: "Walks through this theme’s colors.", group: "time" },
  { id: "pulse", label: "Pulse", hint: "A soft ring on a timer.", group: "time" },
];

export const MOTION_GROUPS: { id: "pointer" | "click" | "time"; label: string }[] = [
  { id: "pointer", label: "Pointer" },
  { id: "click", label: "Click" },
  { id: "time", label: "Time" },
];

export const DEFAULT_BUTTONS: ButtonLook = { blend: "app", form: "app", motion: "app", speed: 40 };

export function motionSeconds(motion: ButtonMotion, speed: number) {
  const t = Math.min(100, Math.max(0, speed)) / 100;
  if (motion === "pulse") return 5.5 - t * 4.2;
  if (motion === "sweep") return 6.2 - t * 5;
  return 16 - t * 14;
}

const BLENDS = new Set(BUTTON_BLENDS.map((item) => item.id));
const FORMS = new Set(BUTTON_FORMS.map((item) => item.id));
const MOTIONS = new Set(BUTTON_MOTIONS.map((item) => item.id));

export function readButtonLook(value: unknown): ButtonLook {
  const raw = value && typeof value === "object" ? (value as Partial<ButtonLook>) : {};
  return {
    blend: BLENDS.has(raw.blend as ButtonBlend) ? (raw.blend as ButtonBlend) : "app",
    form: FORMS.has(raw.form as ButtonForm) ? (raw.form as ButtonForm) : "app",
    motion: MOTIONS.has(raw.motion as ButtonMotion) ? (raw.motion as ButtonMotion) : "app",
    speed: typeof raw.speed === "number" ? Math.min(100, Math.max(0, Math.round(raw.speed))) : 40,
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
  root.style.setProperty("--btn-speed", `${motionSeconds(look.motion, look.speed).toFixed(2)}s`);
}
