import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { useArtPreferences } from "../auth/ArtPreferencesProvider";
import {
  cardArtPublicUrl,
  fetchUserCardArt,
  uploadCustomCardImage,
  upsertUserCardArt,
} from "../services/cardArtService";
import { fetchProxiesForOracle } from "../services/proxySetService";
import { syncUserCardFromArt } from "../services/userCardService";
import { fetchPrintings } from "../lib/scryfallApi";
import type { ScryfallCard } from "../types/scryfallCard";

export type ArtFrame = {
  key: string;
  kind: "print" | "proxy" | "upload";
  label: string;
  front: string;
  printing: ScryfallCard | null;
  proxyUrl: string | null;
};

function printFront(card: ScryfallCard): string {
  return card.image_uris?.normal || card.card_faces?.[0]?.image_uris?.normal || card.image_uris?.large || "";
}

async function loadFrames(oracleId: string, userId: string | null): Promise<ArtFrame[]> {
  const frames: ArtFrame[] = [];
  const seen = new Set<string>();
  const { cards } = await fetchPrintings(oracleId);
  for (const card of cards) {
    const front = printFront(card);
    if (!front || seen.has(front)) continue;
    seen.add(front);
    frames.push({
      key: `print:${card.id}`,
      kind: "print",
      label: `${(card.set ?? "").toUpperCase()} #${card.collector_number ?? ""}`.trim(),
      front,
      printing: card,
      proxyUrl: null,
    });
  }
  const proxies = await fetchProxiesForOracle(oracleId);
  proxies.forEach((proxy, index) => {
    if (!proxy.image_url || seen.has(proxy.image_url)) return;
    seen.add(proxy.image_url);
    frames.push({
      key: `proxy:${proxy.id || index}`,
      kind: "proxy",
      label: "Proxy",
      front: proxy.image_url,
      printing: null,
      proxyUrl: proxy.image_url,
    });
  });
  if (userId) {
    const { art } = await fetchUserCardArt(userId, oracleId);
    const front = cardArtPublicUrl(art?.custom_front_path);
    if (front && !seen.has(front)) {
      frames.push({
        key: `upload:${art?.custom_front_path}`,
        kind: "upload",
        label: "Upload",
        front,
        printing: null,
        proxyUrl: null,
      });
    }
  }
  return frames;
}

export function useArtPicker(oracleId: string | null | undefined) {
  const { user } = useAuth();
  const { applyArtPreference } = useArtPreferences();
  const [on, setOn] = useState(false);
  const [frames, setFrames] = useState<ArtFrame[]>([]);
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [savedKey, setSavedKey] = useState<string | null>(null);

  useEffect(() => {
    setIndex(0);
    setSavedKey(null);
    if (!on || !oracleId) {
      setFrames([]);
      return;
    }
    let cancel = false;
    void loadFrames(oracleId, user?.id ?? null).then((list) => {
      if (!cancel) setFrames(list);
    });
    return () => {
      cancel = true;
    };
  }, [on, oracleId, user?.id]);

  const frame = frames.length ? frames[((index % frames.length) + frames.length) % frames.length] : null;

  function step(dir: 1 | -1) {
    if (frames.length < 2) return;
    setIndex((current) => (current + dir + frames.length) % frames.length);
  }

  async function useCurrent() {
    if (!user || !frame || !oracleId) return;
    setSaving(true);
    try {
      if (frame.kind === "print" && frame.printing) {
        const { art } = await upsertUserCardArt(user.id, {
          oracle_id: oracleId,
          preferred_scryfall_id: frame.printing.id,
        });
        if (art) {
          applyArtPreference(oracleId, art, frame.printing);
          await syncUserCardFromArt(user.id, oracleId, art, frame.printing);
        }
      } else if (frame.kind === "proxy" && frame.proxyUrl) {
        const res = await fetch(frame.proxyUrl);
        if (!res.ok) return;
        const blob = await res.blob();
        const file = new File([blob], "proxy.jpg", { type: blob.type || "image/jpeg" });
        const { error } = await uploadCustomCardImage(user.id, oracleId, "front", file);
        if (error) return;
        const { art } = await fetchUserCardArt(user.id, oracleId);
        if (art) {
          applyArtPreference(oracleId, art, null);
          await syncUserCardFromArt(user.id, oracleId, art, null);
        }
      } else {
        const { art } = await fetchUserCardArt(user.id, oracleId);
        if (art) applyArtPreference(oracleId, art, null);
      }
      setSavedKey(frame.key);
    } finally {
      setSaving(false);
    }
  }

  return {
    on,
    setOn,
    frames,
    frame,
    index: frames.length ? ((index % frames.length) + frames.length) % frames.length : 0,
    step,
    useCurrent,
    saving,
    saved: Boolean(frame && savedKey === frame.key),
    signedIn: Boolean(user),
  };
}
