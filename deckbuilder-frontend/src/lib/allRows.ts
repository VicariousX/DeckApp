/** Supabase answers with at most this many rows and doesn't say that it left some out. */
const PAGE = 1000;
/** Ids that fit in one request address. */
const IDS = 100;

type Reply<T> = { data: T[] | null; error: { message: string } | null };

/** Every row of a query. `page` must put the rows in a fixed order, or pages can overlap and miss some. */
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<Reply<unknown>>): Promise<{ rows: T[]; error: string | null }> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) return { rows: [], error: error.message };
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) return { rows, error: null };
  }
}

/** Every row that belongs to one of these ids, a part of the ids at a time. */
export async function rowsForIds<T>(
  ids: string[],
  page: (ids: string[], from: number, to: number) => PromiseLike<Reply<unknown>>
): Promise<{ rows: T[]; error: string | null }> {
  const parts: string[][] = [];
  for (let at = 0; at < ids.length; at += IDS) parts.push(ids.slice(at, at + IDS));
  const found = await Promise.all(parts.map((part) => allRows<T>((from, to) => page(part, from, to))));
  return { rows: found.flatMap((part) => part.rows), error: found.find((part) => part.error)?.error ?? null };
}
