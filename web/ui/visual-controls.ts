/**
 * A value as a picture of what it does, in the list of a level at the drawer's
 * highest (docs/mockups/canvas-first.html): a turn as a dial, a place as a pad.
 * Each moves the number's own control (`Held`, ui/number.ts), so the field,
 * the slider and the links beside it stay as they are.
 */

import { grab, type Held } from "./number.ts";
import { snapped, turned, type Point, type Sides } from "./shape-box.ts";

const SVG = "http://www.w3.org/2000/svg";
const svg = (tag: string, attributes: Record<string, string | number>) => {
  const it = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) it.setAttribute(name, String(value));
  return it;
};

/** One finger's drag on `on`: `move` at each place it goes, `done` when it lifts. */
function dragged(on: Element, move: (event: PointerEvent) => void, done: () => void): void {
  on.addEventListener("pointerdown", (down) => {
    const event = down as PointerEvent;
    if (event.button !== 0) return;
    event.preventDefault();
    on.setPointerCapture(event.pointerId);
    on.classList.add("drag");
    // The drawer is not made again under the finger.
    const release = grab();
    move(event);
    const moved = (e: Event) => (e as PointerEvent).pointerId === event.pointerId && move(e as PointerEvent);
    const up = (e: Event) => {
      if ((e as PointerEvent).pointerId !== event.pointerId) return;
      on.removeEventListener("pointermove", moved);
      on.removeEventListener("pointerup", up);
      on.removeEventListener("pointercancel", up);
      on.classList.remove("drag");
      done();
      release();
    };
    on.addEventListener("pointermove", moved);
    on.addEventListener("pointerup", up);
    on.addEventListener("pointercancel", up);
  });
}

/** Into the range, a whole turn at a time. */
export function wrapped(angle: number, { min, max }: { readonly min: number; readonly max: number }): number {
  if (max - min < 360) return Math.min(Math.max(angle, min), max);
  let to = angle;
  while (to > max) to -= 360;
  while (to < min) to += 360;
  return to;
}

/** A turn, as a dial: its needle points where the shape's top does, and is dragged round. */
export function dial(label: string, turn: Held): HTMLElement {
  const root = document.createElement("div");
  root.className = "value-dial";
  root.setAttribute("role", "slider");
  root.setAttribute("aria-label", label);
  const face = svg("svg", { viewBox: "-50 -50 100 100", "aria-hidden": "true" });
  const needle = svg("g", {});
  needle.append(svg("line", { class: "dial-needle", x1: 0, y1: 0, x2: 0, y2: -38 }), svg("circle", { class: "dial-knob", cx: 0, cy: -38, r: 7 }));
  face.append(
    svg("circle", { class: "dial-face", r: 44 }),
    ...Array.from({ length: 8 }, (_, k) => svg("line", { class: "dial-tick", x1: 0, y1: -44, x2: 0, y2: k % 2 === 0 ? -37 : -40, transform: `rotate(${k * 45})` })),
    needle,
    svg("circle", { class: "dial-hub", r: 3 }),
  );
  root.append(face);
  const show = () => {
    needle.setAttribute("transform", `rotate(${turn.value.toFixed(1)})`);
    root.setAttribute("aria-valuenow", String(Math.round(turn.value)));
  };
  show();
  dragged(root, (event) => {
    const box = root.getBoundingClientRect();
    const [x, y] = [event.clientX - (box.left + box.width / 2), event.clientY - (box.top + box.height / 2)];
    if (Math.hypot(x, y) < 6) return;
    turn.drag(wrapped(snapped((Math.atan2(x, -y) * 180) / Math.PI), turn.scale));
    show();
  }, () => turn.drop());
  return root;
}

/** How near a middle the finger is, on the pad, for the dot to be caught on it, in px: as on the scene. */
const CATCH = 7;
/** A place held on its pad: `move` is how far it goes, once caught, for how far it is asked to and how near catches it, all in its own numbers. */
export interface Placing {
  move(by: Point, reach: number): Point & { /** The middles near, by where each is on the canvas. */ readonly lines: readonly { readonly axis: "x" | "y"; readonly at: number; readonly met: boolean; readonly holder: boolean }[] };
  done(): void;
}
/** Where a place is on the canvas: its numbers are across and down from `origin`, turned by `angle` and scaled. All of it in the canvas's units, from its middle. */
export interface Standing {
  readonly canvas: { readonly width: number; readonly height: number };
  readonly origin: Point;
  readonly angle: number;
  readonly scale: number;
  /** What is placed, round its place. */
  readonly box: Sides;
  /** What the numbers are measured from: "the middle of card". */
  readonly from: string;
}

/** Whether a place is measured from somewhere other than the canvas's middle, so that it needs saying. */
export const isAside = ({ origin }: Pick<Standing, "origin">): boolean => Math.hypot(origin.x, origin.y) >= 0.5;

/** What a place is measured from, in words, and where that is when it is not the canvas's middle. */
export function measuredFrom(standing: Pick<Standing, "origin" | "from">): string {
  if (!isAside(standing)) return "Measured from the middle of the canvas";
  const { x, y } = standing.origin;
  const far = [[Math.round(x), "to the right", "to the left"], [Math.round(y), "down", "up"]] as const;
  const ways = far.flatMap(([by, more, less]) => (by === 0 ? [] : [`${Math.abs(by)} ${by > 0 ? more : less}`]));
  return `Measured from ${standing.from}${ways.length === 0 ? "" : `, ${ways.join(" and ")} of the canvas's middle`}`;
}

/** How many px a unit of the canvas is on a pad of `width` by `height`: the whole canvas in it, and `also`, wherever they are, its middle at the pad's. */
export function padScale({ width, height }: { readonly width: number; readonly height: number }, canvas: Standing["canvas"], also: readonly Point[], edge = 13): number {
  const across = Math.max(canvas.width / 2, ...also.map((p) => Math.abs(p.x)), 1);
  const down = Math.max(canvas.height / 2, ...also.map((p) => Math.abs(p.y)), 1);
  return Math.max(Math.min((width / 2 - edge) / across, (height / 2 - edge) / down), 1e-6);
}

/**
 * A place, on the canvas in small: the canvas's middle is the pad's, and the dot is where the thing is on it, whatever
 * its numbers are measured from; that is a ring, tethered to it, and said under the pad. `take` finds the middles it is caught on.
 */
export function placePad(label: string, across: Held, down: Held, stand?: () => Standing | undefined, take?: () => Placing | undefined): HTMLElement {
  const pad = document.createElement("div");
  pad.className = "value-pad";
  pad.setAttribute("role", "group");
  pad.setAttribute("aria-label", label);
  const part = (name: string) => {
    const it = document.createElement("i");
    it.className = name;
    pad.append(it);
    return it;
  };
  const [canvas, box] = [part("pad-canvas"), part("pad-box")];
  const [upright, level] = [part("pad-middle canvas down"), part("pad-middle canvas across")];
  const [tether, ring, dot] = [part("pad-tether"), part("pad-origin"), part("pad-dot")];
  const said = document.createElement("small");
  said.className = "place-from";
  const root = document.createElement("div");
  root.className = "value-place";
  root.append(pad, said);

  let on: Standing = { canvas: { width: 400, height: 400 }, origin: { x: 0, y: 0 }, angle: 0, scale: 1, box: { left: 0, right: 0, top: 0, bottom: 0 }, from: "" };
  let [k, width, height] = [1, 0, 0];
  /** The place now, on the canvas; and the middle of what is there, which for a line is not its place. */
  const placed = (): Point => {
    const p = turned({ x: across.value, y: down.value }, on.angle, on.scale);
    return { x: on.origin.x + p.x, y: on.origin.y + p.y };
  };
  const middle = (): Point => {
    const [at, { left, right, top, bottom }] = [placed(), on.box];
    return { x: at.x + (left + right) / 2, y: at.y + (top + bottom) / 2 };
  };
  const px = (p: Point): Point => ({ x: width / 2 + p.x * k, y: height / 2 + p.y * k });
  const put = (it: HTMLElement, p: Point, size?: Point) => {
    it.style.left = `${p.x.toFixed(1)}px`;
    it.style.top = `${p.y.toFixed(1)}px`;
    if (size === undefined) return;
    it.style.width = `${size.x.toFixed(1)}px`;
    it.style.height = `${size.y.toFixed(1)}px`;
  };
  const show = () => {
    const at = placed();
    const { left, right, top, bottom } = on.box;
    const corner = px({ x: at.x + left, y: at.y + top });
    put(box, corner, { x: (right - left) * k, y: (bottom - top) * k });
    put(dot, px(middle()));
    const [a, b] = [px(on.origin), px(at)];
    put(ring, a);
    put(tether, a);
    tether.style.width = `${Math.hypot(b.x - a.x, b.y - a.y).toFixed(1)}px`;
    tether.style.transform = `rotate(${Math.atan2(b.y - a.y, b.x - a.x)}rad)`;
  };
  /** The pad laid out for where things are: never while the dot is held, so it stays under the finger. */
  const fit = () => {
    on = stand?.() ?? on;
    [width, height] = [pad.clientWidth, pad.clientHeight];
    if (width === 0) return;
    k = padScale({ width, height }, on.canvas, [on.origin, placed(), middle()]);
    put(canvas, px({ x: -on.canvas.width / 2, y: -on.canvas.height / 2 }), { x: on.canvas.width * k, y: on.canvas.height * k });
    upright.style.left = `${width / 2}px`;
    level.style.top = `${height / 2}px`;
    said.textContent = on.from === "" ? "" : measuredFrom(on);
    said.hidden = on.from === "";
    // From the canvas's own middle, there is nothing more to show.
    ring.hidden = tether.hidden = !isAside(on);
    said.classList.toggle("aside", isAside(on));
    show();
  };
  let holding = false;
  // Its size is known once it is on the page, and again as the drawer or the phone is turned; a number changed beside it moves it.
  new ResizeObserver(() => void (holding || fit())).observe(pad);
  across.moved = down.moved = () => void (holding || width === 0 || show());
  across.settled = down.settled = () => void (holding || fit());

  // From where it is, by how far the finger goes: a touch anywhere moves it, and never jumps it.
  let from: { readonly px: number; readonly py: number; readonly x: number; readonly y: number; placing?: Placing | undefined; going?: boolean } | undefined;
  let middles: HTMLElement[] = [];
  dragged(pad, (event) => {
    holding = true;
    from ??= { px: event.clientX, py: event.clientY, x: across.value, y: down.value };
    const was = from;
    // Only touched, it stays where it is, however near a middle.
    if (was.going !== true) {
      if (Math.hypot(event.clientX - was.px, event.clientY - was.py) < 3) return;
      was.going = true;
      was.placing = take?.();
    }
    // The finger's way on the canvas, in the place's own numbers.
    const asked = turned({ x: (event.clientX - was.px) / k, y: (event.clientY - was.py) / k }, -on.angle, 1 / on.scale);
    const met = was.placing?.move(asked, CATCH / k / on.scale);
    across.drag(was.x + (met ?? asked).x);
    down.drag(was.y + (met ?? asked).y);
    for (const line of middles) line.remove();
    middles = (met?.lines ?? []).map(({ axis, at, met: caught, holder }) => {
      const line = document.createElement("i");
      line.className = `pad-middle ${axis === "x" ? "down" : "across"}${holder ? " holder" : ""}${caught ? " met" : ""}`;
      line.style[axis === "x" ? "left" : "top"] = `${px({ x: at, y: at })[axis].toFixed(1)}px`;
      return line;
    });
    tether.before(...middles);
    show();
  }, () => {
    const was = from;
    from = undefined;
    for (const line of middles) line.remove();
    middles = [];
    was?.placing?.done();
    if (was !== undefined) {
      if (across.value !== was.x) across.drop();
      if (down.value !== was.y) down.drop();
    }
    holding = false;
    fit();
  });
  return root;
}
