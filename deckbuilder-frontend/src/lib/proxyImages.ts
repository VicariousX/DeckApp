import { authHeader } from "./authHeader";
import { fetchNamedCard } from "./scryfallApi";
import type { ScryfallCard } from "../types/scryfallCard";

/** Loads an image so it can be drawn and exported. */
export function loadArt(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That image could not be opened."));
    img.src = url;
  });
}

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_SIDE = 2100;

/** Large photos and scans are made smaller, so they fit the upload limit. */
export async function fitForUpload(file: Blob, img: HTMLImageElement): Promise<Blob> {
  if (file.size <= MAX_BYTES / 2) return file;
  const ratio = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.naturalWidth * ratio);
  canvas.height = Math.round(img.naturalHeight * ratio);
  canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
  const smaller = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.93));
  return smaller ?? file;
}

/** `art` is the picture behind a design. `front` and `back` are the finished sides everyone sees. */
export async function uploadProxyImage(
  source: Blob | string,
  oracleId: string,
  side: "front" | "back" | "art"
): Promise<string> {
  const body = new FormData();
  body.set("oracle_id", oracleId);
  body.set("side", side);
  if (typeof source === "string") body.set("source_url", source);
  else body.set("file", source, "proxy");
  const res = await fetch("/api/proxy-art", { method: "POST", headers: await authHeader("Sign in to save proxies."), body });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) throw new Error(data.error || "The image could not be uploaded.");
  return data.url;
}

/** Opens art from another site. Sites that refuse to share images with a page are fetched by our server. */
export async function loadLinkedArt(url: string, oracleId: string): Promise<{ img: HTMLImageElement; url: string }> {
  try {
    return { img: await loadArt(url), url };
  } catch {
    const copied = await uploadProxyImage(url, oracleId, "art");
    return { img: await loadArt(copied), url: copied };
  }
}

export async function imageFromClipboard(): Promise<File> {
  const items = await navigator.clipboard.read().catch(() => {
    throw new Error("The browser did not allow reading the clipboard.");
  });
  for (const item of items) {
    const type = item.types.find((t) => t.startsWith("image/"));
    if (type) return new File([await item.getType(type)], "pasted.png", { type });
  }
  throw new Error("There is no image on the clipboard.");
}

/** What a file name says about its card: "Delver_of_Secrets back (1).png" is the back of Delver of Secrets. */
export function readFileName(fileName: string): { name: string; side: "front" | "back" } {
  let name = fileName
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_+]+/g, " ")
    .replace(/\s*[([][^)\]]*[)\]]/g, "")
    .trim();
  const side = /[\s-]back$/i.test(name) ? "back" : "front";
  name = name.replace(/[\s-]+(front|back)$/i, "").trim();
  return { name, side };
}

/** The card a file is named after, or null when the name is not close to one. */
export async function cardForFile(name: string): Promise<ScryfallCard | null> {
  // Camera and download names, such as IMG 2041, are not worth a lookup.
  if (name.length < 3 || /^(img|image|dsc|screenshot|photo|pasted|download|untitled|generated)\b/i.test(name)) return null;
  const exact = await fetchNamedCard(name);
  if (exact.card) return exact.card;
  return (await fetchNamedCard(name, "fuzzy")).card;
}

export function ownArtUrl(card: ScryfallCard, side: "front" | "back" = "front"): string | null {
  const face = card.card_faces?.[side === "back" ? 1 : 0];
  return face?.image_uris?.art_crop ?? card.image_uris?.art_crop ?? null;
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name.replace(/[^\p{L}\p{N}]+/gu, " ").trim()}.png`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
