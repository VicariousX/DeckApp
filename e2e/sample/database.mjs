import { execFile } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { promisify } from "node:util";
import pg from "pg";
import { DB_PORT, REST_PORT } from "./ports.mjs";

const run = promisify(execFile);
const docker = (...args) => run("docker", args);

const NETWORK = "deckapp-e2e";
const DB = "deckapp-e2e-db";
const REST = "deckapp-e2e-rest";
const root = new URL("../../", import.meta.url);

/** 20261124_mark_edit.sql makes this trigger. It was taken off the live database right after, because it stopped marks from being changed. */
const NOT_LIVE = "drop trigger if exists guard_mark_edit on public.card_mechanic_marks";

export const JWT_SECRET = "sample-data-only-never-used-outside-the-tests";

/**
 * An empty database built from this repository's own migrations, with the same program in front
 * of it that Supabase uses (PostgREST). So table rules, unique keys and triggers are the real ones.
 */
export async function startDatabase() {
  await stopDatabase();
  await docker("network", "create", NETWORK);
  await docker(
    "run", "-d", "--rm", "--name", DB, "--network", NETWORK, "-p", `127.0.0.1:${DB_PORT}:5432`,
    "--tmpfs", "/var/lib/postgresql/data", "-e", "POSTGRES_PASSWORD=sample",
    "postgres:16-alpine", "-c", "fsync=off", "-c", "wal_level=logical"
  );
  const db = await connect();
  await db.query(await readFile(new URL("before.sql", import.meta.url), "utf8"));
  await migrate(db);
  await db.query(NOT_LIVE);
  await docker(
    "run", "-d", "--rm", "--name", REST, "--network", NETWORK, "-p", `127.0.0.1:${REST_PORT}:3000`,
    "-e", `PGRST_DB_URI=postgres://authenticator:sample@${DB}:5432/postgres`,
    "-e", "PGRST_DB_SCHEMAS=public", "-e", "PGRST_DB_ANON_ROLE=anon", "-e", "PGRST_DB_MAX_ROWS=1000",
    "-e", `PGRST_JWT_SECRET=${JWT_SECRET}`,
    "postgrest/postgrest:v13.0.7"
  );
  await until(async () => (await fetch(`http://127.0.0.1:${REST_PORT}/decks?limit=1`)).ok, "PostgREST");
  return db;
}

export async function stopDatabase() {
  await docker("rm", "-f", REST, DB).catch(() => {});
  await docker("network", "rm", NETWORK).catch(() => {});
}

async function connect() {
  let db;
  await until(async () => {
    const next = new pg.Client({ host: "127.0.0.1", port: DB_PORT, user: "postgres", password: "sample", database: "postgres" });
    next.on("error", () => {});
    try {
      await next.connect();
      db = next;
      return true;
    } catch {
      return false;
    }
  }, "Postgres");
  return db;
}

async function until(ready, what) {
  for (let tries = 0; tries < 150; tries += 1) {
    if (await ready().catch(() => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`${what} did not start.`);
}

/** Runs every migration by date. Files of one date don't say their order, so one that needs another waits for it. */
async function migrate(db) {
  const files = [];
  for (const folder of ["supabase/migrations/", "deckbuilder-backend/sql/"]) {
    for (const name of await readdir(new URL(folder, root))) {
      if (name.endsWith(".sql")) files.push({ name, url: new URL(folder + name, root) });
    }
  }
  const days = Map.groupBy(files.sort((a, b) => a.name.localeCompare(b.name)), (file) => file.name.split("_")[0]);
  for (const day of days.values()) {
    let waiting = day;
    while (waiting.length) {
      const failed = [];
      for (const file of waiting) {
        try {
          await db.query(await readFile(file.url, "utf8"));
        } catch (error) {
          await db.query("rollback");
          failed.push({ ...file, error });
        }
      }
      if (failed.length === waiting.length) {
        throw new Error(failed.map((file) => `${file.name}: ${file.error.message}`).join("\n"));
      }
      waiting = failed;
    }
  }
}
