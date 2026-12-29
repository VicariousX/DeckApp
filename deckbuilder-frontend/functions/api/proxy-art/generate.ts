interface Env {
  /** Workers AI, bound in the Pages project's settings. */
  AI?: { run(model: string, input: unknown): Promise<{ image?: string }> };
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** Lets the feature be tried on a preview without an account. Never set in production. */
  ART_TEST_KEY?: string;
}

/** The free model that both draws and changes pictures. */
const MODEL = "@cf/black-forest-labs/flux-2-klein-4b";
/** Card shaped, and just under one megapixel, which is what one picture costs. */
const WIDTH = 832;
const HEIGHT = 1168;

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

/** The daily allowance is shared, so only people with an account can use it. */
async function allowed(request: Request, env: Env): Promise<boolean> {
  if (env.ART_TEST_KEY && request.headers.get("X-Art-Test") === env.ART_TEST_KEY) return true;
  const token = request.headers.get("Authorization");
  if (!token?.startsWith("Bearer ") || !env.VITE_SUPABASE_URL) return false;
  const res = await fetch(`${env.VITE_SUPABASE_URL}/auth/v1/user`, {
    headers: { Authorization: token, apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "" },
  });
  return res.ok;
}

/** Draws a picture from words, or changes the picture that is sent along. */
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.AI) return json({ error: "Image generation is not turned on yet." }, 503);
  if (!(await allowed(request, env))) return json({ error: "Sign in to generate art." }, 401);

  const sent = await request.formData();
  const prompt = String(sent.get("prompt") || "").trim().slice(0, 4000);
  if (!prompt) return json({ error: "Describe the picture first." }, 400);
  const form = new FormData();
  form.set("prompt", prompt);
  form.set("width", String(WIDTH));
  form.set("height", String(HEIGHT));
  const image = sent.get("image");
  if (image instanceof File) {
    if (!/^image\/(png|jpeg|webp)$/.test(image.type) || image.size > 2 * 1024 * 1024) {
      return json({ error: "That picture can't be changed." }, 400);
    }
    form.set("input_image_0", image, "picture");
  }

  try {
    // The model takes a form, which has to be handed over as a stream with its boundary.
    const packed = new Response(form);
    const made = await env.AI.run(MODEL, {
      multipart: { body: packed.body, contentType: packed.headers.get("Content-Type") },
    });
    if (!made.image) throw new Error("No picture came back.");
    const bytes = Uint8Array.from(atob(made.image), (c) => c.charCodeAt(0));
    const type = bytes[0] === 0xff ? "image/jpeg" : "image/png";
    return new Response(bytes, { headers: { "Content-Type": type, "Cache-Control": "no-store" } });
  } catch (err) {
    const detail = err instanceof Error ? err.message : "";
    if (/4006|daily free allocation|neurons/i.test(detail)) {
      return json({ error: "Today's free pictures are used up. More arrive at midnight UTC." }, 429);
    }
    return json({ error: `The picture could not be made. ${detail}`.trim() }, 502);
  }
};
