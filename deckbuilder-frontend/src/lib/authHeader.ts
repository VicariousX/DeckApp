import { supabase } from "./supabaseClient";

/** Tells our own server who is asking. Only send it to our own address. */
export async function authHeader(whenSignedOut: string): Promise<{ Authorization: string }> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error(whenSignedOut);
  return { Authorization: `Bearer ${data.session.access_token}` };
}
