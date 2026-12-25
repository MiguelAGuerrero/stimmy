// The images scenes are made with (src/library/images.ts), as the renderer has
// them: one texture of a few layers, an image in each, so however many a scene
// mixes they are still drawn in one call. An image is asked for when it is
// first drawn, never as the app opens; until it has come, what is made of it is
// not seen. With every layer taken, one no longer drawn gives its up.
//
// Two numbers a point: how much light falls there times how much it covers,
// and how much it covers. Multiplied so, the points between are right at an
// edge, where nothing is beside something.

import * as THREE from "three/webgpu";
import { IMAGES } from "../../src/library/index.ts";

/** A layer's own points, each way. */
export const IMAGE_SIZE = 512;
/** How many images there is room for at once: more than a scene is made of. */
export const LAYERS = 8;

// Only the built app has files: a test has none.
const FILES: Readonly<Record<string, string>> = import.meta.env === undefined ? {} : import.meta.glob("./images/*.webp", { eager: true, query: "?url", import: "default" });
/** An image's file, as it is named. */
export const imageFile = (at: number): string => `./images/${IMAGES[at]!.replaceAll(" ", "-")}.webp`;

/** Where the page has it. */
export const imageUrl = (at: number): string | undefined => FILES[imageFile(at)];

const LAYER = IMAGE_SIZE * IMAGE_SIZE * 2;
let made: { readonly texture: THREE.DataArrayTexture; readonly points: Uint8Array<ArrayBuffer> } | undefined;

/** The texture, made once a scene has an image. */
export function imageTexture(): THREE.DataArrayTexture {
  return store().texture;
}
function store(): NonNullable<typeof made> {
  if (made !== undefined) return made;
  const points = new Uint8Array(LAYER * LAYERS);
  const texture = new THREE.DataArrayTexture(points, IMAGE_SIZE, IMAGE_SIZE, LAYERS);
  texture.format = THREE.RGFormat;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  // A surface is read past its edges.
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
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

/** An image with a layer: which, whether it is there yet, and when it was last drawn. */
interface Held {
  readonly layer: number;
  readonly coming: Promise<void>;
  here: boolean;
  drawn: number;
}
const held = new Map<number, Held>();
/** Not drawn for this long, in ms, an image may give up its layer. */
const LEFT = 2000;

/** The layer image `at` is in, or -1 until it is there. Asked for as it is drawn, so it is fetched the first time, and kept while it is. */
export function layerOf(at: number, now = performance.now()): number {
  const its = hold(at, now);
  return its?.here === true ? its.layer : -1;
}
/** Have image `at` here; done when it can be drawn. One that does not come leaves what is made of it unseen. */
export const wantImage = async (at: number): Promise<void> => hold(at, performance.now())?.coming;

function hold(at: number, now: number): Held | undefined {
  let its = held.get(at);
  if (its === undefined) {
    const layer = freeLayer(held, now);
    if (layer === undefined) return undefined;
    for (const [other, { layer: taken }] of held) if (taken === layer) held.delete(other);
    const come: Held = { layer, coming: typeof document === "undefined" ? Promise.resolve() : load(at, layer).then((here) => void (come.here = here && held.get(at) === come)), here: false, drawn: now };
    held.set(at, (its = come));
  }
  its.drawn = now;
  return its;
}

/** A layer for one more: one never used, or the one drawn longest ago; none while every one is in use. */
export function freeLayer(held: ReadonlyMap<number, { readonly layer: number; readonly drawn: number }>, now: number): number | undefined {
  if (held.size < LAYERS) {
    const taken = new Set([...held.values()].map((it) => it.layer));
    return Array.from({ length: LAYERS }, (_, k) => k).find((k) => !taken.has(k));
  }
  const oldest = [...held.values()].reduce((a, b) => (b.drawn < a.drawn ? b : a));
  return now - oldest.drawn > LEFT ? oldest.layer : undefined;
}

/** How long one that has come waits for the others on their way, in ms. */
const TOGETHER = 150;
let coming = 0;
let batch: { readonly sent: Promise<void>; readonly send: () => void } | undefined;
/** Those that come close together go to the graphics card at once: each time, every layer is sent again. */
function sendTogether(): Promise<void> {
  if (batch === undefined) {
    let done = () => {};
    const sent = new Promise<void>((resolve) => (done = resolve));
    const send = () => {
      clearTimeout(late);
      batch = undefined;
      store().texture.needsUpdate = true;
      done();
    };
    const late = setTimeout(send, TOGETHER);
    batch = { sent, send };
  }
  return batch.sent;
}

/** Whether it came. */
async function load(at: number, layer: number): Promise<boolean> {
  coming++;
  const here = await fetched(at, layer);
  const sent = here ? sendTogether() : undefined;
  if (--coming === 0) batch?.send();
  await sent;
  return here;
}
/** Its points put in its layer, not yet sent. */
async function fetched(at: number, layer: number): Promise<boolean> {
  try {
    const image = new Image();
    image.src = imageUrl(at)!;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = IMAGE_SIZE;
    const pen = canvas.getContext("2d", { willReadFrequently: true })!;
    pen.drawImage(image, 0, 0, IMAGE_SIZE, IMAGE_SIZE);
    // Its layer went to another while it was on its way.
    if (held.get(at)?.layer !== layer) return false;
    lightAndCover(pen.getImageData(0, 0, IMAGE_SIZE, IMAGE_SIZE).data, store().points, layer * LAYER);
    return true;
  } catch (error) {
    console.warn(`the image ${IMAGES[at]} did not come:`, error);
    return false;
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
