import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { JWT_SECRET, startDatabase, stopDatabase } from "./database.mjs";
import { answerCards } from "./cards.mjs";
import { PUBLIC_KEY, REST_PORT, SERVER_PORT } from "./ports.mjs";

/**
 * Stands in for Supabase and DeckApp's own API:
 *   /rest/v1  the sample database, see database.mjs
 *   /auth/v1  accounts that exist until this stops. Signing up is enough, no email is sent.
 *   /api      a dozen real cards, see cards.mjs
 */

const HOUR = 3600;
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const sign = (text) => createHmac("sha256", JWT_SECRET).update(text).digest("base64url");

function tokenFor(user) {
  const now = Math.floor(Date.now() / 1000);
  const text = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: user.id, email: user.email, role: "authenticated", aud: "authenticated", iat: now, exp: now + HOUR })}`;
  return `${text}.${sign(text)}`;
}

function readToken(header) {
  const [head, body, mark] = (header ?? "").replace(/^Bearer /i, "").split(".");
  const wanted = Buffer.from(sign(`${head}.${body}`));
  const given = Buffer.from(mark ?? "");
  if (wanted.length !== given.length || !timingSafeEqual(wanted, given)) return null;
  const claims = JSON.parse(Buffer.from(body, "base64url").toString());
  return claims.exp * 1000 > Date.now() ? claims : null;
}

const people = new Map();
const refreshTokens = new Map();

const shape = (user) => ({
  id: user.id,
  aud: "authenticated",
  role: "authenticated",
  email: user.email,
  app_metadata: { provider: "email" },
  user_metadata: user.data,
  created_at: user.created_at,
});

function sessionFor(user) {
  const refresh_token = randomUUID();
  refreshTokens.set(refresh_token, user);
  return {
    access_token: tokenFor(user),
    token_type: "bearer",
    expires_in: HOUR,
    expires_at: Math.floor(Date.now() / 1000) + HOUR,
    refresh_token,
    user: shape(user),
  };
}

async function answerAuth(db, method, url, headers, text) {
  const body = text ? JSON.parse(text) : {};
  const path = url.pathname.replace("/auth/v1", "");
  if (path === "/signup") {
    if (people.has(body.email)) return { status: 422, body: { code: "user_already_exists", msg: "User already registered" } };
    const user = { id: randomUUID(), email: body.email, password: body.password, data: body.data ?? {}, created_at: new Date().toISOString() };
    await db.query("insert into auth.users (id, email) values ($1, $2)", [user.id, user.email]);
    people.set(user.email, user);
    return { status: 200, body: sessionFor(user) };
  }
  if (path === "/token") {
    const user = url.searchParams.get("grant_type") === "refresh_token" ? refreshTokens.get(body.refresh_token) : people.get(body.email);
    const allowed = user && (body.refresh_token || user.password === body.password);
    if (!allowed) return { status: 400, body: { code: "invalid_credentials", msg: "Invalid login credentials" } };
    return { status: 200, body: sessionFor(user) };
  }
  if (path === "/logout") return { status: 204 };
  const claims = readToken(headers.authorization);
  const user = claims && people.get(claims.email);
  if (path !== "/user" || !user) return { status: 401, body: { code: "bad_jwt", msg: "invalid JWT" } };
  if (method === "PUT") Object.assign(user.data, body.data);
  return { status: 200, body: shape(user) };
}

async function passToDatabase(method, url, headers, text) {
  const send = { ...headers };
  for (const name of ["host", "connection", "content-length", "accept-encoding", "origin", "referer"]) delete send[name];
  // Signed-out visitors send the public key where a signed-in person's token would be.
  if (send.authorization === `Bearer ${PUBLIC_KEY}`) delete send.authorization;
  const reply = await fetch(`http://127.0.0.1:${REST_PORT}${url.pathname.replace("/rest/v1", "")}${url.search}`, { method, headers: send, body: text || undefined });
  const keep = ["content-type", "content-range", "preference-applied"].filter((name) => reply.headers.has(name));
  return { status: reply.status, headers: Object.fromEntries(keep.map((name) => [name, reply.headers.get(name)])), raw: await reply.text() };
}

const db = await startDatabase().catch(async (error) => {
  await stopDatabase();
  throw error;
});

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://sample");
  const open = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*",
    "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE",
    "access-control-expose-headers": "content-range",
  };
  if (req.method === "OPTIONS") return res.writeHead(204, open).end();
  try {
    let text = "";
    for await (const chunk of req) text += chunk;
    const reply = url.pathname.startsWith("/rest/v1/")
      ? await passToDatabase(req.method, url, req.headers, text)
      : url.pathname.startsWith("/auth/v1/")
        ? await answerAuth(db, req.method, url, req.headers, text)
        : answerCards(req.method, url, text);
    res.writeHead(reply.status, { "content-type": "application/json", ...reply.headers, ...open });
    res.end(reply.raw ?? (reply.body === undefined ? undefined : JSON.stringify(reply.body)));
  } catch (error) {
    console.error(`${req.method} ${req.url}`, error);
    res.writeHead(500, { "content-type": "application/json", ...open }).end(JSON.stringify({ message: String(error) }));
  }
});
server.listen(SERVER_PORT, "127.0.0.1", () => console.log(`Sample data is ready on http://127.0.0.1:${SERVER_PORT}`));

let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    if (stopping) return;
    stopping = true;
    await stopDatabase();
    process.exit(0);
  });
}
