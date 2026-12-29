import { expect, it } from "vitest";
import { artOnly, panFrame, readFrame, startFrame, writeFrame } from "./artFrame";

it("takes the art from a Scryfall card and leaves other pictures whole", () => {
  expect(artOnly("https://cards.scryfall.io/normal/front/a/b/ab12.jpg?17")).toBe("https://cards.scryfall.io/art_crop/front/a/b/ab12.jpg?17");
  expect(artOnly("https://cards.scryfall.io/png/back/a/b/ab12.png")).toBe("https://cards.scryfall.io/art_crop/back/a/b/ab12.jpg");
  expect(artOnly("https://x.supabase.co/storage/v1/object/public/card-art/u/o/front.png?v=3")).toContain("/front.png?v=3");
});

it("moves the picture with the pointer and stops at its edges", () => {
  const box = { width: 1000, height: 200 }, picture = { width: 500, height: 300 };
  const start = { x: 50, y: 50, zoom: 1 };
  // Covering 1000 wide makes it 600 tall, so 400 is spare.
  expect(panFrame(start, 30, 40, box, picture)).toEqual({ x: 50, y: 40, zoom: 1 });
  expect(panFrame(start, 0, 9999, box, picture).y).toBe(0);
  expect(panFrame({ ...start, zoom: 2 }, 100, 0, box, picture).x).toBe(40);
});

it("keeps a position for its own picture only", () => {
  const saved = writeFrame("https://a/front.png?v=1", { x: 10, y: 20, zoom: 9 });
  expect(readFrame(saved, "https://a/front.png?v=2")).toEqual({ x: 10, y: 20, zoom: 4 });
  expect(readFrame(saved, "https://a/other.png")).toBeNull();
  expect(readFrame("an old note", "https://a/front.png")).toBeNull();
  expect(startFrame(488, 680).zoom).toBeGreaterThan(1);
});
