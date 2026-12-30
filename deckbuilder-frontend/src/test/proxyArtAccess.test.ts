import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Handler = (context: { request: Request; env: Record<string, unknown> }) => Promise<Response>;
type Functions = { onRequestPost: Handler; onRequestDelete: Handler };

// The server functions are built by Cloudflare, outside this project's type check.
const load = (path: string) => import(/* @vite-ignore */ path) as Promise<Functions>;

const OWNER = "owner-id";
const FRIEND = "friend-id";
const people: Record<string, { id: string; admin?: boolean }> = {
  "Bearer owner": { id: OWNER, admin: true },
  "Bearer friend": { id: FRIEND },
};

let database: "up" | "down";
const bucket = { put: vi.fn(), delete: vi.fn(), list: vi.fn() };
const run = vi.fn();
const env = { PROXY_ART: bucket, AI: { run }, VITE_SUPABASE_URL: "https://db.test", VITE_SUPABASE_PUBLISHABLE_KEY: "public" };

beforeEach(() => {
  vi.clearAllMocks();
  database = "up";
  bucket.list.mockResolvedValue({ objects: [{ key: "proxy/abc/front.jpg" }] });
  vi.stubGlobal("fetch", async (url: string, init: { headers: Record<string, string> }) => {
    if (database === "down") return new Response("", { status: 500 });
    const person = people[init.headers.Authorization];
    if (!person) return new Response("{}", { status: 401 });
    if (url.endsWith("/auth/v1/user")) return Response.json({ id: person.id });
    // The database only ever shows people their own row.
    return Response.json(url.includes(`user_id=eq.${person.id}`) && person.admin !== undefined ? [{ is_admin: person.admin }] : []);
  });
});
afterEach(() => vi.unstubAllGlobals());

function call(method: "POST" | "DELETE", token?: string, query = "?oracle_id=abc") {
  const headers = new Headers(token ? { Authorization: `Bearer ${token}` } : {});
  const request = new Request(`https://site.test/api/proxy-art${query}`, { method, headers });
  const form = new FormData();
  form.set("oracle_id", "abc");
  form.set("side", "design");
  form.set("design", "{}");
  request.formData = async () => form;
  return request;
}

async function answer(method: "POST" | "DELETE", token?: string, query?: string) {
  const functions = await load("../../functions/api/proxy-art.ts");
  const handler = method === "POST" ? functions.onRequestPost : functions.onRequestDelete;
  return (await handler({ request: call(method, token, query), env })).status;
}

describe.each(["POST", "DELETE"] as const)("%s /api/proxy-art", (method) => {
  it.each([
    ["nobody signed in", undefined, 401],
    ["a made-up sign-in", "forged", 401],
    ["an account that is not an admin", "friend", 403],
  ])("refuses %s and touches nothing", async (_who, token, status) => {
    expect(await answer(method, token)).toBe(status);
    expect(bucket.put).not.toHaveBeenCalled();
    expect(bucket.delete).not.toHaveBeenCalled();
  });

  it("refuses everyone while access can't be checked", async () => {
    database = "down";
    expect(await answer(method, "owner")).toBe(503);
    expect(bucket.put).not.toHaveBeenCalled();
    expect(bucket.delete).not.toHaveBeenCalled();
  });

  it("lets the admin through", async () => {
    expect(await answer(method, "owner")).toBe(200);
    expect(method === "POST" ? bucket.put : bucket.delete).toHaveBeenCalledOnce();
  });
});

it("also guards deleting a single file by its key", async () => {
  expect(await answer("DELETE", "friend", "?key=proxy/abc/front.jpg")).toBe(403);
  expect(bucket.delete).not.toHaveBeenCalled();
});

it("keeps art generation open to any account, and closed without one", async () => {
  const { onRequestPost } = await load("../../functions/api/proxy-art/generate.ts");
  expect((await onRequestPost({ request: call("POST"), env })).status).toBe(401);
  // This request has no prompt, so getting that complaint means the sign-in was accepted.
  expect((await onRequestPost({ request: call("POST", "friend"), env })).status).toBe(400);
  expect(run).not.toHaveBeenCalled();
});
