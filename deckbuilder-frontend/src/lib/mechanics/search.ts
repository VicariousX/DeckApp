import type { Agency } from "./catalog";
import { mechanicById } from "./catalog";

export type MechTerm = {
  id: string;
  relation?: Agency;
};

/** One alternative of a search. Everything in it has to hold. */
export type SearchBranch = {
  include: MechTerm[];
  exclude: MechTerm[];
  /** Scryfall conditions without any mechanic marks. */
  parts: string[];
};

export type SearchPlan =
  /** No marks involved, or marks only leave cards out of a normal Scryfall search. */
  | { kind: "live"; query: string; exclude: MechTerm[] }
  /** Marks decide which cards can match, so results are gathered up front. */
  | { kind: "collect"; branches: SearchBranch[] }
  | { kind: "error"; message: string };

type Node =
  | { t: "raw"; text: string }
  | { t: "mech"; term: MechTerm }
  | { t: "not"; item: Node }
  | { t: "and" | "or"; items: Node[] };

type Tok = { t: "lp" | "rp" | "or" | "and" | "not" } | { t: "word"; text: string };

/** Scryfall needs some condition; every card has a mana value of 0 or more. */
export const MATCH_ALL = "mv>=0";
const MAX_BRANCHES = 16;
const HAS_MECH = /(?:^|[\s(-])mech[:=]/i;

class PlanError extends Error {}

function asRelation(raw: string | undefined): Agency | undefined {
  if (!raw) return undefined;
  const v = raw.toLowerCase();
  if (v === "cause" || v === "producer") return "cause";
  if (v === "benefit" || v === "payoff") return "benefit";
  if (v === "both") return "both";
  return undefined;
}

function tokenize(q: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < q.length) {
    const c = q[i];
    if (/\s/.test(c)) i += 1;
    else if (c === "(" || c === ")") {
      out.push({ t: c === "(" ? "lp" : "rp" });
      i += 1;
    } else if (c === "-" && i + 1 < q.length && !/\s/.test(q[i + 1])) {
      out.push({ t: "not" });
      i += 1;
    } else {
      const start = i;
      while (i < q.length && !/[\s()]/.test(q[i])) {
        const quoted = q[i] === '"' || (q[i] === "/" && /[:=]/.test(q[i - 1] ?? ""));
        if (quoted) {
          const close = q[i];
          i += 1;
          while (i < q.length && q[i] !== close) i += q[i] === "\\" ? 2 : 1;
        }
        i += 1;
      }
      const text = q.slice(start, i);
      const low = text.toLowerCase();
      if (low === "or" || low === "and") out.push({ t: low });
      else out.push({ t: "word", text });
    }
  }
  return out;
}

function leaf(text: string): Node {
  if (!/^mech[:=]/i.test(text)) return { t: "raw", text };
  const [id, relation] = text.slice(5).replace(/"/g, "").toLowerCase().split(":");
  const def = mechanicById(id);
  if (!def) throw new PlanError(`DeckApp has no mechanic called "${id}".`);
  if (relation && !asRelation(relation)) {
    throw new PlanError(`"${relation}" is not a mechanic relation. Use cause, benefit, or both.`);
  }
  return { t: "mech", term: { id: def.id, relation: asRelation(relation) } };
}

function parse(q: string): Node {
  const tokens = tokenize(q);
  let i = 0;
  const unreadable = () => new PlanError("Could not read this search. Check the parentheses and the words around “or”.");

  function unary(): Node {
    const tok = tokens[i];
    i += 1;
    if (tok?.t === "not") return { t: "not", item: unary() };
    if (tok?.t === "word") return leaf(tok.text);
    if (tok?.t !== "lp") throw unreadable();
    const inner = orExpr();
    if (tokens[i]?.t !== "rp") throw unreadable();
    i += 1;
    return inner;
  }

  function andExpr(): Node {
    const items = [unary()];
    while (tokens[i] && tokens[i].t !== "or" && tokens[i].t !== "rp") {
      if (tokens[i].t === "and") i += 1;
      items.push(unary());
    }
    return items.length > 1 ? { t: "and", items } : items[0];
  }

  function orExpr(): Node {
    const items = [andExpr()];
    while (tokens[i]?.t === "or") {
      i += 1;
      items.push(andExpr());
    }
    return items.length > 1 ? { t: "or", items } : items[0];
  }

  const root = orExpr();
  if (i !== tokens.length) throw unreadable();
  return root;
}

function hasMech(node: Node): boolean {
  if (node.t === "mech") return true;
  if (node.t === "raw") return false;
  return node.t === "not" ? hasMech(node.item) : node.items.some(hasMech);
}

function textOf(node: Node): string {
  if (node.t === "raw") return node.text;
  if (node.t === "not") return node.item.t === "not" ? textOf(node.item.item) : `-${textOf(node.item)}`;
  if (node.t === "mech") return "";
  return `(${node.items.map(textOf).join(node.t === "or" ? " or " : " ")})`;
}

function merge(a: SearchBranch, b: SearchBranch): SearchBranch {
  return {
    include: [...a.include, ...b.include],
    exclude: [...a.exclude, ...b.exclude],
    parts: [...a.parts, ...b.parts],
  };
}

function tooMany(): PlanError {
  return new PlanError("This search combines too many alternatives. Remove some of the “or” groups.");
}

/** Rewrites the tree as a list of alternatives, moving "not" down to single conditions. */
function branchesOf(node: Node, negate: boolean): SearchBranch[] {
  if (node.t === "not") return branchesOf(node.item, !negate);
  if (node.t === "mech") {
    return [{ include: negate ? [] : [node.term], exclude: negate ? [node.term] : [], parts: [] }];
  }
  const splits = node.t === "and" && !negate;
  if (!hasMech(node) && !splits) {
    return [{ include: [], exclude: [], parts: [negate ? `-${textOf(node)}` : textOf(node)] }];
  }
  if (node.t === "raw") return [];
  const lists = node.items.map((item) => branchesOf(item, negate));
  if ((node.t === "or") !== negate) {
    const all = lists.flat();
    if (all.length > MAX_BRANCHES) throw tooMany();
    return all;
  }
  return lists.reduce<SearchBranch[]>(
    (acc, list) => {
      if (acc.length * list.length > MAX_BRANCHES) throw tooMany();
      return acc.flatMap((a) => list.map((b) => merge(a, b)));
    },
    [{ include: [], exclude: [], parts: [] }]
  );
}

/** Decides how to run a query that may mix Scryfall syntax with `mech:` marks. */
export function planSearch(q: string): SearchPlan {
  const query = q.trim();
  if (!HAS_MECH.test(query)) return { kind: "live", query, exclude: [] };
  try {
    const root = parse(query);
    // The text can sit inside a quoted phrase, where it is not a mark.
    if (!hasMech(root)) return { kind: "live", query, exclude: [] };
    const branches = branchesOf(root, false);
    const only = branches[0];
    if (branches.length === 1 && !only.include.length) {
      return { kind: "live", query: only.parts.join(" ") || MATCH_ALL, exclude: only.exclude };
    }
    return { kind: "collect", branches };
  } catch (err) {
    if (err instanceof PlanError) return { kind: "error", message: err.message };
    throw err;
  }
}
