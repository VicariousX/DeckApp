import type { CatalogMeta } from "./types";
import type { ScryfallCard } from "../../types/scryfallCard";

export type CatalogRuling = {
  object: "ruling";
  oracle_id?: string;
  source?: string;
  published_at?: string;
  comment: string;
};

const DB_NAME = "deckapp-catalog";
const DB_VERSION = 1;

export function openCatalogDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("meta")) {
        db.createObjectStore("meta", { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains("cards")) {
        const cards = db.createObjectStore("cards", { keyPath: "id" });
        cards.createIndex("oracle_id", "oracle_id", { unique: false });
        cards.createIndex("name_lc", "name_lc", { unique: false });
      }
      if (!db.objectStoreNames.contains("rulings")) {
        const rulings = db.createObjectStore("rulings", {
          keyPath: "nid",
          autoIncrement: true,
        });
        rulings.createIndex("oracle_id", "oracle_id", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function readMeta(): Promise<CatalogMeta | null> {
  const db = await openCatalogDb();
  try {
    return await new Promise((resolve, reject) => {
      const req = db.transaction("meta").objectStore("meta").get("catalog");
      req.onsuccess = () => resolve((req.result as CatalogMeta) ?? null);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function writeMeta(meta: CatalogMeta): Promise<void> {
  const db = await openCatalogDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("meta", "readwrite");
      tx.objectStore("meta").put({ ...meta, key: "catalog" });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function clearCatalog(): Promise<void> {
  const db = await openCatalogDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["meta", "cards", "rulings"], "readwrite");
      tx.objectStore("meta").clear();
      tx.objectStore("cards").clear();
      tx.objectStore("rulings").clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function getCardById(id: string): Promise<ScryfallCard | null> {
  const db = await openCatalogDb();
  try {
    return await new Promise((resolve, reject) => {
      const req = db
        .transaction("cards")
        .objectStore("cards")
        .get(id.toLowerCase());
      req.onsuccess = () => resolve((req.result as ScryfallCard) ?? null);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

const EXTRA_LAYOUTS = new Set(["token", "double_faced_token", "emblem", "art_series"]);

/** A token or art card can share its name with a real card. The real one is meant. */
function preferPlayable(cards: ScryfallCard[]): ScryfallCard | null {
  return cards.find((card) => !EXTRA_LAYOUTS.has(card.layout ?? "")) ?? cards[0] ?? null;
}

export async function getCardByName(name: string): Promise<ScryfallCard | null> {
  return (await getCardsByNames([name]))[0] ?? null;
}

/** One card for each name the catalog knows, read in a single transaction. */
export async function getCardsByNames(names: string[]): Promise<ScryfallCard[]> {
  const keys = [...new Set(names.map((name) => name.trim().toLowerCase()).filter(Boolean))];
  if (!keys.length) return [];
  const db = await openCatalogDb();
  try {
    const idx = db.transaction("cards").objectStore("cards").index("name_lc");
    const found = await Promise.all(
      keys.map(
        (key) =>
          new Promise<ScryfallCard | null>((resolve, reject) => {
            const exact = idx.getAll(key);
            exact.onerror = () => reject(exact.error);
            exact.onsuccess = () => {
              if (exact.result.length) return resolve(preferPlayable(exact.result as ScryfallCard[]));
              // "Fire" is filed under "fire // ice".
              const faces = idx.getAll(IDBKeyRange.bound(`${key} // `, `${key} // \uffff`));
              faces.onerror = () => reject(faces.error);
              faces.onsuccess = () => resolve(preferPlayable(faces.result as ScryfallCard[]));
            };
          })
      )
    );
    return found.filter((card) => card !== null);
  } finally {
    db.close();
  }
}

export async function getPrintsByOracle(
  oracleId: string
): Promise<ScryfallCard[]> {
  const key = oracleId.toLowerCase();
  const db = await openCatalogDb();
  try {
    return await new Promise((resolve, reject) => {
      const idx = db
        .transaction("cards")
        .objectStore("cards")
        .index("oracle_id");
      const req = idx.getAll(key);
      req.onsuccess = () => resolve((req.result as ScryfallCard[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

/** One printable card per oracle id, from the local catalog. */
export async function getPreferredPrintsByOracle(
  oracleIds: string[]
): Promise<Map<string, ScryfallCard>> {
  const out = new Map<string, ScryfallCard>();
  const keys = [...new Set(oracleIds.map((id) => id.toLowerCase()).filter(Boolean))];
  if (!keys.length) return out;
  const db = await openCatalogDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const idx = db.transaction("cards").objectStore("cards").index("oracle_id");
      let left = keys.length;
      for (const key of keys) {
        const req = idx.getAll(key);
        req.onsuccess = () => {
          const prints = (req.result as ScryfallCard[]) ?? [];
          const pick = prints.find((c) => c.image_uris?.normal || c.card_faces?.[0]?.image_uris?.normal) ?? prints[0];
          if (pick) out.set(key, pick);
          if (--left === 0) resolve();
        };
        req.onerror = () => reject(req.error);
      }
    });
  } finally {
    db.close();
  }
  return out;
}

export async function autocompleteLocal(
  q: string,
  limit = 20
): Promise<string[]> {
  const prefix = q.trim().toLowerCase();
  if (prefix.length < 2) return [];
  const db = await openCatalogDb();
  try {
    return await new Promise((resolve, reject) => {
      const idx = db
        .transaction("cards")
        .objectStore("cards")
        .index("name_lc");
      const range = IDBKeyRange.bound(prefix, prefix + "\uffff");
      const req = idx.openCursor(range);
      const names: string[] = [];
      const seen = new Set<string>();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor || names.length >= limit) {
          resolve(names);
          return;
        }
        const row = cursor.value as { name?: string; name_lc?: string };
        const label = row.name || row.name_lc || "";
        if (label && !seen.has(label)) {
          seen.add(label);
          names.push(label);
        }
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export type CatalogSuggestion = {
  id: string;
  oracle_id: string;
  name: string;
  mana_cost: string | null;
  type_line: string;
  cmc: number | null;
  color_identity: string[] | null;
  image: string | null;
  oracle_text: string | null;
};

/** One printing per name, with the fields the add row shows. */
export async function suggestLocal(q: string, limit = 8): Promise<CatalogSuggestion[]> {
  const prefix = q.trim().toLowerCase();
  if (prefix.length < 2) return [];
  const db = await openCatalogDb();
  try {
    return await new Promise((resolve, reject) => {
      const idx = db.transaction("cards").objectStore("cards").index("name_lc");
      const req = idx.openCursor(IDBKeyRange.bound(prefix, prefix + "\uffff"));
      const cards: CatalogSuggestion[] = [];
      const seen = new Set<string>();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor || cards.length >= limit) {
          resolve(cards);
          return;
        }
        const row = cursor.value as CatalogSuggestion & {
          name_lc?: string;
          image_uris?: { normal?: string; small?: string } | null;
          card_faces?: { image_uris?: { normal?: string; small?: string } | null; oracle_text?: string }[] | null;
          oracle_text?: string | null;
        };
        const name = row.name || "";
        const key = name.toLowerCase();
        if (name && !seen.has(key)) {
          seen.add(key);
          cards.push({
            id: row.id,
            oracle_id: (row.oracle_id || row.id || "").toLowerCase(),
            name,
            mana_cost: row.mana_cost ?? null,
            type_line: row.type_line ?? "",
            cmc: typeof row.cmc === "number" ? row.cmc : null,
            color_identity: Array.isArray(row.color_identity) ? row.color_identity : null,
            image:
              row.image_uris?.normal ||
              row.image_uris?.small ||
              row.card_faces?.[0]?.image_uris?.normal ||
              row.card_faces?.[0]?.image_uris?.small ||
              null,
            oracle_text: row.oracle_text || row.card_faces?.map((face) => face.oracle_text).filter(Boolean).join("\n") || null,
          });
        }
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function getRulingsByOracle(
  oracleId: string
): Promise<CatalogRuling[]> {
  const key = oracleId.toLowerCase();
  const db = await openCatalogDb();
  try {
    return await new Promise((resolve, reject) => {
      const idx = db
        .transaction("rulings")
        .objectStore("rulings")
        .index("oracle_id");
      const req = idx.getAll(key);
      req.onsuccess = () => {
        const rows = (req.result as CatalogRuling[]) ?? [];
        resolve(
          rows.map((r) => ({
            object: "ruling" as const,
            oracle_id: r.oracle_id,
            source: r.source,
            published_at: r.published_at,
            comment: r.comment ?? "",
          }))
        );
      };
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

let readyCache: boolean | null = null;

export async function catalogReady(): Promise<boolean> {
  if (readyCache != null) return readyCache;
  const meta = await readMeta();
  readyCache = Boolean(meta && meta.card_count > 0);
  return readyCache;
}

export function setCatalogReadyCache(ready: boolean): void {
  readyCache = ready;
}
