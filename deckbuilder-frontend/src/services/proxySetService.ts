import { supabase } from "../lib/supabaseClient";
import { authHeader } from "../lib/authHeader";
import type { OverlayTemplate, ProxyFields } from "../lib/overlayTemplates";

export type ProxySet = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  is_public: boolean;
  created_by: string | null;
};

export type ProxySetCard = {
  id: string;
  set_id: string;
  oracle_id: string;
  name: string;
  image_url: string;
  back_image_url: string | null;
};

export type SavedSide = {
  /** The finished image this made. A different one in the set means the design is out of date. */
  image_url: string;
  art_url: string;
  /** The image is the whole card, with no template over it. */
  finished: boolean;
  template: OverlayTemplate | null;
  fields: ProxyFields;
  hide_reminders: boolean;
  offset: { x: number; y: number };
  scale: number;
  art_color: string;
};

export type ProxyCardDesign = { front?: SavedSide; back?: SavedSide };

const DEFAULT_CODE = "PROXY";

export async function ensureDefaultProxySet(userId: string): Promise<{ set: ProxySet | null; error: string | null }> {
  const { data: existing } = await supabase
    .from("proxy_sets")
    .select("*")
    .eq("code", DEFAULT_CODE)
    .maybeSingle();
  if (existing) return { set: existing as ProxySet, error: null };

  const { data, error } = await supabase
    .from("proxy_sets")
    .insert({
      name: "Proxy Set",
      code: DEFAULT_CODE,
      description: "Shared proxy art. Images are hosted on Cloudflare.",
      is_public: true,
      created_by: userId,
    })
    .select("*")
    .maybeSingle();
  if (error) return { set: null, error: error.message };
  return { set: (data as ProxySet) ?? null, error: null };
}

export async function listProxyCards(setId: string): Promise<{ cards: ProxySetCard[]; error: string | null }> {
  const { data, error } = await supabase
    .from("proxy_set_cards")
    .select("*")
    .eq("set_id", setId)
    .order("name", { ascending: true });
  if (error) return { cards: [], error: error.message };
  return { cards: (data ?? []) as ProxySetCard[], error: null };
}

export async function fetchPublicProxyArt(): Promise<{ map: Map<string, ProxySetCard>; error: string | null }> {
  const { data, error } = await supabase
    .from("proxy_set_cards")
    .select("*, proxy_sets!inner(is_public)")
    .eq("proxy_sets.is_public", true);
  if (error) return { map: new Map(), error: error.message };
  const map = new Map<string, ProxySetCard>();
  for (const row of (data ?? []) as ProxySetCard[]) {
    map.set(row.oracle_id.toLowerCase(), row);
  }
  return { map, error: null };
}

export async function fetchProxiesForOracle(oracleId: string): Promise<ProxySetCard[]> {
  const { data, error } = await supabase
    .from("proxy_set_cards")
    .select("*, proxy_sets!inner(is_public)")
    .eq("oracle_id", oracleId.toLowerCase())
    .eq("proxy_sets.is_public", true);
  if (error || !data) return [];
  return data as ProxySetCard[];
}

/** Public proxy art for one oracle (if any). */
export async function fetchProxyForOracle(oracleId: string): Promise<{ card: ProxySetCard | null; error: string | null }> {
  const { data, error } = await supabase
    .from("proxy_set_cards")
    .select("*, proxy_sets!inner(is_public)")
    .eq("oracle_id", oracleId.toLowerCase())
    .eq("proxy_sets.is_public", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return { card: null, error: error.message };
  return { card: (data as ProxySetCard) ?? null, error: null };
}

/** Saves a card's images. A back that is left out keeps the one already saved. */
export async function upsertProxyCard(
  setId: string,
  input: { oracle_id: string; name: string; image_url: string; back_image_url?: string | null }
): Promise<{ card: ProxySetCard | null; error: string | null }> {
  const row: Record<string, unknown> = {
    set_id: setId,
    oracle_id: input.oracle_id.toLowerCase(),
    name: input.name,
    image_url: input.image_url.trim(),
  };
  if (input.back_image_url !== undefined) row.back_image_url = input.back_image_url?.trim() || null;
  const { data, error } = await supabase
    .from("proxy_set_cards")
    .upsert(row, { onConflict: "set_id,oracle_id" })
    .select("*")
    .maybeSingle();
  if (error) return { card: null, error: error.message };
  return { card: (data as ProxySetCard) ?? null, error: null };
}

/** How a saved proxy was made, stored on Cloudflare beside its images. Empty for proxies without one. */
export async function loadProxyDesign(card: ProxySetCard): Promise<ProxyCardDesign> {
  const key = encodeURIComponent(`proxy/${card.oracle_id.toLowerCase()}/design.json`);
  const res = await fetch(`/api/proxy-art/file?key=${key}&v=${Date.now()}`);
  if (res.status === 404) return {};
  if (!res.ok) throw new Error("This proxy's design could not be loaded. Try again in a moment.");
  const design = (await res.json()) as ProxyCardDesign;
  return {
    front: design.front?.image_url === card.image_url ? design.front : undefined,
    back: design.back?.image_url === card.back_image_url ? design.back : undefined,
  };
}

/** True when the design was stored. The card itself is already saved by then. */
export async function saveProxyDesign(oracleId: string, design: ProxyCardDesign): Promise<boolean> {
  const body = new FormData();
  body.set("oracle_id", oracleId);
  body.set("side", "design");
  body.set("design", JSON.stringify(design));
  return send("/api/proxy-art", { method: "POST", body });
}

/** Clears everything stored for a card. True when it worked. */
export function deleteProxyImages(oracleId: string): Promise<boolean> {
  return send(`/api/proxy-art?oracle_id=${encodeURIComponent(oracleId)}`, { method: "DELETE" });
}

async function send(url: string, init: RequestInit): Promise<boolean> {
  try {
    return (await fetch(url, { ...init, headers: await authHeader("Sign in to change the proxy set.") })).ok;
  } catch {
    return false;
  }
}

export async function deleteProxyCard(id: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from("proxy_set_cards").delete().eq("id", id);
  return { error: error?.message ?? null };
}
