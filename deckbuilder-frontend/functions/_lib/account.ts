export interface AccountEnv {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

/** Asks Supabase as the person who sent the request, so its own rules decide what they can see. */
function ask(request: Request, env: AccountEnv, path: string): Promise<Response> {
  return fetch(`${env.VITE_SUPABASE_URL}${path}`, {
    headers: {
      Authorization: request.headers.get("Authorization") ?? "",
      apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
    },
  });
}

/** The account that sent the request, or the answer to send back when there is none. */
export async function signedIn(request: Request, env: AccountEnv, message: string): Promise<{ id: string } | Response> {
  if (!request.headers.get("Authorization")?.startsWith("Bearer ")) return json({ error: message }, 401);
  if (!env.VITE_SUPABASE_URL) return json({ error: "Sign-in is not set up on this server." }, 503);
  try {
    const res = await ask(request, env, "/auth/v1/user");
    if (res.status >= 500) throw new Error();
    const user = res.ok ? ((await res.json()) as { id?: string }) : null;
    return user?.id ? { id: user.id } : json({ error: message }, 401);
  } catch {
    return json({ error: "Your sign-in could not be checked. Try again in a moment." }, 503);
  }
}

/** Nothing when the request comes from an admin (user_prefs.is_admin), otherwise the answer to send back. */
export async function refuseUnlessAdmin(request: Request, env: AccountEnv): Promise<Response | null> {
  const user = await signedIn(request, env, "Sign in to change the proxy set.");
  if (user instanceof Response) return user;
  try {
    const res = await ask(request, env, `/rest/v1/user_prefs?select=is_admin&user_id=eq.${encodeURIComponent(user.id)}`);
    if (!res.ok) throw new Error();
    const rows = (await res.json()) as Array<{ is_admin?: boolean }>;
    return rows[0]?.is_admin === true ? null : json({ error: "This account can't change the proxy set." }, 403);
  } catch {
    return json({ error: "Your access could not be checked. Try again in a moment." }, 503);
  }
}
