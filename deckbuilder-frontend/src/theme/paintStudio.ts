import { supabase } from "../lib/supabaseClient";
import { readButtonLook, type ButtonLook } from "./buttons";
import type { ColorPaint } from "./paint";

export type PaintStudio = {
  recipe: ColorPaint[];
  balanced: boolean;
  rotation: number;
  peek: boolean;
  buttons: ButtonLook | null;
};

export async function loadPaintStudio(userId: string | null): Promise<PaintStudio | null> {
  if (!userId) return null;
  const { data, error } = await supabase
    .from("user_prefs")
    .select("paint_studio")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  const raw = (data as { paint_studio?: Partial<PaintStudio> }).paint_studio;
  if (!raw || typeof raw !== "object") return null;
  return {
    recipe: Array.isArray(raw.recipe) ? raw.recipe : [],
    balanced: raw.balanced === true,
    rotation: typeof raw.rotation === "number" ? raw.rotation : 0,
    peek: raw.peek !== false,
    buttons: raw.buttons ? readButtonLook(raw.buttons) : null,
  };
}

export async function savePaintStudio(userId: string | null, studio: PaintStudio): Promise<void> {
  if (!userId) return;
  await supabase.from("user_prefs").upsert(
    {
      user_id: userId,
      paint_studio: studio,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
}
