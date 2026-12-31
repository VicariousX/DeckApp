import assert from "node:assert/strict";
import { test } from "node:test";
import { askerOf, hourlyLimit } from "./signedIn.ts";

test("knows an account by its token, and turns everyone else away", async () => {
  assert.equal((await askerOf(undefined) as { status: number }).status, 401);
  delete process.env.SUPABASE_URL;
  assert.equal((await askerOf("Bearer a") as { status: number }).status, 503);

  process.env.SUPABASE_URL = "https://db.test/";
  process.env.SUPABASE_ANON_KEY = "key";
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    assert.equal(url, "https://db.test/auth/v1/user");
    const token = new Headers(init.headers).get("authorization");
    return token === "Bearer good" ? Response.json({ id: "me" }) : new Response("{}", { status: token === "Bearer down" ? 500 : 403 });
  }) as typeof fetch;
  assert.deepEqual(await askerOf("Bearer good"), { id: "me" });
  assert.equal((await askerOf("Bearer bad") as { status: number }).status, 401);
  assert.equal((await askerOf("Bearer down") as { status: number }).status, 503);
});

test("counts each account by itself", () => {
  const allows = hourlyLimit(2);
  assert.deepEqual([allows("a"), allows("a"), allows("a"), allows("b")], [true, true, false, true]);
});
