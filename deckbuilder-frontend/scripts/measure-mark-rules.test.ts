import { readFileSync, writeFileSync } from "node:fs";
import { it } from "vitest";
import { readCard } from "../src/lib/mechanics/checker/check";
import type { CheckCard } from "../src/lib/mechanics/checker/text";
import type { Agency } from "../src/lib/mechanics/catalog";

/** Not a test of the app: it measures the rules again. src/lib/mechanics/checker/README.md says when and how. */
const folder = process.env.MARK_DATA;

it.skipIf(!folder)("measures how often each rule agrees with the marks", { timeout: 300_000 }, () => {
  const read = (name: string) => JSON.parse(readFileSync(`${folder}/${name}`, "utf8"));
  const marks = new Map<string, Map<string, Agency>>();
  for (const [card, mark, relation] of read("marks.json") as [string, string, Agency][]) marks.set(card, (marks.get(card) ?? new Map()).set(mark, relation));

  const agree = new Map<string, [number, number]>();
  for (const card of read("cards.json") as CheckCard[]) {
    const now = marks.get(card.id);
    const readings = new Map(readCard(card).flatMap((reading) => (reading.role ? [[`${reading.rule} ${reading.mark} ${reading.role}`, reading] as const] : [])));
    for (const { rule, mark, role } of readings.values()) {
      const seen = agree.get(rule) ?? [0, 0];
      const has = now?.get(mark);
      seen[1] += 1;
      if (has === role || has === "both") seen[0] += 1;
      agree.set(rule, seen);
    }
  }

  const parts = [...agree].sort(([a], [b]) => (a < b ? -1 : 1)).map(([rule, seen]) => `${JSON.stringify(rule)}: [${seen.join(", ")}],`);
  const lines = [""];
  for (const part of parts) {
    if (lines.at(-1)!.length + part.length > 168) lines.push("");
    lines[lines.length - 1] += ` ${part}`;
  }
  const file = "src/lib/mechanics/checker/trust.ts";
  const day = new Date().toISOString().slice(0, 10);
  const head = readFileSync(file, "utf8").split("{\n")[0].replace(/had on \d{4}-\d\d-\d\d/, `had on ${day}`);
  writeFileSync(file, `${head}{\n${lines.map((line) => ` ${line}`).join("\n")}\n};\n`);
});
