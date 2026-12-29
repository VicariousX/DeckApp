/** True for legendary creatures, by the type line of the front face. Rarer exceptions are added by name. */
export function couldBeCommander(card: { type_line?: string | null }): boolean {
  const front = (card.type_line ?? "").split("//")[0].toLowerCase();
  return front.includes("legendary") && front.includes("creature");
}
