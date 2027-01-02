/**
 * An in-memory stand-in for the Supabase REST API, at the level of HTTP requests.
 * It covers the filters, writes, unique keys and cascades the deck tables rely on.
 */

export type Row = Record<string, unknown>;

export type FakeRequest = {
  method: string;
  table: string;
  params: URLSearchParams;
  body: unknown;
};

type Reply = { status: number; body: unknown };

type TableRules = {
  key: string[];
  unique: string[][];
  defaults: () => Row;
};

let ids = 0;

/** Ids sort in the order they were made, so failures are easy to read. */
export function nextId() {
  ids += 1;
  return `00000000-0000-4000-9000-${String(ids).padStart(12, "0")}`;
}

const STAMP = "2026-12-01T00:00:00.000Z";

const RULES: Record<string, TableRules> = {
  deck_cards: {
    key: ["id"],
    unique: [["deck_id", "oracle_id", "board"]],
    defaults: () => ({ id: nextId(), type_line: "", mana_cost: null, cmc: null, quantity: 1, board: "main", sort_order: 0, notes: null, color_identity: null, created_at: STAMP, updated_at: STAMP }),
  },
  deck_tags: {
    key: ["id"],
    unique: [["deck_id", "name"]],
    defaults: () => ({ id: nextId(), color: "#888888", profile_tag_id: null, created_at: STAMP }),
  },
  deck_card_tags: { key: ["deck_card_id", "tag_id"], unique: [], defaults: () => ({}) },
  deck_extras: { key: ["deck_id"], unique: [], defaults: () => ({ parent_id: null, tokens: null }) },
  deck_history: { key: ["deck_id", "at"], unique: [], defaults: () => ({ label: "" }) },
  suggestion_feedback: { key: ["user_id", "theme", "oracle_id"], unique: [], defaults: () => ({ beside: [], created_at: STAMP }) },
};

const CASCADES: { from: string; to: string; column: string }[] = [
  { from: "deck_cards", to: "deck_card_tags", column: "deck_card_id" },
  { from: "deck_tags", to: "deck_card_tags", column: "tag_id" },
  { from: "decks", to: "deck_extras", column: "deck_id" },
  { from: "decks", to: "deck_history", column: "deck_id" },
];

const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);

function matches(row: Row, params: URLSearchParams) {
  for (const [column, raw] of params) {
    if (RESERVED.has(column)) continue;
    const value = String(row[column] ?? "null");
    if (raw.startsWith("eq.")) {
      if (value !== raw.slice(3)) return false;
    } else if (raw.startsWith("in.(")) {
      const wanted = raw.slice(4, -1).split(",").map((item) => item.replace(/^"|"$/g, ""));
      if (!wanted.includes(value)) return false;
    } else {
      throw new Error(`fakeSupabase does not know the filter ${column}=${raw}`);
    }
  }
  return true;
}

function sameOn(a: Row, b: Row, columns: string[]) {
  return columns.every((column) => a[column] != null && a[column] === b[column]);
}

function duplicate(columns: string[]): Reply {
  return {
    status: 409,
    body: { code: "23505", message: `duplicate key value violates unique constraint (${columns.join(", ")})`, details: null, hint: null },
  };
}

export class FakeSupabase {
  tables: Record<string, Row[]> = {};
  log: FakeRequest[] = [];
  /** Who is asking, null for a signed-out visitor. Leave undefined to skip the read rules. */
  viewer: string | null | undefined = undefined;
  /** Runs before each request is applied. Return a reply to answer in its place, or throw to drop the connection. */
  before: (request: FakeRequest) => Promise<Reply | void> | Reply | void = () => {};
  /** Runs after a request is applied and before its answer arrives. */
  after: (request: FakeRequest) => Promise<void> | void = () => {};

  rows(table: string): Row[] {
    return (this.tables[table] ??= []);
  }

  writes(table?: string) {
    return this.log.filter((item) => item.method !== "GET" && (!table || item.table === table));
  }

  async handle(method: string, url: string, headers: Record<string, string>, bodyText: string | null): Promise<Reply> {
    const parsed = new URL(url);
    const table = parsed.pathname.split("/").pop() ?? "";
    const request: FakeRequest = {
      method,
      table,
      params: parsed.searchParams,
      body: bodyText ? JSON.parse(bodyText) : null,
    };
    this.log.push(request);
    const instead = await this.before(request);
    if (instead) return instead;
    const reply = this.apply(request, headers.prefer ?? "");
    const copy = structuredClone(reply);
    await this.after(request);
    if (copy.status < 300 && (headers.accept ?? "").includes("vnd.pgrst.object")) {
      const list = copy.body as Row[];
      if (list.length !== 1) {
        return { status: 406, body: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: null, hint: null } };
      }
      return { status: copy.status, body: list[0] };
    }
    return copy;
  }

  private clash(table: string, row: Row, self?: Row): string[] | null {
    const rules = RULES[table];
    if (!rules) return null;
    for (const columns of [rules.key, ...rules.unique]) {
      if (this.rows(table).some((other) => other !== self && sameOn(other, row, columns))) return columns;
    }
    return null;
  }

  /** The select policies in supabase/migrations/20260911_decks.sql. */
  private readable(table: string, row: Row): boolean {
    if (this.viewer === undefined) return true;
    if (table === "decks") return row.is_public === true || (this.viewer !== null && row.user_id === this.viewer);
    if (table === "deck_cards" || table === "deck_tags") {
      return this.rows("decks").some((deck) => deck.id === row.deck_id && this.readable("decks", deck));
    }
    if (table === "deck_card_tags") {
      return this.rows("deck_cards").some((card) => card.id === row.deck_card_id && this.readable("deck_cards", card));
    }
    return true;
  }

  private missingParent(table: string, row: Row) {
    return CASCADES.some(
      (link) => link.to === table && !this.rows(link.from).some((parent) => parent.id === row[link.column])
    );
  }

  private apply(request: FakeRequest, prefer: string): Reply {
    const { method, table, params, body } = request;
    if (method === "GET") {
      let list = this.rows(table).filter((row) => matches(row, params) && this.readable(table, row));
      const order = (params.get("order") ?? "").split(",").filter(Boolean).reverse();
      for (const part of order) {
        const [column, dir] = part.split(".");
        const sign = dir === "desc" ? -1 : 1;
        list = [...list].sort((a, b) => {
          const x = a[column] as string | number;
          const y = b[column] as string | number;
          return x === y ? 0 : (x < y ? -1 : 1) * sign;
        });
      }
      const offset = Number(params.get("offset") ?? 0);
      // Supabase never gives more than 1,000 rows at once, and doesn't say so.
      return { status: 200, body: list.slice(offset, offset + Math.min(1000, Number(params.get("limit") ?? 1000))) };
    }
    if (method === "POST") {
      const rows = (Array.isArray(body) ? body : [body]) as Row[];
      const undo = this.rows(table).map((row) => ({ ...row }));
      const merge = prefer.includes("resolution=merge-duplicates");
      const target = params.get("on_conflict")?.split(",") ?? RULES[table]?.key ?? ["id"];
      const out: Row[] = [];
      for (const input of rows) {
        const hit = merge ? this.rows(table).find((row) => sameOn(row, input, target)) : undefined;
        const row = hit ?? { ...RULES[table]?.defaults(), ...(RULES[table] ? {} : { id: nextId() }), ...input };
        if (hit) Object.assign(hit, input);
        const columns = this.clash(table, row, hit);
        if (columns) {
          this.tables[table] = undo;
          return duplicate(columns);
        }
        if (this.missingParent(table, row)) {
          this.tables[table] = undo;
          return { status: 409, body: { code: "23503", message: `insert on ${table} violates foreign key constraint`, details: null, hint: null } };
        }
        if (!hit) this.rows(table).push(row);
        out.push(row);
      }
      return { status: 201, body: out };
    }
    const hits = this.rows(table).filter((row) => matches(row, params));
    if (method === "PATCH") {
      for (const row of hits) {
        const next = { ...row, ...(body as Row) };
        const columns = this.clash(table, next, row);
        if (columns) return duplicate(columns);
        Object.assign(row, next);
      }
      return { status: 200, body: hits };
    }
    if (method === "DELETE") {
      this.tables[table] = this.rows(table).filter((row) => !hits.includes(row));
      for (const link of CASCADES.filter((item) => item.from === table)) {
        const gone = new Set(hits.map((row) => row.id));
        this.tables[link.to] = this.rows(link.to).filter((row) => !gone.has(row[link.column]));
      }
      return { status: 200, body: hits };
    }
    throw new Error(`fakeSupabase does not know ${method}`);
  }

  /** A replacement for window.fetch. Anything that is not Supabase gets an empty answer. */
  fetch: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.includes("/rest/v1/")) {
      return new Response(JSON.stringify({ data: [], error: "Not found" }), { status: 404 });
    }
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    const signal = init?.signal;
    const work = this.handle(init?.method ?? "GET", url, headers, (init?.body as string | undefined) ?? null);
    const reply = await (signal
      ? Promise.race([
          work,
          new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(new TypeError("Failed to fetch")))),
        ])
      : work);
    return new Response(JSON.stringify(reply.body), {
      status: reply.status,
      headers: { "content-type": "application/json" },
    });
  };
}

/** A gate that holds requests until it is opened. */
export function gate() {
  let open = () => {};
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open: () => open() };
}
