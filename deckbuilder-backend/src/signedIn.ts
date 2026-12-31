import type { NextFunction, Request, Response } from "express";

type Asker = { id: string } | { status: number; error: string };

/** The DeckApp account a request came from. Supabase checks the token. */
export async function askerOf(authorization: string | undefined): Promise<Asker> {
  if (!authorization?.startsWith("Bearer ")) return { status: 401, error: "Log in to do this." };
  const base = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const apikey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !apikey) return { status: 503, error: "Sign-in is not set up on this server." };
  try {
    const res = await fetch(`${base}/auth/v1/user`, { headers: { Authorization: authorization, apikey }, signal: AbortSignal.timeout(10_000) });
    if (res.status >= 500) throw new Error();
    const user = res.ok ? ((await res.json()) as { id?: string }) : null;
    return user?.id ? { id: user.id } : { status: 401, error: "Log in to do this." };
  } catch {
    return { status: 503, error: "Your sign-in could not be checked. Try again in a moment." };
  }
}

const HOUR = 60 * 60_000;

/** Lets each account through `most` times an hour. */
export function hourlyLimit(most: number) {
  let until = 0;
  const used = new Map<string, number>();
  return (id: string): boolean => {
    if (Date.now() >= until) {
      until = Date.now() + HOUR;
      used.clear();
    }
    const count = (used.get(id) ?? 0) + 1;
    used.set(id, count);
    return count <= most;
  };
}

/** Only people logged in to DeckApp get past this, each up to `most` times an hour. */
export function membersOnly(most: number) {
  const allows = hourlyLimit(most);
  return async (req: Request, res: Response, next: NextFunction) => {
    const asker = await askerOf(req.headers.authorization);
    if ("error" in asker) return void res.status(asker.status).json({ error: asker.error });
    if (!allows(asker.id)) return void res.status(429).json({ error: "That is a lot of checks. Try again in an hour." });
    next();
  };
}
