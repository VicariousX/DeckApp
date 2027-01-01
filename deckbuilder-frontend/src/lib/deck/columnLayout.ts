import type { ListColumnLayout } from "../deckPreferences";

/** Take a layout from one version of a step to the other, keeping what else has changed since. */
export function stepLayout(now: ListColumnLayout, from: ListColumnLayout, to: ListColumnLayout): ListColumnLayout {
  const placement = { ...now.placement };
  for (const id of new Set([...Object.keys(from.placement), ...Object.keys(to.placement)])) {
    if (from.placement[id] === to.placement[id]) continue;
    if (to.placement[id]) placement[id] = to.placement[id];
    else delete placement[id];
  }
  const ids = (layout: ListColumnLayout) => layout.columns.map((column) => column.id);
  if (ids(from).join("\n") === ids(to).join("\n")) return { columns: now.columns, placement };
  const mentioned = new Set([...ids(from), ...ids(to)]);
  const columns = [
    ...to.columns.map((column) => now.columns.find((item) => item.id === column.id) ?? column),
    ...now.columns.filter((column) => !mentioned.has(column.id)),
  ];
  return { columns: columns.length ? columns : now.columns, placement };
}
