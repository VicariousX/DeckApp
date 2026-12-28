export type Logic = "and" | "or";
export type IdLogic = "and" | "or" | "commander";
export type StatField = "mv" | "edhrec";
export type StatOp = "=" | "<=" | ">=" | "<" | ">" | "!=";
export type StatChip = { field: StatField; op: StatOp; value: number; not?: boolean };
export type Color = "W" | "U" | "B" | "R" | "G" | "C";

export type SimpleState = {
  name: string;
  idColors: Color[];
  idLogic: IdLogic;
  cardColors: Color[];
  cardLogic: Logic;
  types: string[];
  typeLogic: Logic;
  isCommander: boolean;
  oracle: string[];
  oracleLogic: Logic;
  stats: StatChip[];
  /** One mechanic, kept so older saved searches still open. */
  mechanic: string;
  /** Every selected mechanic, as `id` or `id:cause`, with a leading "-" to leave it out. */
  mechanics?: string[];
  /** Values to leave out. AND/OR only joins the included ones. Missing on older saved searches. */
  nameNot?: boolean;
  idColorsNot?: Color[];
  cardColorsNot?: Color[];
  typesNot?: string[];
  notCommander?: boolean;
  oracleNot?: string[];
};

const COLOR_ORDER: Color[] = ["W", "U", "B", "R", "G", "C"];

function inOrder(selected: Color[]): Color[] {
  return COLOR_ORDER.filter((c) => selected.includes(c));
}

/**
 * AND is one term, `c:WUB`. OR is a term per color, `(c:W OR c:U OR c:B)`.
 * Scryfall reads `c:WUB` as having all three, and `id:WUB` as fitting inside them.
 */
function colorClause(key: "c" | "id", selected: Color[], logic: IdLogic): string {
  const colors = inOrder(selected);
  if (logic === "or") return joined(colors.map((c) => `${key}:${c === "C" ? "c" : c}`), "or");
  const letters = colors.filter((c) => c !== "C").join("");
  // Colorless cards already fit inside any identity, but no colored card is colorless.
  const colorless = colors.includes("C") && (key === "c" || !letters);
  return [letters && `${key}:${letters}`, colorless && `${key}:c`].filter(Boolean).join(" ");
}

function joined(parts: string[], logic: Logic): string {
  return parts.length > 1 ? `(${parts.join(logic === "or" ? " OR " : " ")})` : parts[0] ?? "";
}

const typeTerm = (t: string) => `t:${t.toLowerCase()}`;
const oracleTerm = (t: string) => (t.includes(" ") ? `o:"${t}"` : `o:${t}`);

function nameClause(raw: string, not: boolean): string {
  const name = raw.trim();
  if (!name) return "";
  if (not) return `-name:"${name}"`;
  return name.includes(" ") ? `name:"${name}"` : name;
}

export function buildSimpleQuery(s: SimpleState): string {
  const mechanics = s.mechanics?.length ? s.mechanics : [s.mechanic];
  return [
    nameClause(s.name, Boolean(s.nameNot)),
    colorClause("id", s.idColors, s.idLogic),
    ...(s.idColorsNot ?? []).map((c) => (c === "C" ? "-id:c" : `-id>=${c}`)),
    colorClause("c", s.cardColors, s.cardLogic),
    ...(s.cardColorsNot ?? []).map((c) => `-c:${c === "C" ? "c" : c}`),
    joined(s.types.map(typeTerm), s.typeLogic),
    ...(s.typesNot ?? []).map((t) => `-${typeTerm(t)}`),
    s.isCommander ? "is:commander" : s.notCommander ? "-is:commander" : "",
    joined(s.oracle.map(oracleTerm), s.oracleLogic),
    ...(s.oracleNot ?? []).map((t) => `-${oracleTerm(t)}`),
    ...s.stats.map((chip) => `${chip.not ? "-" : ""}${chip.field}${chip.op}${chip.value}`),
    ...mechanics
      .map((m) => m.trim())
      .filter(Boolean)
      .map((m) => (m.startsWith("-") ? `-mech:${m.slice(1)}` : `mech:${m}`)),
  ]
    .filter(Boolean)
    .join(" ");
}

export function encodeSimpleState(s: SimpleState): string {
  return btoa(encodeURIComponent(JSON.stringify(s)));
}

export function decodeSimpleState(raw: string): SimpleState | null {
  try {
    return JSON.parse(decodeURIComponent(atob(raw))) as SimpleState;
  } catch {
    return null;
  }
}
