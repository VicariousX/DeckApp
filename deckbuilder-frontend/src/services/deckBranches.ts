import { supabase } from "../lib/supabaseClient";

export type BranchNode = {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
};

const BRANCH_KEY = "deckapp-branches";

/** The person's decks and how they are linked, once the account has answered. */
let account: { userId: string; nodes: Record<string, BranchNode> } | null = null;

/** Links the account doesn't have yet. Those made before branches moved to the account are here too. */
function readUnsaved(): Record<string, BranchNode> {
  try {
    const raw = JSON.parse(localStorage.getItem(BRANCH_KEY) || "{}") as Record<string, BranchNode | string>;
    const nodes: Record<string, BranchNode> = {};
    for (const [id, value] of Object.entries(raw)) {
      if (typeof value === "string") {
        nodes[id] = { id, name: "Branch", parentId: value, createdAt: "" };
      } else if (value && typeof value === "object" && value.parentId !== undefined) {
        nodes[id] = {
          id,
          name: value.name || "Branch",
          parentId: value.parentId,
          createdAt: value.createdAt || "",
        };
      }
    }
    return nodes;
  } catch {
    return {};
  }
}

function writeUnsaved(nodes: Record<string, BranchNode>) {
  try {
    if (Object.keys(nodes).length) localStorage.setItem(BRANCH_KEY, JSON.stringify(nodes));
    else localStorage.removeItem(BRANCH_KEY);
  } catch {
    /* The link still goes to the account. */
  }
}

function dropUnsaved(ids: string[]) {
  const nodes = readUnsaved();
  for (const id of ids) delete nodes[id];
  writeUnsaved(nodes);
}

function readNodes(): Record<string, BranchNode> {
  const unsaved = readUnsaved();
  if (!account) return unsaved;
  const nodes = { ...account.nodes };
  // Decks that were deleted, or that belong to someone else using this browser, are left out.
  for (const node of Object.values(unsaved)) {
    const mine = nodes[node.id];
    if (mine && node.parentId) nodes[node.id] = { ...mine, parentId: node.parentId };
  }
  return nodes;
}

/** Saves links this browser still holds, then reads every link from the account. */
export async function openBranches(userId: string): Promise<void> {
  const decks = await supabase.from("decks").select("id, name, created_at").eq("user_id", userId);
  if (decks.error) return;
  const nodes: Record<string, BranchNode> = {};
  for (const deck of decks.data as { id: string; name: string; created_at: string }[]) {
    nodes[deck.id] = { id: deck.id, name: deck.name, parentId: null, createdAt: deck.created_at };
  }

  const settled: string[] = [];
  for (const node of Object.values(readUnsaved())) {
    if (!nodes[node.id]) {
      // Only a name, which the account knows better.
      if (!node.parentId) settled.push(node.id);
      continue;
    }
    if (node.parentId) {
      const { error } = await supabase
        .from("deck_extras")
        .upsert({ deck_id: node.id, parent_id: node.parentId }, { onConflict: "deck_id" });
      // 23503: the deck it was branched from is gone, so there is nothing left to link to.
      if (error && error.code !== "23503") continue;
    }
    settled.push(node.id);
  }

  const links = await supabase.from("deck_extras").select("deck_id, parent_id");
  if (!links.error) {
    for (const row of links.data as { deck_id: string; parent_id: string | null }[]) {
      if (nodes[row.deck_id]) nodes[row.deck_id].parentId = row.parent_id;
    }
    dropUnsaved(settled);
  }

  // A branch of someone else's public deck. Its name is only known while that deck is public.
  const others = [...new Set(Object.values(nodes).flatMap((node) => (node.parentId && !nodes[node.parentId] ? [node.parentId] : [])))];
  if (others.length) {
    const found = await supabase.from("decks").select("id, name, created_at").in("id", others);
    const byId = new Map(((found.data ?? []) as { id: string; name: string; created_at: string }[]).map((deck) => [deck.id, deck]));
    for (const id of others) {
      const deck = byId.get(id);
      nodes[id] = { id, name: deck?.name ?? "Deck", parentId: null, createdAt: deck?.created_at ?? "" };
    }
  }
  account = { userId, nodes };
}

/** Forgets the account's links when someone else signs in. */
export function branchesFor(userId: string | null) {
  if (account && account.userId !== userId) account = null;
}

export function loadBranchParent(deckId: string): string | null {
  return readNodes()[deckId]?.parentId ?? null;
}

export function renameBranchLabel(deckId: string, name: string) {
  const label = name.trim();
  if (!label) return;
  if (account?.nodes[deckId]) account.nodes[deckId].name = label;
  const unsaved = readUnsaved();
  if (!unsaved[deckId]) return;
  unsaved[deckId].name = label;
  writeUnsaved(unsaved);
}

/** Links a new branch to the deck it came from. */
export async function saveBranch(userId: string, branch: { id: string; name: string }, parent: BranchNode): Promise<void> {
  const nodes = readUnsaved();
  nodes[parent.id] ??= parent;
  nodes[branch.id] = { id: branch.id, name: branch.name, parentId: parent.id, createdAt: new Date().toISOString() };
  writeUnsaved(nodes);
  await openBranches(userId);
}

export function hasBranches(deckId: string): boolean {
  const nodes = readNodes();
  if (nodes[deckId]?.parentId) return true;
  return Object.values(nodes).some((node) => node.parentId === deckId);
}

export function branchTree(deckId: string): BranchNode[] {
  const nodes = readNodes();
  const seen = new Set<string>();
  let cursor: string | null = deckId;
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    cursor = nodes[cursor]?.parentId ?? null;
  }
  const root = [...seen].find((id) => !nodes[id]?.parentId) ?? deckId;
  const ordered: string[] = [];
  const walk = (id: string) => {
    if (ordered.includes(id)) return;
    ordered.push(id);
    for (const node of Object.values(nodes)) {
      if (node.parentId === id) walk(node.id);
    }
  };
  walk(root);
  return ordered.map((id) => nodes[id] ?? { id, name: id === deckId ? "This deck" : "Deck", parentId: null, createdAt: "" });
}
