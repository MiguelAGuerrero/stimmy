// The images scenes are made with (src/library/images.ts), as the renderer has
// them: one texture with a layer for each, so however many a scene mixes they
// are still drawn in one call. An image is asked for when it is first drawn,
// never as the app opens; until it has come its layer is empty, and what is
// made of it is not seen.
//
// Two numbers a point: how much light falls there times how much it covers,
// and how much it covers. Multiplied so, the points between are right at an
// edge, where nothing is beside something.

import * as THREE from "three/webgpu";
import { IMAGES, type ImageName } from "../../src/library/index.ts";

/** A layer's own points, each way. */
export const IMAGE_SIZE = 512;

const FILES: Readonly<Record<ImageName, () => string>> = {
  smoke: () => new URL("./images/smoke.webp", import.meta.url).href,
  wisp: () => new URL("./images/wisp.webp", import.meta.url).href,
};

const LAYER = IMAGE_SIZE * IMAGE_SIZE * 2;
let made: { readonly texture: THREE.DataArrayTexture; readonly points: Uint8Array<ArrayBuffer> } | undefined;

/** The texture, made once a scene has an image. */
export function imageTexture(): THREE.DataArrayTexture {
  return store().texture;
}
function store(): NonNullable<typeof made> {
  if (made !== undefined) return made;
  const points = new Uint8Array(LAYER * IMAGES.length);
  const texture = new THREE.DataArrayTexture(points, IMAGE_SIZE, IMAGE_SIZE, IMAGES.length);
  texture.format = THREE.RGFormat;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return (made = { texture, points });
}

/** An image's points from its pixels (red, green, blue, alpha): `light * cover` and `cover`, at `o` in `out`. */
export function lightAndCover(pixels: ArrayLike<number>, out: Uint8Array, o: number): void {
  for (let from = 0, to = o; from < pixels.length; from += 4, to += 2) {
    const cover = pixels[from + 3]!;
    out[to] = Math.round((pixels[from]! * cover) / 255);
    out[to + 1] = cover;
  }
}

const asked = new Map<number, Promise<void>>();
/** Ask for image number `at`, once; done when it can be drawn. One that does not come leaves what is made of it unseen, and is asked for again the next time the page opens. */
export function wantImage(at: number): Promise<void> {
  let coming = asked.get(at);
  if (coming === undefined) asked.set(at, (coming = typeof document === "undefined" ? Promise.resolve() : load(at)));
  return coming;
}

async function load(at: number): Promise<void> {
  const name = IMAGES[at]!;
  try {
    const image = new Image();
    image.src = FILES[name]();
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = IMAGE_SIZE;
    const pen = canvas.getContext("2d", { willReadFrequently: true })!;
    pen.drawImage(image, 0, 0, IMAGE_SIZE, IMAGE_SIZE);
    const { texture, points } = store();
    lightAndCover(pen.getImageData(0, 0, IMAGE_SIZE, IMAGE_SIZE).data, points, at * LAYER);
    texture.needsUpdate = true;
  } catch (error) {
    console.warn(`the image ${name} did not come:`, error);
  }
}

/** The images `scene` (or anything in it) is made with, by number: every one, where a component's is worked out as it runs. */
export function imagesIn(scene: unknown): number[] {
  const found = new Set<number>();
  const look = (it: unknown): void => {
    if (typeof it !== "object" || it === null) return;
    const { kind, properties } = it as { kind?: unknown; properties?: Record<string, unknown> };
    if (kind === "image") {
      const said = properties?.picture;
      const picture = typeof said === "object" && said !== null ? (said as { rest?: unknown }).rest : said ?? 0;
      if (typeof picture === "number") found.add(imageAt(picture));
      else IMAGES.forEach((_, k) => found.add(k));
    }
    for (const value of Object.values(it)) look(value);
  };
  look(scene);
  return [...found];
}

/** The image a `picture` of `value` is. */
export const imageAt = (value: number): number => Math.min(IMAGES.length - 1, Math.max(0, Math.round(value)));
