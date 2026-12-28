import type { User } from "@supabase/supabase-js";
import { normalizeColorIdentity } from "../lib/cards/cardSort";
import { checkDeck } from "../lib/formats/checkLegality";
import { legalityFacts } from "../lib/formats/deckFacts";
import { resolveFormat, type FormatRule } from "../lib/formats/rules";
import { fetchDeckFacts } from "../lib/scryfallApi";
import { supabase } from "../lib/supabaseClient";
import { listMyDecks } from "../services/deckService";
import { loadHouseFormats, loadRemoteHouseFormats } from "../services/houseFormatService";
import type { Deck, DeckCard } from "../types/deck";
import { combinationsDone, themesForIdentity, themesForMilestones, type AppThemeId, type ThemeMeta } from "./themes";
import { grantThemes, syncUnlockedThemes } from "./unlocks";

export type ClaimableDeck = Pick<Deck, "id" | "format">;

export type ClaimResult = {
  /** Everything the account has now, or null if that did not change or is not known. */
  unlocked: AppThemeId[] | null;
  earned: ThemeMeta[];
  /** Themes in a deck's colors that stay locked, and why. */
  held: { themes: ThemeMeta[]; reason: string }[];
};

type Verdict = { themes: ThemeMeta[]; reason: string | null };

const UNCHECKED = "the deck could not be checked just now. Open Themes later to try again.";

async function ruleFor(user: User, format: string): Promise<FormatRule> {
  const saved = loadHouseFormats();
  if (!format.startsWith("house:") || saved.some((item) => `house:${item.id}` === format)) {
    return resolveFormat(format, saved);
  }
  return resolveFormat(format, await loadRemoteHouseFormats(user.id));
}

/** Commanders define the identity when the deck has any. Otherwise every card but the maybeboard does. */
function identityOf(cards: DeckCard[], colorsOf: (card: DeckCard) => string[] | null | undefined): string[] | null {
  const commanders = cards.filter((card) => card.board === "commander");
  const letters: string[] = [];
  for (const card of commanders.length > 0 ? commanders : cards) {
    const colors = colorsOf(card);
    if (!colors) return null;
    letters.push(...colors);
  }
  return normalizeColorIdentity(letters);
}

/** Which locked themes the deck's colors match, and what keeps the deck from earning them. */
async function judge(user: User, deck: ClaimableDeck, unlocked: AppThemeId[]): Promise<Verdict> {
  const locked = (identity: string[]) => themesForIdentity(identity).filter((item) => !unlocked.includes(item.id));
  const { data, error } = await supabase.from("deck_cards").select("*").eq("deck_id", deck.id);
  if (error) return { themes: [], reason: UNCHECKED };
  const cards = ((data ?? []) as DeckCard[]).filter((card) => card.board !== "maybe");
  if (!cards.some((card) => card.board !== "side")) return { themes: [], reason: null };

  const stored = identityOf(cards, (card) => card.color_identity);
  if (stored && locked(stored).length === 0) return { themes: [], reason: null };

  const rule = await ruleFor(user, deck.format);
  const priced = (rule.rules ?? []).some((item) => item.kind === "maxCardPrice" || item.kind === "maxDeckPrice");
  const facts = legalityFacts((await fetchDeckFacts(cards, priced)).cards);
  const factOf = (card: DeckCard) => facts[card.oracle_id.toLowerCase()];
  const identity = identityOf(cards, (card) => factOf(card)?.color_identity ?? card.color_identity);
  if (!identity) return { themes: [], reason: UNCHECKED };

  const themes = locked(identity);
  if (themes.length === 0) return { themes, reason: null };
  if (rule.deckSize == null && rule.minDeckSize == null) {
    return { themes, reason: `${rule.name} has no deck size to meet. Pick another format for this deck.` };
  }
  if (cards.some((card) => !factOf(card))) return { themes, reason: UNCHECKED };
  const issue = checkDeck(cards, rule, facts)[0];
  return { themes, reason: issue ? `the deck isn't legal yet. ${issue.message}` : null };
}

/** Unlocks the themes that completed, legal decks have earned. An unlocked theme stays unlocked. */
export async function claimThemes(user: User | null | undefined, decks?: ClaimableDeck[]): Promise<ClaimResult> {
  const nothing: ClaimResult = { unlocked: null, earned: [], held: [] };
  if (!user) return nothing;
  const unlocked = await syncUnlockedThemes(user);
  if (!unlocked) return nothing;

  const complete = decks ?? (await listMyDecks(user.id)).decks.filter((deck) => deck.completed_at);
  const earned = new Map<AppThemeId, ThemeMeta>();
  const held: ClaimResult["held"] = [];
  for (const deck of complete) {
    const { themes, reason } = await judge(user, deck, [...unlocked, ...earned.keys()]);
    if (reason) held.push({ themes, reason });
    else for (const item of themes) earned.set(item.id, item);
  }
  const done = combinationsDone([...unlocked, ...earned.keys()]);
  for (const item of themesForMilestones(done)) {
    if (!unlocked.includes(item.id)) earned.set(item.id, item);
  }
  if (earned.size === 0) return { ...nothing, held };

  const saved = await grantThemes(user, [...earned.keys()]);
  if (!saved) return { ...nothing, held: [...held, { themes: [...earned.values()], reason: UNCHECKED }] };
  return { unlocked: saved, earned: [...earned.values()], held };
}
