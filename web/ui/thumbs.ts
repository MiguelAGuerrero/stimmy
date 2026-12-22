// Thumbnails of a group after each of its steps (docs/mockups/group-scoped.html, A):
// the stack in the focus bar draws one a step, the group as it is once that step
// has run, so what a step does is seen rather than read. Copies at rest: where
// they sit, their turn as a tick, their size, a hue and a fade if a step set them.

import { copiesAfter, type ArrangementRoot, type CopyLook, type Registry } from "../../src/scene/index.ts";

const SVG = "http://www.w3.org/2000/svg";
/** Copies past this many are left out of a thumbnail: a field of thousands would be a blur at 40 pixels. */
const DRAWN_UP_TO = 240;

/** The copies after each of `upto` = 0 … steps, worked out once for one level. */
export function lookAfter(level: ArrangementRoot, steps: number, registry: Registry): CopyLook[][] {
  const out: CopyLook[][] = [];
  for (let k = 0; k <= steps; k++) {
    try {
      out.push(copiesAfter(level, k, registry).slice(0, DRAWN_UP_TO));
    } catch {
      out.push([]);
    }
  }
  return out;
}

/** How far out the copies reach, over every thumbnail of a stack: one scale for all, so a step that shrinks them shows smaller. */
export function reachOf(looks: readonly CopyLook[][]): number {
  let reach = 0;
  for (const copies of looks) for (const c of copies) reach = Math.max(reach, Math.abs(c.x), Math.abs(c.y));
  return reach;
}

/** A thumbnail: the copies, in a 40 by 40 box; with `moving`, a turning arrow over them (a motion step). */
export function thumb(copies: readonly CopyLook[], reach: number, moving = false): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 40 40");
  svg.setAttribute("class", "thumb");
  svg.setAttribute("aria-hidden", "true");
  const k = reach > 0 ? 15 / reach : 0;
  const many = copies.length > 60;
  const turned = copies.some((c) => Math.abs(c.angle) > 0.5);
  for (const c of copies) {
    const x = 20 + c.x * k;
    const y = 20 + c.y * k;
    const r = Math.min(4, Math.max(0.6, (many ? 1.1 : 1.8) * c.scale));
    const hue = c.values["fill.h"];
    const colour = hue === undefined ? "#ffd27a" : `oklch(0.8 0.13 ${hue})`;
    const alpha = c.values["alpha"];
    const it = document.createElementNS(SVG, turned ? "line" : "circle");
    if (turned) {
      const a = (c.angle * Math.PI) / 180;
      const l = r * 1.6;
      it.setAttribute("x1", (x - Math.cos(a) * l).toFixed(1));
      it.setAttribute("y1", (y - Math.sin(a) * l).toFixed(1));
      it.setAttribute("x2", (x + Math.cos(a) * l).toFixed(1));
      it.setAttribute("y2", (y + Math.sin(a) * l).toFixed(1));
      it.setAttribute("stroke", colour);
      it.setAttribute("stroke-width", "1.4");
      it.setAttribute("stroke-linecap", "round");
    } else {
      it.setAttribute("cx", x.toFixed(1));
      it.setAttribute("cy", y.toFixed(1));
      it.setAttribute("r", r.toFixed(1));
      it.setAttribute("fill", colour);
    }
    if (alpha !== undefined) it.setAttribute("opacity", String(Math.min(1, Math.max(0.15, alpha))));
    svg.append(it);
  }
  if (moving) {
    const arrow = document.createElementNS(SVG, "path");
    arrow.setAttribute("d", "M27 9a12 12 0 1 1-14 0M27 9l-4.5-.5M27 9l-.6 4.4");
    arrow.setAttribute("class", "thumb-motion");
    svg.append(arrow);
  }
  return svg;
}
