import type { ScryfallCard } from "../../types/scryfallCard";
import { apiUrl } from "../apiBase";
import { fetchCardsByNames } from "../scryfallApi";
import { normalizeMtgName, type ParsedCardLine } from "./parseCardList";

export type BulkResolvedEntry = {
  name: string;
  quantity: number;
  card: ScryfallCard;
  board?: "main" | "side" | "maybe" | "commander";
};

const SECTIONS = [
  ["commander", "Commander"],
  ["main", "Deck"],
  ["side", "Sideboard"],
  ["maybe", "Maybeboard"],
] as const;

/** Reads a public deck link and returns it as the text a person would paste. */
export async function readDeckLink(
  url: string
): Promise<{ text: string; name: string | null; error: null } | { error: string }> {
  try {
    const res = await fetch(apiUrl(`/api/import/deck?url=${encodeURIComponent(url)}`));
    const data = (await res.json()) as {
      error?: string;
      name?: string;
      cards?: { name: string; quantity: number; board: string }[];
    };
    if (!res.ok || !data.cards) return { error: data.error || "Could not read that link." };
    const known = new Set<string>(SECTIONS.map(([board]) => board));
    const text = SECTIONS.map(([board, heading]) => {
      const lines = data.cards!
        .filter((card) => (known.has(card.board) ? card.board : "main") === board)
        .map((card) => `${card.quantity} ${card.name}`);
      return lines.length ? `${heading}\n${lines.join("\n")}` : "";
    });
    return { text: text.filter(Boolean).join("\n\n"), name: data.name ?? null, error: null };
  } catch {
    return { error: "Could not reach the import service." };
  }
}

/** Finds the card for each parsed line. `missing` holds the names nothing matched. */
export async function resolveCardList(
  entries: ParsedCardLine[]
): Promise<{ resolved: BulkResolvedEntry[]; missing: string[]; error: string | null }> {
  if (!entries.length) return { resolved: [], missing: [], error: "No card lines found." };
  const { byName, error } = await fetchCardsByNames(entries.map((entry) => entry.name));
  if (error && byName.size === 0) return { resolved: [], missing: [], error };
  const resolved: BulkResolvedEntry[] = [];
  const missing = new Set<string>();
  for (const entry of entries) {
    const card =
      byName.get(entry.name.toLowerCase()) ?? byName.get(normalizeMtgName(entry.name).toLowerCase());
    if (card) resolved.push({ name: card.name, quantity: entry.quantity, card, board: entry.board });
    else missing.add(entry.name);
  }
  // Part of a long list can fail while the rest is found. Say so, or the gap looks like bad names.
  const note = error ?? (resolved.length ? null : "None of those names matched.");
  return { resolved, missing: [...missing], error: note };
}
