/**
 * A value as a picture of what it does, in the list of a level at the drawer's
 * highest (docs/mockups/canvas-first.html): a turn as a dial, a place as a pad.
 * Each moves the number's own control (`Held`, ui/number.ts), so the field,
 * the slider and the links beside it stay as they are.
 */

import { grab, type Held } from "./number.ts";
import { snapped } from "./shape-box.ts";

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
function wrapped(angle: number, { min, max }: { readonly min: number; readonly max: number }): number {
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

/** A place, as a pad: the dot is where it is, across and down, in the room its two ranges give. */
export function placePad(label: string, across: Held, down: Held): HTMLElement {
  const root = document.createElement("div");
  root.className = "value-pad";
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", label);
  const [x, y, dot] = [document.createElement("i"), document.createElement("i"), document.createElement("span")];
  x.className = "pad-line across";
  y.className = "pad-line down";
  dot.className = "pad-dot";
  root.append(x, y, dot);
  const share = (held: Held) => (held.value - held.scale.min) / Math.max(held.scale.max - held.scale.min, 1e-9);
  const show = () => {
    const [fx, fy] = [share(across), share(down)].map((f) => `${(100 * Math.min(Math.max(f, 0), 1)).toFixed(2)}%`) as [string, string];
    dot.style.left = y.style.left = fx;
    dot.style.top = x.style.top = fy;
  };
  show();
  // From where it is, by how far the finger goes: a touch anywhere moves it, and never jumps it.
  let from: { readonly px: number; readonly py: number; readonly x: number; readonly y: number } | undefined;
  dragged(root, (event) => {
    from ??= { px: event.clientX, py: event.clientY, x: across.value, y: down.value };
    const box = root.getBoundingClientRect();
    across.drag(from.x + ((event.clientX - from.px) / box.width) * (across.scale.max - across.scale.min));
    down.drag(from.y + ((event.clientY - from.py) / box.height) * (down.scale.max - down.scale.min));
    show();
  }, () => {
    const was = from;
    from = undefined;
    if (was === undefined) return;
    if (across.value !== was.x) across.drop();
    if (down.value !== was.y) down.drop();
  });
  return root;
}
