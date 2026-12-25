// Shaping in place (docs/implementation-steps.md, step 232): what is chosen in
// Edit has a box with handles, as in a photo editor. Its middle moves it, a
// corner scales it, a side makes it wider or taller, ↻ turns it, a dot in its
// colour changes the colour.
//
// This is the arithmetic, apart from the page: where a kind's handles are
// (its own `handles`, src/library/components.ts), what a drag asks for, and
// what that makes of every copy on the way. The page draws them and listens
// (web/main.ts).
//
// While a finger is down nothing is made again: the values asked for are
// written over the running ones (`previewed`), whatever the size of the
// group, and the edit is made once, on letting go (`written`).

import { componentProperties, evaluate, withProperty, type ComponentKind, type ComponentPlace, type ComponentUse, type EntityDefinition, type Registry, type Scope, type ShapeHandle } from "../../src/scene/index.ts";

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A box in a frame of its own, y down. */
export interface Sides {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** A handle where it sits in that frame. */
export interface HandleAt extends Point {
  readonly name: string;
  /** On the shape itself, not its box. */
  readonly own?: boolean;
  readonly between?: boolean;
}

/** What a drag asks for, as changes: of properties, of the place in the frame the shape is put in, and degrees of turn. */
export interface Change {
  readonly by: Readonly<Record<string, number>>;
  readonly dx: number;
  readonly dy: number;
  readonly turn: number;
}
export const NO_CHANGE: Change = { by: {}, dx: 0, dy: 0, turn: 0 };

/** `p` turned `degrees` clockwise (y down) and made `scale` times as long. */
export function turned(p: Point, degrees: number, scale = 1): Point {
  const a = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(a) * scale, Math.sin(a) * scale];
  return { x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos };
}

/** A shape's values by its own names, as it is drawn: how far it reaches is as laid out, from its parent's edge if it is anchored there. */
export function drawnValues(component: string, use: ComponentUse, kind: ComponentKind, place: ComponentPlace, values: Readonly<Record<string, number>>, registry: Registry): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, spec] of Object.entries(componentProperties(use, registry))) out[key] = values[`${component}.${key}`] ?? spec.rest;
  if (kind.reach !== undefined) out[kind.reach] = place.reach / (place.scale || 1) / Math.max(0.01, out.tall ?? 1);
  return out;
}

/** The sides of a shape's box, from its values as drawn; undefined for a kind that has none. */
export function sidesOf(kind: ComponentKind, drawn: Scope): Sides | undefined {
  if (kind.box === undefined) return undefined;
  const { left, right, top, bottom } = kind.box;
  return { left: evaluate(left, drawn), right: evaluate(right, drawn), top: evaluate(top, drawn), bottom: evaluate(bottom, drawn) };
}

/** The box, unturned, round a shape's own box put at `at`; for an `oval` within it, round that alone. */
export function boundsOf(sides: Sides, at: { readonly x: number; readonly y: number; readonly angle: number; readonly scale: number }, oval = false): Sides {
  const middle = turned({ x: (sides.left + sides.right) / 2, y: (sides.top + sides.bottom) / 2 }, at.angle, at.scale);
  const a = (at.angle * Math.PI) / 180;
  const [cos, sin] = [Math.abs(Math.cos(a) * at.scale), Math.abs(Math.sin(a) * at.scale)];
  const [w, h] = [Math.abs(sides.right - sides.left) / 2, Math.abs(sides.bottom - sides.top) / 2];
  const [across, down] = oval ? [Math.hypot(w * cos, h * sin), Math.hypot(w * sin, h * cos)] : [w * cos + h * sin, w * sin + h * cos];
  return { left: at.x + middle.x - across, right: at.x + middle.x + across, top: at.y + middle.y - down, bottom: at.y + middle.y + down };
}

/** The box, unturned, round the lines a path is drawn along, put at `at`, each `thick` wide in the path's own pixels; undefined with no point on them. */
export function linedBounds(lines: readonly (readonly Point[])[], thick: number, at: { readonly x: number; readonly y: number; readonly angle: number; readonly scale: number }): Sides | undefined {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const line of lines) {
    for (const point of line) {
      const { x, y } = turned(point, at.angle, at.scale);
      [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
    }
  }
  if (left > right) return undefined;
  const half = (thick * Math.abs(at.scale)) / 2;
  return { left: at.x + left - half, right: at.x + right + half, top: at.y + top - half, bottom: at.y + bottom + half };
}

/** Its handles, where they are; one whose `when` is not above 0 is not there. */
export function handlesOf(kind: ComponentKind, drawn: Scope): HandleAt[] {
  return (kind.handles ?? []).filter((h) => h.when === undefined || evaluate(h.when, drawn) > 0).map((h) => ({ name: h.name, x: evaluate(h.x, drawn), y: evaluate(h.y, drawn), ...(h.own === true ? { own: true } : {}), ...(h.between === true ? { between: true } : {}) }));
}

/** What taking the handle to `to` asks for; `own` is the shape's turn and scale in the frame it is put in. */
export function draggedTo(handle: ShapeHandle, drawn: Scope, to: Point, own: { readonly angle: number; readonly scale: number }): Change {
  const scope = { ...drawn, x: to.x, y: to.y };
  const by: Record<string, number> = {};
  for (const [key, formula] of Object.entries(handle.set ?? {})) {
    const next = evaluate(formula, scope);
    // Nearly as wide as it is tall: just as wide.
    const other = key === "stretch" ? drawn.tall : key === "tall" ? drawn.stretch : undefined;
    by[key] = (other !== undefined && Math.abs(next / other - 1) < 0.04 ? other : next) - (drawn[key] ?? 0);
  }
  const moved = handle.move === undefined ? { x: 0, y: 0 } : turned({ x: evaluate(handle.move.x, scope), y: evaluate(handle.move.y, scope) }, own.angle, own.scale);
  return { by, dx: moved.x, dy: moved.y, turn: handle.turn === undefined ? 0 : evaluate(handle.turn, scope) };
}

/** `angle` brought to the nearest eighth of a turn, if it is within 4° of it. */
export function snapped(angle: number): number {
  const near = Math.round(angle / 45) * 45;
  return Math.abs(angle - near) <= 4 ? near : Math.round(angle);
}

/** What is shaped: the component drawn, the one its properties are written to, and every copy that follows. */
export interface Shaping {
  readonly shown: string;
  readonly control: string;
  readonly copies: readonly string[];
}

/** What each property a change names is made: from what the shown shape is at rest, which steps may have given it. */
function restOf(definition: EntityDefinition, component: string, key: string, registry: Registry): number {
  return componentProperties(definition.components![component]!, registry)[key]?.rest ?? 0;
}

/**
 * The running values of every copy with `change` made, from `values` as they
 * were when the drag began: what an edit will make, seen at once.
 */
export function previewed(definition: EntityDefinition, shaping: Shaping, change: Change, values: Readonly<Record<string, number>>, registry: Registry): Record<string, number> {
  const out: Record<string, number> = {};
  const { shown, control, copies } = shaping;
  const own = { angle: values[`${control}.angle`] ?? 0, scale: values[`${control}.scale`] || 1 };
  const now = (component: string, key: string) => values[`${component}.${key}`] ?? restOf(definition, component, key, registry);
  for (const copy of copies) {
    for (const [key, by] of Object.entries(change.by)) {
      // A copy whose own differs (a hue of its own) takes the one value, as it will; what moves it goes on top.
      out[`${copy}.${key}`] = now(copy, key) - restOf(definition, copy, key, registry) + restOf(definition, shown, key, registry) + by;
    }
    if (change.turn !== 0) out[`${copy}.angle`] = now(copy, "angle") + change.turn;
    if (change.dx !== 0 || change.dy !== 0) {
      // Each in its own copy's frame: one facing out moves outward.
      const moved = turned({ x: change.dx, y: change.dy }, now(copy, "angle") - own.angle, now(copy, "scale") / own.scale);
      out[`${copy}.x`] = now(copy, "x") + moved.x;
      out[`${copy}.y`] = now(copy, "y") + moved.y;
    }
  }
  return out;
}

const rounded = (value: number, step: number): number => Math.round(value / step) / Math.round(1 / step);

/** The definition with `change` made, for good. */
export function written(definition: EntityDefinition, shaping: Shaping, change: Change, registry: Registry): EntityDefinition {
  const { shown, control } = shaping;
  const specs = componentProperties(definition.components![control]!, registry);
  const next: Record<string, number> = {};
  for (const [key, by] of Object.entries(change.by)) if (by !== 0) next[key] = (restOf(definition, shown, key, registry) + by) / (definition.components![shown]!.fitted?.[key] || 1);
  if (change.turn !== 0) next.angle = (((specs.angle!.rest + change.turn + 180) % 360) + 360) % 360 - 180;
  if (change.dx !== 0) next.x = specs.x!.rest + change.dx;
  if (change.dy !== 0) next.y = specs.y!.rest + change.dy;
  for (const [key, value] of Object.entries(next)) {
    const spec = specs[key];
    if (spec === undefined) continue;
    const rest = key.endsWith(".h") ? ((value % 360) + 360) % 360 : value;
    const to = rounded(rest, key.includes(".") || spec.advanced === true ? 0.001 : spec.type === "length" ? (definition.components![shown]!.fitted === undefined ? 0.1 : 0.01) : spec.type === "angle" ? 1 : 0.01);
    // A range narrower than where it was taken widens to it, as for its slider.
    definition = withProperty(definition, `${control}.${key}`, { rest: to, ...(spec.range === undefined ? {} : { range: { min: Math.min(spec.range.min, to), max: Math.max(spec.range.max, to) } }) }, registry);
  }
  return definition;
}

/** How an oval over a shape measures a touch, in the view's px: its middle, half its width and height, its turn. */
export interface Oval extends Point {
  readonly across: number;
  readonly down: number;
  readonly angle: number;
}

/** The oval over a shape placed at `at` on the screen: as far as it reaches up and down, as much wider as its box is. */
export function ovalOf(sides: Sides, at: { readonly x: number; readonly y: number; readonly angle: number; readonly scale: number; readonly reach: number }): Oval {
  const [w, h] = [(sides.right - sides.left) / 2, (sides.bottom - sides.top) / 2];
  const middle = { x: (sides.left + sides.right) / 2, y: (sides.top + sides.bottom) / 2 };
  const off = turned(middle, at.angle, at.scale);
  const centred = Math.hypot(middle.x, middle.y) < 0.01;
  const down = centred ? at.reach : h * at.scale;
  return { x: at.x + off.x, y: at.y + off.y, across: centred ? at.reach * (h > 0 ? w / h : 1) : w * at.scale, down, angle: at.angle };
}
