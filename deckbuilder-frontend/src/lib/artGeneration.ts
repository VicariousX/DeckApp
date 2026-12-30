import { supabase } from "./supabaseClient";
import { withSmearedEdges, type Box } from "./artPlacement";
import { loadArt } from "./proxyImages";

/** One picture made for a card, kept so any of them can be used again. */
export type ArtVersion = { file: Blob; url: string; label: string };

/** The image server the owner can run on their own computer. */
const LOCAL_SERVER = "http://127.0.0.1:8787/generate";
/** The model only takes pictures smaller than 512 on each side. */
const MAX_INPUT = 508;

async function toBlob(img: HTMLImageElement | HTMLCanvasElement, most: number, type: string): Promise<Blob> {
  const [width, height] = img instanceof HTMLImageElement ? [img.naturalWidth, img.naturalHeight] : [img.width, img.height];
  const ratio = Math.min(1, most / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.95));
  if (!blob) throw new Error("That picture could not be read.");
  return blob;
}

/** The picture on the card as a file, for keeping it among the versions. */
export const keepPicture = (img: HTMLImageElement) => toBlob(img, 2100, "image/jpeg");

/** Draws a picture from words, or changes the one given. Uses the free daily allowance. */
export async function drawArt(prompt: string, from?: HTMLImageElement | HTMLCanvasElement): Promise<Blob> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Sign in to generate art.");
  const body = new FormData();
  body.set("prompt", prompt);
  if (from) body.set("image", await toBlob(from, MAX_INPUT, "image/png"), "picture.png");
  const res = await fetch("/api/proxy-art/generate", {
    method: "POST",
    headers: { Authorization: `Bearer ${data.session.access_token}` },
    body,
  }).catch(() => {
    throw new Error("The picture could not be made. Check your connection and try again.");
  });
  if (!res.ok) {
    const answer = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(answer.error || `The picture could not be made (${res.status}).`);
  }
  return checked(await res.blob());
}

/** Paints more of the scene where the art does not reach, and leaves the subject where it was put. */
export const fillEdges = (art: HTMLImageElement, box: Box) =>
  drawArt(
    "Only the middle of this painting is finished. The blurry, streaked areas around and below it are unpainted. Paint them now with sharp, detailed scenery that continues the same scene and light. The subject stays exactly the same small size in the same place, with open empty ground below it. No blur or streaks remain",
    withSmearedEdges(art, box)
  );

export async function drawOnThisComputer(prompt: string): Promise<Blob> {
  const res = await fetch(`${LOCAL_SERVER}?prompt=${encodeURIComponent(prompt)}`).catch(() => {
    throw new Error("The image server on this computer is not answering. Start it and try again.");
  });
  if (!res.ok) throw new Error(`The image server answered with an error (${res.status}).`);
  return checked(await res.blob());
}

/** Makes sure what came back opens as a picture. */
async function checked(blob: Blob): Promise<Blob> {
  if (!blob.type.startsWith("image/")) throw new Error("No picture came back. Try again.");
  const url = URL.createObjectURL(blob);
  await loadArt(url).finally(() => URL.revokeObjectURL(url));
  return blob;
}
