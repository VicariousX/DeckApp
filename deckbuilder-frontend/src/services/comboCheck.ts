import { apiUrl } from "../lib/apiBase";
import { authHeader } from "../lib/authHeader";
import type { ConfirmedCombo } from "../lib/confirmed";

/** Answers for this visit. The server keeps them for a day. */
const known = new Map<string, Promise<ConfirmedCombo[]>>();

async function ask(cards: string[], commanders: string[]): Promise<ConfirmedCombo[]> {
  const res = await fetch(apiUrl("/api/combos/confirm"), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeader("Log in to check combos.")) },
    body: JSON.stringify({ cards, commanders }),
  });
  if (!res.ok) throw new Error(`Combo check failed (${res.status})`);
  const { combos } = (await res.json()) as { combos?: ConfirmedCombo[] };
  if (!Array.isArray(combos)) throw new Error("Combo check gave no answer");
  return combos;
}

/** The listed combos that these cards, given by oracle id, make among themselves. */
export function confirmCombos(cards: string[], commanders: string[] = []): Promise<ConfirmedCombo[]> {
  const tidy = (ids: string[]) => [...new Set(ids.map((id) => id.toLowerCase()))].sort();
  const [main, lead] = [tidy(cards), tidy(commanders)];
  const key = `${lead.join()}/${main.join()}`;
  const had = known.get(key);
  if (had) return had;
  const answer = ask(main, lead);
  known.set(key, answer);
  // A failure is asked again next time.
  answer.catch(() => known.delete(key));
  return answer;
}
