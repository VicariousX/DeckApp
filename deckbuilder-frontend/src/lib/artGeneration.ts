import { supabase } from "./supabaseClient";
import { loadArt } from "./proxyImages";

/** One picture made for a card, kept so any of them can be used again. */
export type ArtVersion = { file: Blob; url: string; label: string };

/** The image server the owner can run on their own computer. */
const LOCAL_SERVER = "http://127.0.0.1:8787/generate";
/** The model only takes pictures smaller than 512 on each side. */
const MAX_INPUT = 508;

async function toBlob(img: HTMLImageElement, most: number, type: string): Promise<Blob> {
  const ratio = Math.min(1, most / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.naturalWidth * ratio);
  canvas.height = Math.round(img.naturalHeight * ratio);
  canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.95));
  if (!blob) throw new Error("That picture could not be read.");
  return blob;
}

/** The picture on the card as a file, for keeping it among the versions. */
export const keepPicture = (img: HTMLImageElement) => toBlob(img, 2100, "image/jpeg");

/** Draws a picture from words, or changes the one given. Uses the free daily allowance. */
export async function drawArt(prompt: string, from?: HTMLImageElement): Promise<Blob> {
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
