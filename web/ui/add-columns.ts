// Add's library laid out by the height of the phone's drawer (docs/mockups/add-columns.html;
// the owner: "using vertical columns instead of horizontal ... access to all of the
// shapes or components in view without having to scroll"): in columns, a kind in
// a column or more of its own, with their names where the drawer is tall and as
// pictures alone at its usual height; collapsed, one kind in a row, the kinds as tabs.
//
// Each picture is worked out from its entry, so a new one in the library has its
// own: what it makes, expanded, each thing's outline where it stands; a path, as
// dots along it.

import { cornerAt, cornerCount, FILMS, formPeak, IMAGES, sheetOf, RIBBON_POINTS, superformula } from "../../src/library/index.ts";
import { arrange, copiesAfter, guideOf, isCurve, isUnseen, pointOf, type ArrangementRoot, type ComponentUse, type LibraryEntry, type Registry } from "../../src/scene/index.ts";
import { imageUrl } from "../render/images.ts";
import { el } from "./dom.ts";

interface Picture {
  /** What is filled, and what is only a line. */
  readonly filled: string;
  readonly open: string;
  /** How it is drawn: dots, or lines finer the more there are. */
  readonly look: "dots" | "bold" | "thin" | "fine";
}
interface Point {
  readonly x: number;
  readonly y: number;
}
/** How many dots stand for a path. */
const DOTS = 16;
/** Past this many things, each is drawn with few points: they are specks in a picture this small. */
const MANY = 60;

/** The outline of a component of `kind`, about its own place, and whether it closes. */
export function outline(kind: string, values: Readonly<Record<string, number>>, points: number): { readonly line: readonly Point[]; readonly closed: boolean; readonly hollow?: boolean } {
  const { radius = 1, stretch = 1, tall = 1 } = values;
  const round = (n: number, at: (theta: number, k: number) => number): Point[] => Array.from({ length: n }, (_, k) => {
    // Clockwise from up, as the shapes are.
    const theta = (k / n) * 2 * Math.PI;
    const r = at(theta, k) * radius;
    return { x: Math.sin(theta) * r * stretch, y: -Math.cos(theta) * r * tall };
  });
  if (kind === "line") return { line: [{ x: 0, y: 0 }, { x: values.length ?? 1, y: 0 }], closed: false };
  if (kind === "ribbon") {
    const n = RIBBON_POINTS.rise;
    const along = (name: "rise" | "width", t: number): number => {
      const s = t * (RIBBON_POINTS[name] - 1);
      const [from, to] = [Math.floor(s), Math.ceil(s)].map((k) => values[pointOf(name, k + 1)] ?? 0);
      return (values[name] ?? 0) + from! + (to! - from!) * (s % 1);
    };
    const at = (k: number, side: 1 | -1): Point => ({ x: ((2 * k) / (n - 1) - 1) * radius, y: along("rise", k / (n - 1)) + (side * along("width", k / (n - 1))) / 2 });
    return { line: [...Array.from({ length: n }, (_, k) => at(k, -1)), ...Array.from({ length: n }, (_, k) => at(n - 1 - k, 1))], closed: true };
  }
  if (kind === "free") {
    const count = cornerCount(values.corners ?? 4);
    return { line: Array.from({ length: count }, (_, k) => cornerAt(count, k + 1, values[`x${k + 1}`] ?? 0, values[`y${k + 1}`] ?? 0)).map(({ x, y }) => ({ x: x * radius * stretch, y: y * radius * tall })), closed: true };
  }
  if (kind === "polygon") {
    const [sides, star] = [Math.max(3, Math.round(values.sides ?? 6)), values.star ?? 1];
    return { line: star < 1 ? round(sides * 2, (_, k) => (k % 2 === 0 ? 1 : star)) : round(sides, () => 1), closed: true };
  }
  if (kind === "form") {
    const [n, pinch, soft] = [values.points ?? 0, values.pinch ?? 1, values.round ?? 1];
    const peak = formPeak(n, pinch, soft);
    return { line: round(points, (theta) => superformula(n, pinch, soft, theta) / peak), closed: true };
  }
  // A ring is its line: what is inside it is seen through.
  return { line: round(points, () => 1), closed: true, hollow: kind === "ring" };
}

const restsOf = (use: ComponentUse): Record<string, number> => Object.fromEntries(Object.entries(use.properties ?? {}).flatMap(([key, { rest }]) => (typeof rest === "number" ? [[key, rest]] : [])));

/** What `root` makes, as the lines of a picture in a 20 by 20 box; undefined where it makes nothing seen. */
export function pictureLines(root: ArrangementRoot, registry: Registry): Picture | undefined {
  const made = arrange("it", root, registry);
  const values = Object.fromEntries(Object.entries(made).map(([name, use]) => [name, restsOf(use)]));
  // A path is its line, with nothing on it.
  if (isCurve(root, registry)) {
    const line = guideOf(root, registry, 8);
    const all = line.flat();
    if (all.length < 2) return undefined;
    const [left, right, top, bottom] = [Math.min(...all.map((p) => p.x)), Math.max(...all.map((p) => p.x)), Math.min(...all.map((p) => p.y)), Math.max(...all.map((p) => p.y))];
    const k = 16 / Math.max(right - left, bottom - top, 1e-6);
    const at = ({ x, y }: Point) => `${(10 + (x - (left + right) / 2) * k).toFixed(1)} ${(10 + (y - (top + bottom) / 2) * k).toFixed(1)}`;
    return { filled: "", open: line.map((one) => `M${one.map(at).join("L")}`).join(""), look: "bold" };
  }
  const seen = Object.entries(made).filter(([, use]) => !isUnseen(use.kind));
  const placed = (name: string | undefined, p: Point): Point => {
    if (name === undefined || made[name] === undefined) return p;
    const { x = 0, y = 0, angle = 0, scale = 1 } = values[name]!;
    const [cos, sin] = [Math.cos((angle * Math.PI) / 180) * scale, Math.sin((angle * Math.PI) / 180) * scale];
    return placed(made[name]!.parent, { x: x + p.x * cos - p.y * sin, y: y + p.x * sin + p.y * cos });
  };
  const dots = seen.length === 0;
  let lines: { line: readonly Point[]; closed: boolean; hollow?: boolean }[];
  if (dots) {
    const copies = copiesAfter({ ...root, count: DOTS } as ArrangementRoot, 1, registry);
    lines = copies.map(({ x, y }) => ({ line: [{ x, y }], closed: false }));
  } else {
    lines = seen.flatMap(([name, use]) => {
      const { line, ...how } = outline(use.kind, values[name]!, seen.length > MANY ? 8 : 64);
      // One with no fill is its stroke: its edge, and where the stroke ends inside it.
      const { fillAmount = 1, strokeWidth = 0, radius = 0 } = values[name]!;
      if (fillAmount > 0 || strokeWidth <= 0) return [{ line: line.map((p) => placed(name, p)), ...how }];
      const inner = outline(use.kind, { ...values[name]!, radius: Math.max(0, radius - strokeWidth) }, 64).line;
      return [line, inner].map((it) => ({ line: it.map((p) => placed(name, p)), closed: how.closed, hollow: true }));
    });
  }
  const all = lines.flatMap(({ line }) => line).filter(({ x, y }) => Number.isFinite(x) && Number.isFinite(y));
  if (all.length < 2) return undefined;
  const [left, right, top, bottom] = [Math.min(...all.map((p) => p.x)), Math.max(...all.map((p) => p.x)), Math.min(...all.map((p) => p.y)), Math.max(...all.map((p) => p.y))];
  const k = 16 / Math.max(right - left, bottom - top, 1e-6);
  const at = ({ x, y }: Point) => `${(10 + (x - (left + right) / 2) * k).toFixed(1)} ${(10 + (y - (top + bottom) / 2) * k).toFixed(1)}`;
  const drawing = (some: typeof lines) => some.map(({ line, closed }) => (dots ? `M${at(line[0]!)}h0` : `M${line.map(at).join("L")}${closed ? "Z" : ""}`)).join("");
  const solid = lines.filter(({ closed, hollow }) => closed && hollow !== true);
  return { filled: drawing(solid), open: drawing(lines.filter((line) => !solid.includes(line))), look: dots ? "dots" : lines.length > MANY ? "fine" : lines.length > 6 ? "thin" : "bold" };
}

const SVG = "http://www.w3.org/2000/svg";
/** Those worked out already, by what they are of: an entry is the same every time. */
const drawn = new Map<string, Picture | undefined>();
const waiting: (() => void)[] = [];
/** Pictures not yet worked out, a few a frame, so the drawer opens at once. */
function work(): void {
  const began = performance.now();
  while (waiting.length > 0 && performance.now() - began < 6) waiting.shift()!();
  if (waiting.length > 0) requestAnimationFrame(work);
}

/** An image's own picture: the first of its four, or a moment of its film. Undefined for what is not one. */
export function imagePicture(entry: LibraryEntry): SVGSVGElement | undefined {
  const { kind, properties } = entry.makes as { readonly kind?: string; readonly properties?: Readonly<Record<string, unknown>> };
  const picture = Number(properties?.picture ?? 0);
  const file = kind === "image" ? imageUrl(picture) : undefined;
  if (file === undefined) return undefined;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "icon entry-picture");
  svg.setAttribute("aria-hidden", "true");
  const image = document.createElementNS(SVG, "image");
  const film = FILMS[IMAGES[picture]!];
  const { across, down } = sheetOf(IMAGES[picture]!);
  const wide = film?.wide ?? 1;
  const at = film === undefined ? 0 : 5;
  // The frame, in the middle, as wide as it is made.
  svg.setAttribute("viewBox", `${at % across} ${Math.floor(at / across)} 1 1`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.style.padding = `0 ${50 * (1 - wide)}%`;
  for (const [name, value] of Object.entries({ href: file, width: String(across), height: String(down), preserveAspectRatio: "none" })) image.setAttribute(name, value);
  svg.append(image);
  return svg;
}

/** A picture of what `root` makes; `face` stands where there is none. */
export function entryPicture(key: string, root: () => ArrangementRoot, registry: Registry, face: SVGSVGElement): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("class", "icon entry-picture");
  svg.setAttribute("aria-hidden", "true");
  const show = () => {
    const picture = drawn.get(key);
    if (picture === undefined) return void svg.replaceChildren(...face.childNodes);
    svg.replaceChildren(...(["filled", "open"] as const).filter((part) => picture[part] !== "").map((part) => {
      const path = document.createElementNS(SVG, "path");
      path.setAttribute("d", picture[part]);
      path.setAttribute("class", `${picture.look} ${part}`);
      return path;
    }));
  };
  if (drawn.has(key)) show();
  else {
    waiting.push(() => {
      if (!drawn.has(key)) {
        let picture;
        try {
          picture = pictureLines(root(), registry);
        } catch {
          // Its own icon, then: what it makes cannot be worked out by itself.
        }
        drawn.set(key, picture);
      }
      show();
    });
    if (waiting.length === 1) requestAnimationFrame(work);
  }
  return svg;
}

/**
 * The pictures in `box` told their names by the finger on them, as a phone's
 * keys are: over the one pressed, and over the next as the finger slides to
 * it; the one it lifts from is added.
 */
function named(box: HTMLElement): void {
  const name = el("span", "add-name");
  name.setAttribute("aria-hidden", "true");
  let on: HTMLElement | undefined;
  const show = (chip: HTMLElement | undefined) => {
    on?.classList.remove("under");
    on = chip;
    if (chip === undefined) return name.remove();
    chip.classList.add("under");
    name.textContent = chip.getAttribute("aria-label");
    document.body.append(name);
    const at = chip.getBoundingClientRect();
    const wide = name.offsetWidth / 2 + 4;
    name.style.left = `${Math.max(wide, Math.min(at.left + at.width / 2, window.innerWidth - wide))}px`;
    name.style.top = `${at.top - 8}px`;
  };
  const chipAt = (x: number, y: number) => {
    const found = document.elementFromPoint(x, y)?.closest<HTMLElement>(".chip.lib");
    return found != null && box.contains(found) ? found : undefined;
  };
  box.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") return;
    const from = chipAt(event.clientX, event.clientY);
    if (from === undefined) return;
    show(from);
    const over = new AbortController();
    const { signal } = over;
    window.addEventListener("pointermove", (e) => {
      const chip = e.pointerId === event.pointerId ? chipAt(e.clientX, e.clientY) : on;
      if (chip !== on) show(chip);
    }, { signal });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      over.abort();
      const chosen = e.type === "pointerup" ? on : undefined;
      show(undefined);
      // The one it came down on gets its own click.
      if (chosen !== undefined && chosen !== from) chosen.click();
    };
    window.addEventListener("pointerup", end, { signal });
    window.addEventListener("pointercancel", end, { signal });
  });
}

/** Which kinds stand in which stack of columns, tall and at the usual height: any other kind is under the last. */
const TALL = [{ kinds: ["Layouts", "Sounds"], across: 2 }, { kinds: ["Shapes", "Emitters", "Images", "Yours"], across: 2 }, { kinds: ["Paths", "Effects"], across: 1 }];
const USUAL = [{ kinds: ["Layouts"], across: 3 }, { kinds: ["Shapes", "Images"], across: 3 }, { kinds: ["Paths", "Effects"], across: 2 }, { kinds: ["Emitters", "Sounds", "Yours"], across: 2 }];

/** The kinds in `panel` (`addPanel`), by name. */
export const kindsIn = (panel: HTMLElement): { readonly name: string; readonly items: HTMLElement[] }[] =>
  [...panel.querySelectorAll<HTMLElement>(".add-kind")].map((kind) => ({ name: kind.dataset.kind!, items: [...kind.querySelectorAll<HTMLElement>(".chip")] }));

/** How many rows each stack is, its headings but the first among them. */
export function rowsOf(stacks: readonly { readonly across: number; readonly counts: readonly number[] }[]): number[] {
  return stacks.map(({ across, counts }) => counts.reduce((sum, count, k) => sum + Math.ceil(count / across) + (k === 0 ? 0 : 1), 0));
}

/** The kinds in `panel` in columns, all of them in view where they fit. */
export function inColumns(panel: HTMLElement, tall: boolean): void {
  const kinds = kindsIn(panel);
  const plan = tall ? TALL : USUAL;
  const known = new Set(plan.flatMap((stack) => stack.kinds));
  const stacks = plan.map(({ kinds: names, across }, k) => ({
    across,
    kinds: [...names.flatMap((name) => kinds.find((kind) => kind.name === name) ?? []), ...(k === plan.length - 1 ? kinds.filter(({ name }) => !known.has(name)) : [])],
  }));
  // One's own may be many, and the images are: they never make the rest smaller, and are scrolled to.
  const rows = rowsOf(stacks.map(({ across, kinds: its }) => ({ across, counts: its.filter(({ name }) => name !== "Yours" && name !== "Images").map(({ items }) => items.length) })));
  const box = el("div", `add-columns${tall ? " named" : ""}`, ...stacks.filter((stack) => stack.kinds.length > 0).map((stack) => {
    const column = el("div", "add-stack", ...stack.kinds.flatMap(({ name, items }) => [el("div", "sub-h", name), ...items]));
    column.style.setProperty("--across", String(stack.across));
    return column;
  }));
  box.style.setProperty("--rows", String(Math.max(...rows, 1)));
  box.style.gridTemplateColumns = stacks.filter((stack) => stack.kinds.length > 0).map(({ across }) => `minmax(0, ${across}fr)`).join(" ");
  if (!tall) named(box);
  // All in view, a finger goes over them; with more than fit, up and down is a scroll.
  box.classList.toggle("whole", !kinds.some(({ name, items }) => name === "Yours" && items.length > 0));
  for (const kind of panel.querySelectorAll(".add-kind")) kind.remove();
  panel.append(box);
  // More rows than the drawer has room for, once laid out: scrolled to as well.
  requestAnimationFrame(() => {
    const sheet = box.closest(".sheet-scroll");
    if (sheet !== null && sheet.scrollHeight > sheet.clientHeight + 1) box.classList.remove("whole");
  });
}
