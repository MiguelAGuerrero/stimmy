// An image component as a picture in the drawer (ui/value-pictures.ts): the
// image itself, in the component's two colours, as the shader draws it
// (`image`, web/render/shapes.ts), by a filter on its file. The file holds how
// much light falls at each point and how much is covered; the filter reads
// both off tables, worked out here as the shader works them out.

import { IMAGES, sheetOf, SURFACES } from "../../src/library/index.ts";
import { hexToOklch, linearToScreen, oklchToLinear, type LinearRgb } from "../render/colour.ts";
import { imageAt, imageUrl } from "../render/images.ts";
import { frameOf } from "../render/shapes.ts";

const NS = "http://www.w3.org/2000/svg";
const S = (tag: string, attributes: Record<string, string | number>, ...children: SVGElement[]): SVGElement => {
  const it = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) it.setAttribute(name, String(value));
  it.append(...children);
  return it;
};
type Values = Readonly<Record<string, number>>;

/** The points of a table: enough that a surface which shines goes through its turns smoothly. */
const POINTS = 33;
const table = (of: (t: number) => number): string => Array.from({ length: POINTS }, (_, k) => of(k / (POINTS - 1)).toFixed(3)).join(" ");
const smoothstep = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** What a point is, for how much light falls there: red, green and blue, from its dark side's to its light side's. */
export function tablesOf(values: Values, light: string, dark: string): readonly [string, string, string] {
  const { shines } = SURFACES[IMAGES[imageAt(values.picture ?? 0)]!] ?? {};
  const [to, from] = [light, dark].map((hex) => oklchToLinear(hexToOklch(hex))) as [LinearRgb, LinearRgb];
  const lit = (t: number) => (shines === undefined ? t : 0.5 - 0.5 * Math.cos((t * shines + 1 + (values.shine ?? 0)) * 2 * Math.PI));
  const channel = (k: 0 | 1 | 2) => table((t) => linearToScreen(from[k] + (to[k] - from[k]) * lit(t)));
  return [channel(0), channel(1), channel(2)];
}
/** How much of a point is left as it dissolves, for how much it covers. */
export function coverLeft(cover: number, gone: number): number {
  const whole = Math.min(gone * 6, 1);
  const kept = 1 - whole + whole * smoothstep(gone - 0.45, gone + 0.4, cover) * (gone * 0.4 + 1);
  return Math.min(1, cover * kept);
}

/** The files a picture shows, kept from one drawing of it to the next, so none is fetched and read again as it moves. */
export interface Kept {
  readonly files: SVGElement[];
  next: number;
}

let made = 0;
/** The image `values` say, `k` px a unit, round its middle; `look` is what is said of it as a whole. Undefined where the page has no file of it. */
export function imageFace(values: Values, colours: Readonly<Record<string, string>>, k: number, look: Readonly<Record<string, string | number>>, kept?: Kept): SVGElement | undefined {
  const picture = imageAt(values.picture ?? 0);
  const url = imageUrl(picture);
  if (url === undefined) return undefined;
  const { stretch = 1, tall = 1, radius = 100 } = values;
  const [w, h] = [Math.max(2 * radius * stretch * k, 1), Math.max(2 * radius * tall * k, 1)];
  const box = { x: -w / 2, y: -h / 2, width: w, height: h };
  const file = (kept?.files[kept.next] ?? S("image", { preserveAspectRatio: "none" }));
  if (kept !== undefined) kept.files[kept.next++] = file;
  if (file.getAttribute("href") !== url) file.setAttribute("href", url);
  const id = `image-face-${made++}`;
  const filter = S("filter", { id, filterUnits: "userSpaceOnUse", ...box, "color-interpolation-filters": "sRGB" });
  const [r, g, b] = tablesOf(values, colours.fill ?? "#a9c4ff", colours.shade ?? "#1a1a24");
  filter.append(S("feComponentTransfer", {}, ...Object.entries({ R: r, G: g, B: b, A: table((t) => coverLeft(t, Math.min(1, Math.max(0, values.dissolve ?? 0)))) }).map(([channel, tableValues]) => S(`feFunc${channel}`, { type: "table", tableValues }))));
  let shown: SVGElement[];
  if (SURFACES[IMAGES[picture]!] !== undefined) {
    // Over and over, as far as it goes, from where it has slid to.
    const { repeat = 300, slideX = 0, slideY = 0 } = values;
    const one = Math.max(repeat * k, 1);
    for (const [name, value] of Object.entries({ x: 0, y: 0, width: one, height: one })) file.setAttribute(name, String(value));
    shown = [S("pattern", { id: `${id}-tile`, patternUnits: "userSpaceOnUse", x: slideX * k, y: slideY * k, width: one, height: one }, file), S("rect", { ...box, fill: `url(#${id}-tile)` })];
  } else {
    // Its frame, of the sheet it is on.
    const { across, down } = sheetOf(IMAGES[picture]!);
    const { at } = frameOf(picture, values.frame ?? 0, values.plays ?? 0);
    for (const [name, value] of Object.entries({ x: 0, y: 0, width: across, height: down })) file.setAttribute(name, String(value));
    shown = [S("svg", { ...box, viewBox: `${at % across} ${Math.floor(at / across)} 1 1`, preserveAspectRatio: "none", overflow: "hidden" }, file)];
  }
  return S("g", look, filter, S("g", { filter: `url(#${id})` }, ...shown));
}
