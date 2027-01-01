// Drawing a scene: every component of every entity and live template
// instance, as one instance of one mesh, drawn in one call (docs/performance-plan.md, C).
//
// An entity is made of components (docs/model-review.md, point 7), each drawn
// as its kind's shape (shapes.ts) from the component's own properties
// ("disc.radius" is the disc's radius), where `layout` (src/scene/entity.ts)
// places it: moved, turned and scaled with its parent if it is nested, its
// reach measured from its parent's edge if anchored there. Each frame, `sync`
// writes one row a component into an instance buffer, in draw order, and
// tells the mesh how many rows to draw. A component not shown (its entity
// hidden, its instance not live) is left out, so the rows stay packed.
//
// A kind drawn from a list of corners has them in a second buffer, in the same
// order; it and the shader that reads it are made only once a scene has such a
// kind, so the others cost what they did. So with one drawn from images
// (images.ts): only a scene that has some has the shader that reads them.
//
// Draw order is the scene's (src/scene/layers.ts): its entities as listed,
// what one spawned just behind it, and within an entity its layers, back to
// front, each whole. One blend, premultiplied "over", draws bodies and light
// alike (shapes.ts), so while nothing is blended otherwise it is all one call.
//
// Where a layer is blended, or a group is faded as one picture, `sync` breaks
// the rows into runs, a mesh each, and says how they go together (`ops`):
// layers.ts draws them. Only what needs a picture of its own has one. Covering
// and adding a group's parts one by one is the same as doing it whole. A layer
// clipped to the one beneath it is drawn in that one's picture, or cut by it;
// a filter is a step of its own, on what is drawn so far.
//
// A shape with a shadow is two rows: the same shape moved, blurred and in the
// shadow's colour, then itself. One without costs nothing more.
//
// The renderer names no kind and no property: a kind's reach and its lengths
// come from the kind, its look from shapes.ts. Each component's properties are
// looked up once, when it is first drawn, not on every frame.

import * as THREE from "three/webgpu";
import { attribute, clamp, Discard, floor, Fn, If, max, min, positionGeometry, varying, vec2, vec3, vec4 } from "three/tsl";
import { baseAt, componentKind, componentProperties, exposedInto, guideOf, isLive, layersOf, layout, pathName, withControl, type ArrangementRoot, type ComponentPlace, type ComponentUse, type Entity, type EntityDefinition, type Layer, type Position, type Registry, type Scene } from "../../src/scene/index.ts";
import { BLENDS, EFFECTS, THROUGH } from "../../src/library/index.ts";
import { calmed, stillsOf, type Still } from "./calm.ts";
import { drawnOf, edgeLine, piecesOf, type Line, type Piece } from "./along.ts";
import { oklchToLinearNode } from "./colour-node.ts";
import { ADDS, AS_IT_IS, blurShadow, casts, CORNER_ROW, COVERS, KINDS, laidAs, packFrame, packShadow, packSurface, ROUND_END, ROW, SHAPES, type Cover, type ShapeKind } from "./shapes.ts";

/** A box of the scene, y up. */
export interface Lit {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

export interface SceneDrawing {
  /**
   * Bring every shape up to date with the scene. An entity `shown` says no
   * to is not drawn, nor are the template instances it spawned. With `only`,
   * nothing is drawn but components it holds, so no template instance is.
   */
  sync(scene: Scene, shown?: (entity: string) => boolean, only?: ReadonlySet<string>): void;
  /** How many components the last sync drew. */
  readonly count: number;
  /** Whether shapes move less than their values say (calm.ts): Reduce Motion, in Play. */
  calm: boolean;
  /** How its meshes go together, back to front; undefined when one mesh is all there is, to be drawn as it is. */
  readonly ops: readonly Op[] | undefined;
  /** The box the last sync's shapes are in, in the scene's units, y up; empty (left past right) if it drew none. */
  readonly lit: Lit;
  /** Done with: its meshes are off the stage and their buffers given back. */
  dispose(): void;
}

/** A step of drawing a scene with something blended in it: a mesh as it is, or a picture of its own, then laid on what is there. */
export type Op = THREE.Mesh | Laid | Filtered;
/** A picture that cuts another: it shows only where this one's drawing is, or, `outside`, only where it is not. */
export interface Mask {
  readonly ops: Op[];
  readonly box: Lit;
  readonly outside: boolean;
}
export interface Laid {
  readonly ops: Op[];
  /** One of `BLENDS`. */
  readonly blend: string;
  readonly opacity: number;
  /** Where it is, in the scene's units, y up. */
  readonly box: Lit;
  /** Laid only on what is there, whose edge it keeps: it is clipped inside it. */
  readonly inside?: boolean;
  /** It holds shapes that cover, and one light at most: each laid inside by itself is all of it laid inside. */
  readonly apart?: boolean;
  /** It is one shape, or several that meet nowhere: no two of them are ever on one pixel. */
  readonly sole?: boolean;
  /** As far as its shapes reach, before it was cut to what it is inside of; missing where that is `box`. */
  readonly whole?: Lit;
  readonly mask?: Mask;
}
/** What is drawn so far, changed (src/library/effects.ts, `FILTERS`). */
export interface Filtered {
  readonly filter: string;
  /** Whose it is, for one that remembers. */
  readonly key: string;
  readonly values: Readonly<Record<string, number>>;
  /** Its centre, y down. */
  readonly at: Position;
  readonly opacity: number;
  readonly box: Lit;
  readonly mask?: Mask;
}
export const isLaid = (op: Op): op is Laid => "blend" in op;
export const isFiltered = (op: Op): op is Filtered => "filter" in op;

/** The most steps of one frame that read what is beneath, blended, clipped or filters; past them, the rest are laid on as they are. */
export const MOST_READS = 64;
/** Whether a blend needs what is beneath it: covering and adding do not. */
export const reads = (blend: string | undefined): boolean => blend !== undefined && blend !== "normal" && blend !== "add" && blend !== THROUGH;

/** One component, as drawn: its shape, where its values come from, and a record they are copied into. */
interface Part {
  readonly shape: ShapeKind;
  readonly kind: number;
  /** Its opacity's name in its entity, and how it covers when it is laid down with the rest. */
  readonly opacity: string;
  readonly cover: Cover;
  /** It gives light, and covers nothing. */
  readonly light: boolean;
  /** Its own blend, when it holds nothing else: what holds more is a layer that blends, itself only a part of it. */
  readonly blend: string | undefined;
  readonly component: string;
  /** Its own names and the entity's names for them: ["radius", "disc.radius"] ... */
  readonly names: readonly (readonly [string, string])[];
  /** Those read only while another is above 0 (its kind's `with`), by that one's name in the entity. */
  readonly only: readonly { readonly by: string; readonly names: readonly (readonly [string, string])[]; readonly lengths: readonly string[] }[];
  readonly reach: string;
  readonly lengths: readonly string[];
  /** Its values this frame, as the shape reads them; reused. */
  readonly own: Record<string, number>;
  /** For a path with a stroke: the lines it is drawn along. */
  readonly trace?: Trace;
  /** For a body of which only part of its stroke may be drawn (along.ts): the same part, a piece of its line. */
  readonly stretch?: Part;
}

/**
 * The lines a path's stroke is drawn along, in the path's own frame, a row from
 * each point to the next: those its layout makes as written, and made again
 * when something moves one of its knobs, so the line stays under its copies.
 */
interface Trace {
  readonly group: string;
  readonly root: ArrangementRoot;
  /** Its knobs, by their names in the entity, and what each was when the lines were made. */
  readonly knobs: readonly (readonly [string, string])[];
  readonly at: number[];
  lines: readonly Line[];
  /** The part as its fill is written: slices, not lines. */
  readonly fill: Part;
}
const linesOf = (root: ArrangementRoot, registry: Registry): Line[] => guideOf(root, registry).map((line) => thinned(line));
/** The trace's lines for the values its knobs have now. */
function tracedNow(trace: Trace, component: string, values: Readonly<Record<string, number>>, registry: Registry): readonly Line[] {
  let moved = false;
  trace.knobs.forEach(([, full], k) => {
    const now = values[full];
    if (now === undefined || now === trace.at[k]) return;
    trace.at[k] = now;
    moved = true;
  });
  if (!moved) return trace.lines;
  const root = trace.knobs.reduce((root, [knob], k) => withControl(trace.group, root, component, knob, trace.at[k]!, registry) ?? root, trace.root);
  return (trace.lines = linesOf(root, registry));
}

/** A line with the points left out that it passes within `near` pixels of anyway: a ring keeps about a hundred, a straight line its ends. */
function thinned<P extends { readonly x: number; readonly y: number }>(line: readonly P[], near = 0.04): P[] {
  const out = [line[0]!];
  let from = 0;
  for (let to = 2; to < line.length; to++) {
    const [a, b] = [line[from]!, line[to]!];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const long = Math.hypot(dx, dy);
    let clear = long > 0;
    for (let k = from + 1; clear && k < to; k++) clear = Math.abs((line[k]!.x - a.x) * dy - (line[k]!.y - a.y) * dx) / long <= near;
    if (clear) continue;
    out.push(line[to - 1]!);
    from = to - 1;
  }
  out.push(line[line.length - 1]!);
  return out;
}

/** What leaves part of a line undrawn. */
const ENDS = ["strokeStart", "strokeEnd", "strokeTaper"] as const;

/** The most a path turns at a point, as the tangent of half of it, and still goes smoothly on there: about 30° in all. */
const SMOOTH = 0.27;
/** How a stroke `thick` wide is cut at each point of `line`: the tangent of half the turn there where it goes smoothly on, `ROUND_END` at a corner and at an open end. A closed line's first and last are one point. */
export function joinsOf(line: Line, thick: number): number[] {
  const last = line.length - 1;
  const closed = last > 2 && Math.hypot(line[last]!.x - line[0]!.x, line[last]!.y - line[0]!.y) < 0.01;
  const at = (k: number): number => {
    const [a, b, c] = [line[k === 0 ? last - 1 : k - 1]!, line[k]!, line[k === last ? 1 : k + 1]!];
    const [ux, uy, vx, vy] = [b.x - a.x, b.y - a.y, c.x - b.x, c.y - b.y];
    const [u, v] = [Math.hypot(ux, uy), Math.hypot(vx, vy)];
    if (!(u > 0 && v > 0)) return ROUND_END;
    const half = Math.tan(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) / 2);
    // Bent tighter than the stroke is wide, the cuts of a short stretch would cross.
    return Math.abs(half) <= SMOOTH && (Math.abs(half) * thick) / 2 < Math.min(u, v) / 2 ? half : ROUND_END;
  };
  return line.map((_, k) => ((k === 0 || k === last) && !closed ? ROUND_END : at(k)));
}

/** A layer as drawn: what is in it back to front, itself where its own part is. */
interface Node {
  readonly holds: readonly Held[];
  /** Its opacity's name in its entity. */
  readonly opacity: string;
  readonly blend: string | undefined;
  /** Something in it reads what is beneath: it is one picture unless it lets that through. */
  readonly reading: boolean;
  /** Laying its parts down one by one, each faded, is the same as fading them as one: there is one, or all are light. */
  readonly parted: boolean;
  /** All it holds is light, added. */
  readonly light: boolean;
}
/** Whether nothing it holds is light. */
const bodies = (it: Held): boolean => (isNode(it) ? it.holds.every(bodies) : isClipped(it) || isFilter(it) ? false : !it.light);
/** A filter: it changes what is beneath it, as far as its picture goes. */
interface Filter {
  readonly filter: string;
  readonly component: string;
  readonly opacity: string;
  readonly names: readonly (readonly [string, string])[];
}
/** A layer and those clipped to it, back to front. */
interface Clipped {
  readonly base: Node | Part;
  /** The base is there only to cut: it is not drawn. */
  readonly hidden: boolean;
  readonly inside: readonly (Node | Part | Filter)[];
  readonly outside: readonly (Node | Part | Filter)[];
}
type Held = Node | Part | Filter | Clipped;
const isNode = (it: Held): it is Node => "holds" in it;
const isFilter = (it: Held): it is Filter => "filter" in it;
const isClipped = (it: Held): it is Clipped => "base" in it;
/** Whether it reads what is beneath the picture it is drawn in. */
const readsUnder = (it: Held): boolean => {
  if (isFilter(it)) return true;
  if (isClipped(it)) return it.hidden ? [...it.inside, ...it.outside].some(readsUnder) : [it.base, ...it.outside].some(readsUnder);
  return reads(it.blend) || (isNode(it) && it.blend === THROUGH && it.reading);
};

/** An entity or instance, as drawn: its parts, and what this frame gives them. */
interface Drawn {
  readonly definition: EntityDefinition;
  /** Its parts back to front, and the same as layers. */
  readonly parts: readonly Part[];
  readonly layers: readonly Held[];
  /** Its key among those drawn. */
  readonly key: string;
  /** Something in it is blended, clipped or a filter; and the opacities of what holds more than itself. */
  readonly blended: boolean;
  readonly holders: readonly string[];
  /** The sync that last saw it, and whether it is shown at that sync. */
  frame: number;
  /** Its place in the scene's order at that sync: entities, then template instances. */
  seq: number;
  on: boolean;
  /** What of it moves less under Reduce Motion, once that was asked (calm.ts). */
  stills?: readonly Still[];
  /** Its values and its components' places this frame: kept, and written over each frame. */
  values: Record<string, number>;
  /** Where they were last read from (`exposedInto`). */
  readonly kept: { from?: unknown };
  readonly places: Record<string, ComponentPlace>;
  at: Position;
}

/** How the kind `name` is drawn, checked against the properties its entity has `exposed` under `prefix`: every property the kind has. */
function shapeOf(exposed: ReadonlySet<string>, name: string, prefix: string, registry: Registry): ShapeKind {
  const shape = Object.hasOwn(SHAPES, name) ? SHAPES[name] : undefined;
  const kind = Object.hasOwn(registry.components ?? {}, name) ? registry.components![name] : undefined;
  if (shape === undefined || kind === undefined) throw new Error(`no component kind is drawn as "${name}"`);
  for (const [property, { spare }] of Object.entries(kind.properties)) {
    if (spare !== true && !exposed.has(prefix + property)) throw new Error(`a ${name} draws "${prefix + property}", which the entity does not expose`);
  }
  return shape;
}

/** An entity's layers, as drawn. A kind that is heard (a voice) is played by web/audio/voices.ts, an unseen one (a pivot) is neither. */
function drawnFrom(entity: Entity, definition: EntityDefinition, registry: Registry): Pick<Drawn, "parts" | "layers" | "blended" | "holders"> {
  const exposed = new Set(entity.exposes.properties);
  const parts: Part[] = [];
  const holders: string[] = [];
  let blended = false;
  const known = (blend: string | undefined): void => {
    if (blend !== undefined && blend !== THROUGH && !Object.hasOwn(BLENDS, blend)) throw new Error(`no blend is called "${blend}"`);
  };
  known(definition.blend);
  /** Layers beside each other, back to front, those clipped with what they are clipped to (`baseAt`). `own` draws what holds them. */
  const together = (beside: readonly (Layer | null)[], own: () => Node | Part | Filter): Held[] => {
    const clipped = new Map<Layer | null, { base: Node | Part; hidden: boolean; inside: (Node | Part | Filter)[]; outside: (Node | Part | Filter)[] }>();
    const all: { layer: Layer | null; drawn: Held }[] = [];
    beside.forEach((layer, k) => {
      const drawn = layer === null ? own() : from(layer);
      const clip = layer?.use.clip;
      if (clip !== undefined && layer!.use.hidden === true) return;
      const base = clip === undefined ? undefined : baseAt(beside, k, (it) => ({ clip: it?.use.clip !== undefined, filter: it !== null && componentKind(it.use, registry).filter === true }));
      const at = base === undefined ? undefined : all.find((it) => it.layer === base);
      if (at === undefined) return void all.push({ layer, drawn });
      let set = clipped.get(base!);
      if (set === undefined) {
        blended = true;
        clipped.set(base!, (set = { base: at.drawn as Node | Part, hidden: base?.use.mask === true, inside: [], outside: [] }));
        at.drawn = set;
      }
      (clip === "outside" ? set.outside : set.inside).push(drawn);
    });
    return all.filter(({ layer }) => layer?.use.hidden !== true).map(({ drawn }) => drawn);
  };
  /** What shapes a path's line: its width and height alone, and its steps' knobs; not where it is, nor how it looks. */
  const traceOf = (group: string, component: string, use: ComponentUse, part: Part): Trace => {
    const fill: Part = { ...part, shape: SHAPES.wedge!, kind: KINDS.indexOf("wedge") };
    // A group's own path is made again as its knobs move; one nested in another is drawn as it was made.
    const root = component === pathName(group) ? definition.arrangements?.[group] : undefined;
    if (root === undefined) return { group, root: use.traces as ArrangementRoot, knobs: [], at: [], lines: linesOf(use.traces as ArrangementRoot, registry), fill };
    const own = componentKind(use, registry).properties;
    const knobs = Object.entries(use.knobs ?? {}).filter(([knob]) => knob !== "along" && !Object.hasOwn(own, knob));
    return { group, root, knobs: knobs.map(([knob]) => [knob, `${component}.${knob}`] as const), at: knobs.map(([, spec]) => spec.rest), lines: linesOf(root, registry), fill };
  };
  const from = ({ component, use, seen, holds }: Layer): Node | Part | Filter => {
    const { blend } = use;
    known(blend);
    const own = (): Part | Filter => {
      const kind = componentKind(use, registry);
      if (kind.filter === true) {
        blended = true;
        return { filter: use.kind, component, opacity: `${component}.opacity`, names: Object.keys(EFFECTS[use.kind]!.properties).filter((name) => Object.hasOwn(kind.properties, name)).map((name) => [name, `${component}.${name}`] as const) };
      }
      const shape = shapeOf(exposed, use.kind, `${component}.`, registry);
      const read = (which: (by: string | undefined) => boolean) => Object.entries(kind.properties).filter(([name, property]) => which(property.with) && (property.spare !== true || exposed.has(`${component}.${name}`)));
      const named = (which: (by: string | undefined) => boolean) => read(which).map(([name]) => [name, `${component}.${name}`] as const);
      const lengths = (which: (by: string | undefined) => boolean) => read(which).filter(([name, p]) => p.type === "length" && name !== kind.reach).map(([name]) => name);
      const plain: Part = {
        shape,
        kind: KINDS.indexOf(use.kind),
        opacity: `${component}.opacity`,
        cover: holds.length > 1 || blend === undefined ? AS_IT_IS : blend === "add" ? ADDS : blend === "normal" ? COVERS : AS_IT_IS,
        light: kind.light === true,
        blend: holds.length > 1 ? undefined : blend,
        component,
        names: named((by) => by === undefined),
        only: [...new Set(Object.values(kind.properties).flatMap((property) => property.with ?? []))].map((by) => ({ by: `${component}.${by}`, names: named((it) => it === by), lengths: lengths((it) => it === by) })),
        reach: kind.reach ?? "",
        lengths: lengths((by) => by === undefined),
        own: {},
      };
      // A path that draws itself: along the line its layout makes.
      const part: Part = use.traces === undefined || use.made === undefined ? plain : { ...plain, trace: traceOf(use.made, component, use, plain) };
      if (part.trace === undefined && ENDS.some((name) => exposed.has(`${component}.${name}`)) && Object.hasOwn(kind.properties, "strokeWidth")) (part as { stretch?: Part }).stretch = { ...plain, shape: SHAPES.path!, kind: KINDS.indexOf("path") };
      parts.push(part);
      return part;
    };
    if (reads(blend)) blended = true;
    if (holds.length === 1 && holds[0] === null) return own();
    const inside = together(seen ? holds : holds.filter((held) => held !== null), own);
    holders.push(`${component}.opacity`);
    // One that is all light adds up the same, added whole or a part at a time.
    const light = inside.every((it) => !isFilter(it) && !isClipped(it) && (isNode(it) ? it.light : ((it.light && it.cover === AS_IT_IS) || it.cover === ADDS) && !reads(it.blend)));
    if (blend === "add" && !light) blended = true;
    return {
      holds: inside,
      opacity: `${component}.opacity`,
      blend,
      reading: inside.some(readsUnder),
      parted: light || (inside.length === 1 && !isFilter(inside[0]!) && !isClipped(inside[0]!) && (!isNode(inside[0]!) || inside[0].parted)),
      light: light && (blend === undefined || blend === "normal" || blend === "add" || blend === THROUGH),
    };
  };
  const layers = together(layersOf(definition, registry), () => {
    throw new Error("an entity draws nothing itself");
  });
  // With nothing blended or clipped, what is hidden is only left out.
  const shown = (it: Held): readonly Part[] => (isNode(it) ? it.holds.flatMap(shown) : isFilter(it) || isClipped(it) ? [] : [it]);
  return { parts: blended ? parts : layers.flatMap(shown), layers, blended, holders };
}

/** Each component's properties at rest: what one only tried on (web/render/previews.ts) is drawn with, as nothing runs it. */
function atRest(definition: EntityDefinition, registry: Registry): Record<string, number> {
  const rests: Record<string, number> = {};
  for (const [name, use] of Object.entries(definition.components ?? {})) for (const [property, { rest }] of Object.entries(componentProperties(use, registry))) rests[`${name}.${property}`] = rest;
  return rests;
}

/** The values one part is drawn with: its own, unprefixed; its other lengths scaled; its reach as laid out; its turn. */
function partValues(part: Part, values: Readonly<Record<string, number>>, place: ComponentPlace): Record<string, number> {
  const own = part.own;
  for (const [name, full] of part.names) own[name] = values[full]!;
  for (const name of part.lengths) own[name]! *= place.scale;
  for (const { by, names, lengths } of part.only) {
    if (!(values[by]! > 0)) continue;
    for (const [name, full] of names) own[name] = values[full]!;
    for (const name of lengths) own[name]! *= place.scale;
  }
  own[part.reach] = place.reach;
  // Its height alone is in its reach already: what is left is how wide it is for that.
  if (own.tall !== undefined && own.tall !== 1) {
    const tall = Math.max(0.01, own.tall);
    own.stretch! /= tall;
    if (own.spread !== undefined) own.spread *= tall;
  }
  // Its turn as laid out: its parents' added to its own.
  own.angle = place.angle;
  return own;
}

/**
 * The instance attributes are named `shape...`: plain names such as `where`
 * are reserved words in WGSL, WebGPU's shader language.
 *
 * A mesh a run of shapes is drawn on (one for all of them, unless something
 * is blended): a unit square, made once per row of the instance buffer, moved and sized by its row in the vertex shader, and
 * coloured by its kind's shape in the fragment shader.
 */
interface Batch {
  readonly mesh: THREE.Mesh;
  readonly rows: Float32Array;
  readonly buffer: THREE.InstancedInterleavedBuffer;
  readonly geometry: THREE.InstancedBufferGeometry;
  /** Its shader reads images. */
  readonly imaged: boolean;
  /** Each row's corners, for a scene with a kind drawn from them. */
  readonly corners?: { readonly rows: Float32Array; readonly buffer: THREE.InstancedInterleavedBuffer };
}

function batch(capacity: number, cornered: boolean, imaged: boolean): Batch {
  const square = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = square.index;
  geometry.setAttribute("position", square.getAttribute("position"));
  const rows = new Float32Array(capacity * ROW);
  const buffer = new THREE.InstancedInterleavedBuffer(rows, ROW, 1);
  buffer.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("shapePlace", new THREE.InterleavedBufferAttribute(buffer, 4, 0));
  geometry.setAttribute("shapeColour", new THREE.InterleavedBufferAttribute(buffer, 4, 4));
  geometry.setAttribute("shapeOwn", new THREE.InterleavedBufferAttribute(buffer, 4, 8));
  geometry.setAttribute("shapeFrame", new THREE.InterleavedBufferAttribute(buffer, 4, 12));
  geometry.setAttribute("shapeEdge", new THREE.InterleavedBufferAttribute(buffer, 4, 16));
  geometry.setAttribute("shapeStroke", new THREE.InterleavedBufferAttribute(buffer, 4, 20));
  let corners: Batch["corners"];
  if (cornered) {
    const at = new Float32Array(capacity * CORNER_ROW);
    corners = { rows: at, buffer: new THREE.InstancedInterleavedBuffer(at, CORNER_ROW, 1) };
    corners.buffer.setUsage(THREE.DynamicDrawUsage);
    for (let k = 0; k < CORNER_ROW / 4; k++) geometry.setAttribute(`shapeCorners${k}`, new THREE.InterleavedBufferAttribute(corners.buffer, 4, k * 4));
  }
  geometry.instanceCount = 0;
  const mesh = new THREE.Mesh(geometry, material(cornered, imaged));
  mesh.frustumCulled = false;
  return { mesh, rows, buffer, geometry, imaged, ...(corners === undefined ? {} : { corners }) };
}

const shared = new Map<string, THREE.MeshBasicNodeMaterial>();
const inside = new WeakMap<THREE.Material, THREE.MeshBasicNodeMaterial>();
/**
 * The same shader, laid only on what is there, whose cover it keeps: "over",
 * each side weighed by what is beneath, which the graphics chip does by
 * itself. So a shape clipped inside another needs no picture of its own and
 * no copy of what it is laid on.
 */
export function insideOf(material: THREE.MeshBasicNodeMaterial): THREE.MeshBasicNodeMaterial {
  let made = inside.get(material);
  if (made === undefined) {
    made = material.clone();
    made.blendSrc = THREE.DstAlphaFactor;
    made.blendSrcAlpha = THREE.ZeroFactor;
    made.blendDstAlpha = THREE.OneFactor;
    inside.set(material, made);
  }
  return made;
}
/**
 * The same shader, its colour met with what is beneath by `meets`, which reads
 * that from a copy: a blended shape by itself needs no picture of its own.
 */
export function meeting(material: THREE.MeshBasicNodeMaterial, meets: (source: THREE.Node<"vec4">) => THREE.Node<"vec4">): THREE.MeshBasicNodeMaterial {
  const made = material.clone();
  const shape = vec4(material.colorNode as THREE.Node<"vec3">, material.opacityNode as THREE.Node<"float">);
  made.fragmentNode = Fn(() => {
    const source = shape.toVar();
    // Its square's corners may be on another shape of the same layer.
    Discard(max(source.a, max(source.r, max(source.g, source.b))).lessThanEqual(0));
    return meets(source as unknown as THREE.Node<"vec4">);
  })();
  made.blending = THREE.NoBlending;
  return made;
}
/** Whether a layer clipped inside another is only shapes laid on it as they are: drawn one by one there, it is the same. */
export const isPlainInside = (op: Laid): boolean => op.inside === true && op.apart === true && op.mask === undefined && op.blend === "normal" && op.opacity >= 1 && op.ops.every((it) => !isLaid(it) && !isFiltered(it));

/** The shader every kind shares, made once, and once more with the kinds drawn from corners, or from images: a row's square in the vertex stage, its kind's shape in the fragment stage. */
function material(cornered: boolean, imaged: boolean): THREE.MeshBasicNodeMaterial {
  const which = `${cornered} ${imaged}`;
  const had = shared.get(which);
  if (had !== undefined) return had;
  const where = attribute<"vec4">("shapePlace", "vec4");
  const lcha = attribute<"vec4">("shapeColour", "vec4");
  // OKLCH to linear RGB once a corner, in the vertex stage, not once a pixel.
  const colour = vec4(varying(oklchToLinearNode(lcha.xyz)), lcha.w);
  const own = attribute<"vec4">("shapeOwn", "vec4");
  // With the corners, all a phone passes to the fragment stage: 15 vectors at least.
  const at = attribute<"vec4">("shapeEdge", "vec4");
  const stroked = attribute<"vec4">("shapeStroke", "vec4");
  // The stroke's colour, and in the same vector how much of the fill shows.
  const inked = varying(vec4(oklchToLinearNode(stroked.xyz), stroked.w.oneMinus()));
  const edge = { rounding: at.x, stroke: at.y, blur: at.z, line: inked.xyz, filled: inked.w };
  const corners = !cornered ? [] : Array.from({ length: CORNER_ROW / 4 }, (_, k) => attribute<"vec4">(`shapeCorners${k}`, "vec4"));
  const listed = corners.slice(0, corners.length * 2 / 3).flatMap((two) => [two.xy, two.zw]).map((at, k) => ({ at, side: corners[corners.length * 2 / 3 + Math.floor(k / 4)]![(["x", "y", "z", "w"] as const)[k % 4]!] }));
  // The square reaches `extent` each way from the row's centre. A box that is not square is as long as that, and turned as the shape is.
  // Every shape is worked out in its own frame: the turn undone (clockwise, on a world whose y points up), then its stretch.
  const frame = attribute<"vec4">("shapeFrame", "vec4");
  const stretch = varying(frame.x);
  const tall = at.w;
  const box = positionGeometry.xy.mul(where.z.mul(2)).mul(vec2(min(tall.reciprocal(), 1), min(tall, 1)));
  const offset = tall.equal(1).select(box, vec2(box.x.mul(frame.y).add(box.y.mul(frame.z)), box.y.mul(frame.y).sub(box.x.mul(frame.z))));
  const p = varying(vec2(offset.x.mul(frame.y).sub(offset.y.mul(frame.z)).div(frame.x), offset.x.mul(frame.z).add(offset.y.mul(frame.y))));
  const shade = Fn(() => {
    const out = vec4(0).toVar();
    const kind = where.w;
    let chain: ReturnType<typeof If> | undefined;
    KINDS.forEach((name, i) => {
      if ((!cornered && SHAPES[name]!.corners !== undefined) || (!imaged && SHAPES[name]!.imaged === true)) return;
      const draw = () => {
        out.assign(SHAPES[name]!.shade(p, colour, own, stretch, edge, listed));
      };
      const is = kind.lessThan(i + 0.5);
      chain = chain === undefined ? If(is, draw) : chain.ElseIf(is, draw);
    });
    // How it is laid down (`laidAs`): its opacity, and what of it covers.
    const cover = floor(frame.w.div(2).add(0.1));
    out.mulAssign(clamp(frame.w.sub(cover.mul(2)), 0, 1));
    If(cover.greaterThan(1.5), () => {
      out.a.assign(clamp(max(out.a, max(out.r, max(out.g, out.b))), 0, 1));
    }).ElseIf(cover.greaterThan(0.5), () => {
      out.a.assign(0);
    });
    return out;
  })();
  const made = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false });
  made.positionNode = vec3(where.xy.add(offset), 0);
  made.colorNode = shade.rgb;
  made.opacityNode = shade.a;
  // Premultiplied "over": a body covers by its alpha; light, with none, adds.
  made.blending = THREE.CustomBlending;
  made.blendEquation = THREE.AddEquation;
  made.blendSrc = THREE.OneFactor;
  made.blendDst = THREE.OneMinusSrcAlphaFactor;
  made.blendSrcAlpha = THREE.OneFactor;
  made.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  shared.set(which, made);
  return made;
}

const nowhere = (): Lit => ({ left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity });
const everywhere = (): Lit => ({ left: -Infinity, right: Infinity, bottom: -Infinity, top: Infinity });
/** Cut `box` to `by`; one that is everywhere is so because something in it reads all of the picture. */
const cutTo = (box: Lit, by: Lit): void => {
  if (box.left === -Infinity) return;
  box.left = Math.max(box.left, by.left);
  box.right = Math.min(box.right, by.right);
  box.bottom = Math.max(box.bottom, by.bottom);
  box.top = Math.min(box.top, by.top);
};
const isEmpty = (box: Lit): boolean => !(box.right > box.left && box.top > box.bottom);
const widen = (into: Lit, by: Lit): void => {
  into.left = Math.min(into.left, by.left);
  into.right = Math.max(into.right, by.right);
  into.bottom = Math.min(into.bottom, by.bottom);
  into.top = Math.max(into.top, by.top);
};

/** Filters that change each pixel by itself: only where something is drawn. */
const NEAR: ReadonlySet<string> = new Set(["adjust"]);

/** More instances than an entity ever has, so what one spawned is numbered between it and the one before. */
const APART = 1e6;

export function drawScene(stage: THREE.Scene): SceneDrawing {
  /** A batch a run; all but the first only for a scene with something blended. */
  const batches: Batch[] = [];
  /** Everything drawn so far, by key: an entity's name, or a template's name and an instance's number. */
  const drawn = new Map<string, Drawn>();
  /** The same, in draw order; made again when one is added or moves. */
  let order: Drawn[] = [];
  let changed = false;
  /** Whether anything drawn has corners of its own. */
  let cornered = false;
  /** Whether anything drawn is an image. */
  let imaged = false;
  let frame = 0;
  let count = 0;
  let calm = false;
  const lit = nowhere();
  let registry: Registry;
  /** Each entity's place in the scene, while it has templates. */
  const ranks = new Map<string, number>();

  /**
   * What `key` draws, made on first use, and again if its definition changed
   * (the editor rebuilt it). Keys tell entities and template instances apart
   * with a character names do not hold, so "spark 1" the entity and instance
   * 1 of the template "spark" never meet. A change of place in the scene's
   * order puts everything in order again.
   */
  const see = (key: string, entity: Entity, definition: EntityDefinition, seq: number): Drawn => {
    let seen = drawn.get(key);
    if (seen === undefined || seen.definition !== definition) {
      seen = { key, definition, ...drawnFrom(entity, definition, registry), frame, seq, on: false, values: atRest(definition, registry), kept: {}, places: {}, at: { x: 0, y: 0 } };
      drawn.set(key, seen);
      changed = true;
    }
    if (seen.seq !== seq) changed = true;
    seen.seq = seq;
    seen.frame = frame;
    return seen;
  };
  const give = (seen: Drawn, on: boolean, values: (into: Record<string, number>) => Record<string, number>, at: Position) => {
    seen.on = on;
    if (!on) return;
    seen.values = values(seen.values);
    if (calm) calmed(seen.values, (seen.stills ??= stillsOf(seen.definition, registry)));
    layout(seen.definition, seen.values, registry, seen.places);
    seen.at = at;
  };
  const sort = () => {
    order = [...drawn.values()].sort((a, b) => a.seq - b.seq);
    cornered = order.some(({ parts }) => parts.some((part) => part.shape.corners !== undefined));
    imaged = order.some(({ parts }) => parts.some((part) => part.shape.imaged === true));
    changed = false;
  };
  const drop = (at: number) => {
    const { mesh, geometry } = batches[at]!;
    stage.remove(mesh);
    geometry.dispose();
  };

  // ---- this frame's rows and how they go together
  /** The run rows are written to: which batch, and how many are in it. */
  let run = 0;
  let rows = 0;
  /** What is being drawn into: the scene, or the picture of the layer being gone through. */
  let ops: Op[] = [];
  let box: Lit = lit;
  let reading = 0;
  let laid = false;
  /** What is drawn is only to cut something: filters change nothing of it. */
  let cutting = false;
  /** Whether shapes are drawn with their shadows, without them, or their shadows alone. */
  let shadows: "with" | "without" | "alone" = "with";
  /** Shapes faded with their shadows as one picture, this frame. */
  let faded = 0;
  /** The centre and extent of each shape of the last layer, while more can join it. */
  let joined: number[] | undefined;
  const last = nowhere();
  /** How far the last shape written goes from its middle, any way. */
  let lastReach = 0;

  /** The batch of the run, with room for `more` rows: as large as it was, or twice. */
  const room = (more: number): Batch => {
    const had = batches[run];
    const capacity = had === undefined ? 0 : had.rows.length / ROW;
    if (had !== undefined && rows + more <= capacity && (had.corners !== undefined) === cornered && had.imaged === imaged) return had;
    const made = batch(rows + more <= capacity ? capacity : Math.max(run === 0 ? 256 : 16, (rows + more) * 2), cornered, imaged);
    if (had !== undefined) {
      made.geometry.instanceCount = had.geometry.instanceCount;
      if (rows > 0) {
        made.rows.set(had.rows.subarray(0, rows * ROW));
        if (had.corners !== undefined) made.corners?.rows.set(had.corners.rows.subarray(0, rows * CORNER_ROW));
      }
      drop(run);
      // The run is drawn on the mesh there now.
      if (ops.at(-1) === had.mesh) ops[ops.length - 1] = made.mesh;
    }
    batches[run] = made;
    stage.add(made.mesh);
    return made;
  };
  /** Write one part's row, or its shadow's, its box into `last`. */
  const write = (seen: Drawn, part: Part, own: Record<string, number>, cover: Cover, opacity: number, shadow: boolean, atX?: number, atY?: number) => {
    const into = room(1);
    if (rows === 0) ops.push(into.mesh);
    const place = seen.places[part.component]!;
    const o = rows * ROW;
    part.shape.pack(own, atX ?? seen.at.x + place.x, atY ?? seen.at.y + place.y, into.rows, o);
    if (into.corners !== undefined) part.shape.corners?.(own, into.corners.rows, rows * CORNER_ROW);
    into.rows[o + 3] = part.kind;
    if (shadow) packShadow(own, into.rows, o);
    packFrame(own, into.rows, o);
    if (part.shape.imaged === true) packSurface(own, into.rows, o);
    if (shadow) blurShadow(own, into.rows, o);
    into.rows[o + 15] = laidAs(cover, opacity);
    const [x, y, extent, tall] = [into.rows[o]!, into.rows[o + 1]!, into.rows[o + 2]!, into.rows[o + 19]!];
    let [across, up] = [extent, extent];
    lastReach = extent;
    if (tall !== 1) {
      const [wide, high] = [extent * Math.min(1, 1 / tall), extent * Math.min(1, tall)];
      const [cos, sin] = [Math.abs(into.rows[o + 13]!), Math.abs(into.rows[o + 14]!)];
      lastReach = Math.hypot(wide, high);
      [across, up] = [wide * cos + high * sin, wide * sin + high * cos];
    }
    last.left = x - across;
    last.right = x + across;
    last.bottom = y - up;
    last.top = y + up;
    if (last.left < box.left) box.left = last.left;
    if (last.right > box.right) box.right = last.right;
    if (last.bottom < box.bottom) box.bottom = last.bottom;
    if (last.top > box.top) box.top = last.top;
    rows++;
    count++;
  };
  /** Draw one part, its shadow behind it; the two are faded as one picture, while a frame has few of those. */
  /** Draw a path's stroke: a row from each point of its line to the next, where the path is now. Faded, it is one picture. */
  const traced = (seen: Drawn, part: Part, cover: Cover, opacity: number) => {
    const place = seen.places[part.component]!;
    const own = partValues(part, seen.values, place);
    const [stroke, fill] = [own.strokeWidth! > 0, own.fillAmount! > 0];
    if (!(stroke || fill) || shadows === "alone") return;
    if (opacity < 1 && faded < MOST_READS) {
      faded++;
      return lay("normal", opacity, () => traced(seen, part, cover, 1));
    }
    const turn = (place.angle * Math.PI) / 180;
    const [cos, sin] = [Math.cos(turn) * place.scale, Math.sin(turn) * place.scale];
    const [x, y] = [seen.at.x + place.x, seen.at.y + place.y];
    const lines = tracedNow(part.trace!, part.component, seen.values, registry);
    // Its fill, beneath its line: each closed line's inside as slices from its middle, fainter as one picture so none shows through another.
    const fills = () => {
      for (const line of lines) {
        const [first, end] = [line[0]!, line[line.length - 1]!];
        if (line.length < 4 || Math.hypot(end.x - first.x, end.y - first.y) > 0.5) continue;
        let [cx, cy] = [0, 0];
        for (let k = 1; k < line.length; k++) [cx, cy] = [cx + line[k]!.x / (line.length - 1), cy + line[k]!.y / (line.length - 1)];
        for (let k = 1; k < line.length; k++) {
          const [a, b] = [line[k - 1]!, line[k]!];
          const long = Math.hypot(b.x - a.x, b.y - a.y);
          if (!(long > 0)) continue;
          const [ux, uy] = [(b.x - a.x) / long, (b.y - a.y) / long];
          // The row's middle: half way from the line's middle to this piece's. The piece's own, from there: along it, and up.
          const [mx, my] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
          const [gx, gy] = [(mx + cx) / 2, (my + cy) / 2];
          own.half = (long / 2) * place.scale;
          own.mx = ((mx - gx) * ux + (my - gy) * uy) * place.scale;
          own.my = -((mx - gx) * -uy + (my - gy) * ux) * place.scale;
          own.angle = place.angle + (Math.atan2(uy, ux) * 180) / Math.PI;
          write(seen, part.trace!.fill, own, cover, opacity, false, x + gx * cos - gy * sin, y + gx * sin + gy * cos);
        }
      }
    };
    if (fill && own.fillAmount! < 1 && faded < MOST_READS) {
      faded++;
      lay("normal", own.fillAmount!, fills);
    } else if (fill) fills();
    if (!stroke) return;
    const drawn = drawnOf(own);
    for (const line of lines) {
      for (const piece of drawn === undefined ? [{ line, thick: undefined }] : piecesOf(line, drawn)) stretches(seen, part, own, piece, place.scale, cover, opacity, false);
    }
  };
  /** Draw a line in a part's own frame, `scale` times as large: a row from each of its points to the next. `own` has its stroke's width as drawn. */
  const stretches = (seen: Drawn, part: Part, own: Record<string, number>, { line, thick }: Omit<Piece, "thick"> & Partial<Piece>, scale: number, cover: Cover, opacity: number, shadow: boolean) => {
    const place = seen.places[part.component]!;
    const turn = (place.angle * Math.PI) / 180;
    const [cos, sin] = [Math.cos(turn) * scale, Math.sin(turn) * scale];
    const [x, y] = [seen.at.x + place.x, seen.at.y + place.y];
    const width = own.strokeWidth!;
    const ends = joinsOf(line, width / scale);
    for (let k = 1; k < line.length; k++) {
      const [a, b] = [line[k - 1]!, line[k]!];
      [own.from, own.to] = [ends[k - 1]!, ends[k]!];
      if (thick !== undefined) {
        own.strokeWidth = width * thick[k]!;
        own.thins = width * (thick[k]! - thick[k - 1]!);
      }
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const [mx, my] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      own.length = Math.hypot(dx, dy) * scale;
      own.angle = place.angle + (Math.atan2(dy, dx) * 180) / Math.PI;
      write(seen, part, own, cover, opacity, shadow, x + mx * cos - my * sin, y + mx * sin + my * cos);
    }
    own.strokeWidth = width;
    own.thins = 0;
  };
  /** Draw a body of which only part of its stroke shows: its fill as it is, if it has one, and that part over it. */
  const partly = (seen: Drawn, part: Part, own: Record<string, number>, pieces: readonly Piece[], cover: Cover, opacity: number) => {
    const casting = casts(own);
    if (opacity < 1 && faded < MOST_READS) {
      faded++;
      return lay(cover === ADDS ? "add" : "normal", opacity, () => put(seen, part, cover, 1));
    }
    const { strokeWidth: width, angle, stretch } = own as { strokeWidth: number; angle: number; stretch: number };
    const filled = own.fillAmount! > 0;
    const body = (shadow: boolean) => {
      if (filled) {
        own.strokeWidth = 0;
        write(seen, part, own, cover, opacity, shadow);
        own.strokeWidth = width;
        if (shadow) return;
      }
      // A line's width and height are in it already.
      own.stretch = 1;
      for (const piece of pieces) stretches(seen, part.stretch!, own, piece, 1, cover, opacity, shadow);
      own.angle = angle;
      own.stretch = stretch;
    };
    if (casting && shadows !== "without") body(true);
    if (shadows !== "alone") body(false);
  };
  const put = (seen: Drawn, part: Part, cover: Cover, opacity: number) => {
    if (part.trace !== undefined) return traced(seen, part, cover, opacity);
    const own = partValues(part, seen.values, seen.places[part.component]!);
    if (part.stretch !== undefined && own.strokeWidth! > 0) {
      const drawn = drawnOf(own);
      const line = drawn === undefined ? undefined : edgeLine(seen.definition.components![part.component]!.kind, own, own.strokeWidth! / 2);
      if (line !== undefined) return partly(seen, part, own, piecesOf(thinned(line), drawn!), cover, opacity);
    }
    if (shadows === "without" || !casts(own)) {
      if (shadows !== "alone") write(seen, part, own, cover, opacity, false);
      return;
    }
    if (shadows === "with" && opacity < 1 && faded < MOST_READS) {
      faded++;
      return lay(cover === ADDS ? "add" : "normal", opacity, () => put(seen, part, cover, 1));
    }
    write(seen, part, own, cover, opacity, true);
    if (shadows === "with") write(seen, part, own, cover, opacity, false);
  };
  /** End the run: what is drawn next is on another mesh. */
  const close = () => {
    joined = undefined;
    if (rows === 0) return;
    const { geometry, buffer, corners } = batches[run]!;
    geometry.instanceCount = rows;
    // Upload the rows drawn, not the whole buffer.
    buffer.clearUpdateRanges();
    buffer.addUpdateRange(0, rows * ROW);
    buffer.needsUpdate = true;
    if (corners !== undefined) {
      corners.buffer.clearUpdateRanges();
      corners.buffer.addUpdateRange(0, rows * CORNER_ROW);
      corners.buffer.needsUpdate = true;
    }
    run++;
    rows = 0;
  };
  /** What `inside` draws, as one picture laid on what is there. */
  const lay = (blend: string, opacity: number, inside: () => void, how: { readonly inside?: Lit; readonly apart?: boolean; readonly mask?: Mask } = {}) => {
    close();
    laid = true;
    const [outerOps, outerBox] = [ops, box];
    const one: { -readonly [K in keyof Laid]: Laid[K] } = { ops: (ops = []), blend, opacity, box: (box = nowhere()), ...(how.inside === undefined ? {} : { inside: true, apart: how.apart === true }), ...(how.mask === undefined ? {} : { mask: how.mask }) };
    inside();
    close();
    [ops, box] = [outerOps, outerBox];
    const within = how.inside ?? (how.mask?.outside === false ? how.mask.box : undefined);
    if (within !== undefined) {
      one.whole = { ...one.box };
      cutTo(one.box, within);
    }
    const [first] = one.ops;
    if (one.ops.length === 1 && !isLaid(first!) && !isFiltered(first!) && (first!.geometry as THREE.InstancedBufferGeometry).instanceCount === 1) one.sole = true;
    if (one.ops.length === 0 || isEmpty(one.box)) return;
    ops.push(one);
    widen(box, one.box);
  };
  const drawPart = (seen: Drawn, part: Part, opacity: number, only: ReadonlySet<string> | undefined) => {
    if (only?.has(part.component) === false) return;
    const { blend } = part;
    if (!reads(blend) || reading >= MOST_READS) {
      if (joined !== undefined) close();
      return put(seen, part, part.cover, opacity);
    }
    if (shadows !== "without" && seen.values[`${part.component}.shadowAmount`]! > 0) {
      reading++;
      return lay(blend!, opacity, () => put(seen, part, part.cover, 1));
    }
    // Shapes that meet nowhere blend with the same things beneath, so they are one layer.
    const before = ops.at(-1);
    if (joined !== undefined && before !== undefined && isLaid(before) && before.blend === blend) {
      const outer = { ops, box, run, rows };
      // Its extent is known once it is written, so it is written, and kept if it is clear of the others.
      run--;
      rows = batches[run]!.geometry.instanceCount;
      ops = before.ops;
      box = nowhere();
      put(seen, part, part.cover, opacity);
      const [x, y, reach] = [(last.left + last.right) / 2, (last.bottom + last.top) / 2, lastReach];
      let clear = true;
      for (let k = 0; clear && k < joined.length; k += 3) clear = Math.hypot(joined[k]! - x, joined[k + 1]! - y) >= joined[k + 2]! + reach;
      if (clear) {
        const kept = joined;
        kept.push(x, y, reach);
        widen(before.box, box);
        close();
        [ops, box] = [outer.ops, outer.box];
        widen(box, last);
        joined = kept;
        return;
      }
      count--;
      ({ ops, box, run, rows } = outer);
    }
    reading++;
    lay(blend!, 1, () => put(seen, part, part.cover, opacity));
    joined = [(last.left + last.right) / 2, (last.bottom + last.top) / 2, lastReach];
  };
  /** Change what is drawn so far, by as much as the filter shows. */
  const drawFilter = (seen: Drawn, it: Filter, opacity: number, only: ReadonlySet<string> | undefined, mask?: Mask) => {
    if (cutting || opacity <= 0 || only?.has(it.component) === false || reading >= MOST_READS) return;
    const { x, y, angle, scale } = seen.places[it.component]!;
    const values: Record<string, number> = { mix: opacity };
    for (const [name, full] of it.names) values[name] = seen.values[full]!;
    // Placed as any component is: that is the kaleidoscope's centre, turn and zoom.
    if ("x" in EFFECTS[it.filter]!.properties) Object.assign(values, { x: 0, y: 0, angle, zoom: scale });
    const near = NEAR.has(it.filter);
    const within = near ? { ...box } : everywhere();
    if (mask?.outside === false) near ? cutTo(within, mask.box) : Object.assign(within, mask.box);
    // One that remembers may still show something where there is nothing now.
    if (isEmpty(within) || (isEmpty(box) && it.filter !== "trails")) return;
    close();
    laid = true;
    reading++;
    ops.push({ filter: it.filter, key: `${seen.key}\u0000${it.component}`, values, at: { x: seen.at.x + x, y: seen.at.y + y }, opacity, box: within, ...(mask === undefined ? {} : { mask }) });
    // It reads, or lights, the whole picture.
    if (!near) widen(box, everywhere());
  };
  /** Whether any of it is drawn, when only some of the entity is. */
  const isIn = (it: Held, only: ReadonlySet<string> | undefined): boolean => only === undefined || (isNode(it) ? it.holds.some((held) => isIn(held, only)) : isClipped(it) ? isIn(it.base, only) : only.has(it.component));
  /** What a layer draws, unblended, faded all together. */
  const drawPlain = (seen: Drawn, it: Node | Part, opacity: number, only: ReadonlySet<string> | undefined) => {
    if (!isNode(it)) {
      if (only?.has(it.component) === false) return;
      if (joined !== undefined) close();
      return put(seen, it, it.cover === COVERS ? COVERS : AS_IT_IS, opacity);
    }
    const inside = (each: number) => {
      for (const held of it.holds) drawLayer(seen, held, each, only, it.opacity);
    };
    if (opacity >= 1 || it.parted) return inside(opacity);
    lay("normal", opacity, () => inside(1));
  };
  /** A layer's own blend, for what is laid as a picture. */
  const laying = (it: Node | Part): string => (it.blend === undefined || it.blend === THROUGH ? "normal" : it.blend);
  const drawClipped = (seen: Drawn, { base, hidden, inside, outside }: Clipped, opacity: number, only: ReadonlySet<string> | undefined, whole: string | undefined): void => {
    // The base alone: seen for itself, to be changed.
    if (only !== undefined && isIn(base, only) && ![...inside, ...outside].some((it) => isIn(it, only))) return drawLayer(seen, base, opacity, only, whole);
    const opacityOf = (it: Node | Part | Filter) => (it.opacity === whole ? 1 : clamped(seen.values[it.opacity]));
    // By itself, or past what a frame can do: as if it were not clipped.
    if (!isIn(base, only) || reading >= MOST_READS) {
      if (!hidden) drawLayer(seen, base, opacity, only, whole);
      for (const it of [...inside, ...outside]) if (!isFilter(it)) drawLayer(seen, it, opacity, only, whole);
      return;
    }
    const own = opacityOf(base);
    /** The base drawn once more, to cut by; made when first needed. */
    let cut: { ops: Op[]; box: Lit } | undefined;
    const cutter = () => {
      if (cut !== undefined) return cut;
      close();
      const before = { ops, box, count, cutting, shadows };
      cut = { ops: (ops = []), box: (box = nowhere()) };
      cutting = true;
      // A shadow is no part of the shape that cuts.
      shadows = "without";
      if (own > 0) drawPlain(seen, base, own, only);
      close();
      ({ ops, box, count, cutting, shadows } = before);
      return cut;
    };
    const masked = (it: Node | Part | Filter, out: boolean) => {
      const { ops: by, box: where } = cutter();
      if (by.length === 0) return out ? drawLayer(seen, it, opacity, only, whole) : undefined;
      const mask: Mask = { ops: by, box: where, outside: out };
      const all = opacityOf(it) * opacity;
      if (isFilter(it)) return drawFilter(seen, it, all, only, mask);
      if (all <= 0) return;
      reading++;
      lay(laying(it), all, () => drawPlain(seen, it, 1, only), { mask });
    };
    if (hidden) for (const it of inside) masked(it, false);
    else if (inside.length === 0) drawLayer(seen, base, opacity, only, whole);
    else if (own * opacity > 0) {
      const were = { shadows, cutting };
      // Its shadow is beneath the picture the rest is kept inside of, or they would show on it too.
      if (shadows !== "without") {
        [shadows, cutting] = ["alone", true];
        drawPlain(seen, base, own * opacity, only);
        ({ shadows, cutting } = were);
      }
      reading++;
      if (shadows !== "alone") lay(laying(base), own * opacity, () => {
        shadows = "without";
        drawPlain(seen, base, 1, only);
        close();
        shadows = "with";
        const where = { ...box };
        for (const it of inside) {
          const all = opacityOf(it);
          if (isFilter(it)) drawFilter(seen, it, all, only);
          else if (all > 0) {
            reading++;
            // A light by itself covers as far as it is bright, as its picture would (blends.ts, `there`).
            const light = !isNode(it) && it.light && only?.has(it.component) !== false;
            // One shape is faded as it is drawn; more than one, as the picture they make.
            const [each, together] = isNode(it) ? [1, all] : [all, 1];
            lay(laying(it), together, () => (light ? put(seen, it, COVERS, each) : drawPlain(seen, it, each, only)), { inside: where, apart: light || bodies(it) });
          }
        }
        ({ shadows } = were);
      });
    }
    for (const it of outside) masked(it, true);
  };
  /** Draw a layer, faded by `opacity` too. `whole` is the opacity of what holds it, that is already faded by it: its own drawing goes by the same name. */
  const drawLayer = (seen: Drawn, it: Held, opacity: number, only: ReadonlySet<string> | undefined, whole?: string): void => {
    if (isClipped(it)) return drawClipped(seen, it, opacity, only, whole);
    const own = it.opacity === whole ? 1 : clamped(seen.values[it.opacity]);
    if (own * opacity <= 0) return;
    if (isFilter(it)) return drawFilter(seen, it, own * opacity, only);
    if (!isNode(it)) return drawPart(seen, it, own * opacity, only);
    const inside = (each: number) => {
      // What is in it is faded by its own opacity: the component's is the whole's.
      for (const held of it.holds) drawLayer(seen, held, each, only, it.opacity);
    };
    const all = own * opacity;
    const { blend } = it;
    if (reads(blend) && reading < MOST_READS) {
      reading++;
      return lay(blend!, all, () => inside(1));
    }
    if (blend === THROUGH || (!it.reading && (blend === "add" ? it.light : all >= 1 || it.parted))) return inside(all);
    lay(blend === "add" ? "add" : "normal", all, () => inside(1));
  };

  return {
    lit,
    get count() {
      return count;
    },
    get calm() {
      return calm;
    },
    set calm(on: boolean) {
      calm = on;
    },
    get ops() {
      return laid ? ops : undefined;
    },
    sync(scene, shown = () => true, only) {
      frame++;
      registry = scene.registry;
      const templates = Object.entries(scene.templates);
      let rank = 0;
      ranks.clear();
      for (const name in scene.entities) {
        const live = scene.entities[name]!;
        if (templates.length > 0) ranks.set(name, rank);
        const seen = see(`entity\u0000${name}`, live.entity, live.definition, ++rank * APART);
        give(seen, shown(name), (into) => exposedInto(scene, name, into, seen.kept), scene.placed[name]!);
      }
      // What an entity spawned is just behind it; what nothing did, behind everything.
      let spawned = 0;
      for (const [name, template] of templates) {
        template.pool.instances.forEach((instance, i) => {
          const parent = template.parents[i];
          const on = only === undefined && isLive(template.pool, instance) && (parent === undefined || shown(parent));
          const behind = parent === undefined ? undefined : ranks.get(parent);
          give(see(`template\u0000${name}\u0000${i}`, template.entity, template.definition, (behind ?? -1) * APART + APART / 2 + spawned++), on, (into) => {
            for (const property of template.entity.exposes.properties) into[property] = instance.state.values[property]!;
            return into;
          }, template.placed[i]!);
        });
      }
      if (changed) {
        // Forget what the scene no longer has, then put the rest in order.
        for (const [key, seen] of drawn) if (seen.frame !== frame) drawn.delete(key);
        sort();
      }
      Object.assign(lit, nowhere());
      [count, run, rows, reading, faded, laid, joined, ops, box] = [0, 0, 0, 0, 0, false, undefined, [], lit];
      for (const seen of order) {
        if (seen.frame !== frame || !seen.on) continue;
        const { values } = seen;
        const { blend } = seen.definition;
        // The whole of it, its own opacity and blend.
        const whole = clamped(values.opacity);
        if (whole <= 0) continue;
        if (seen.blended || whole < 1 || (blend !== undefined && blend !== THROUGH) || seen.holders.some((name) => values[name]! < 1)) {
          const all = (each: number) => {
            for (const layer of seen.layers) drawLayer(seen, layer, each, only);
          };
          if (blend === THROUGH || (whole >= 1 && (blend === undefined || (reads(blend) && reading >= MOST_READS)))) all(whole);
          else {
            if (reads(blend)) reading++;
            lay(blend ?? "normal", whole, () => all(1));
          }
          continue;
        }
        // Nothing blended and nothing faded as one: its parts, one after another.
        if (joined !== undefined) close();
        for (const part of seen.parts) {
          const opacity = clamped(values[part.opacity]);
          if (opacity > 0 && only?.has(part.component) !== false) put(seen, part, part.cover, opacity);
        }
      }
      close();
      // One mesh is all there is, though there be nothing on it: drawn with the stage. Else layers.ts shows each in its turn.
      if (batches.length === 0) {
        [run, rows] = [0, 0];
        room(1);
      }
      batches.forEach((each, k) => {
        if (k >= run) each.geometry.instanceCount = 0;
        each.mesh.visible = k === 0 && !laid;
      });
    },
    dispose() {
      batches.forEach((_, at) => drop(at));
      batches.length = 0;
    },
  };
}

/** An opacity from 0 to 1; one missing, whole. */
const clamped = (opacity: number | undefined): number => (opacity === undefined ? 1 : Math.min(1, Math.max(0, opacity)));
