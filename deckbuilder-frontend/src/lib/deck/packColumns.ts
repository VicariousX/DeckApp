/** A group's heading takes about as much height as this many cards. */
const HEADING = 1.2;

/** Deals groups into at most `count` columns, each to the shortest so far, keeping their order. */
export function packColumns<T extends { rows: number }>(items: T[], count: number): T[][] {
  const columns = Array.from({ length: Math.min(Math.max(1, count), items.length) }, () => ({
    height: 0,
    items: [] as T[],
  }));
  for (const item of items) {
    const shortest = columns.reduce((best, column) => (column.height < best.height ? column : best));
    shortest.items.push(item);
    shortest.height += item.rows + HEADING;
  }
  return columns.map((column) => column.items);
}
