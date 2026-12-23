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
// kind, so the others cost what they did.
//
// Draw order is the scene's (src/scene/layers.ts): its entities as listed,
// what one spawned just behind it, and within an entity its layers, back to
// front, each whole. One blend, premultiplied "over", draws bodies and light
// alike (shapes.ts), so while nothing is blended otherwise it is all one call.
//
// Where a layer is blended, or a group is faded as one picture, `sync` breaks
// the rows into runs, a mesh each, and says how they go together (`ops`):
// layers.ts draws them. Only what needs a picture of its own has one. Covering
// and adding a group's parts one by one is the same as doing it whole.
//
// The renderer names no kind and no property: a kind's reach and its lengths
// come from the kind, its look from shapes.ts. Each component's properties are
// looked up once, when it is first drawn, not on every frame.

import * as THREE from "three/webgpu";
import { attribute, clamp, floor, Fn, If, max, positionGeometry, varying, vec2, vec3, vec4 } from "three/tsl";
import { componentKind, exposedInto, isLive, layersOf, layout, type ComponentPlace, type Entity, type EntityDefinition, type Layer, type Position, type Registry, type Scene } from "../../src/scene/index.ts";
import { BLENDS, THROUGH } from "../../src/library/index.ts";
import { oklchToLinearNode } from "./colour-node.ts";
import { ADDS, AS_IT_IS, CORNER_ROW, COVERS, KINDS, laidAs, packFrame, ROW, SHAPES, type Cover, type ShapeKind } from "./shapes.ts";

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
  /** How its meshes go together, back to front; undefined when one mesh is all there is, to be drawn as it is. */
  readonly ops: readonly Op[] | undefined;
  /** The box the last sync's shapes are in, in the scene's units, y up; empty (left past right) if it drew none. */
  readonly lit: Lit;
}

/** A step of drawing a scene with something blended in it: a mesh as it is, or a picture of its own, then laid on what is there. */
export type Op = THREE.Mesh | Laid;
export interface Laid {
  readonly ops: Op[];
  /** One of `BLENDS`. */
  readonly blend: string;
  readonly opacity: number;
  /** Where it is, in the scene's units, y up. */
  readonly box: Lit;
}
export const isLaid = (op: Op): op is Laid => "ops" in op;

/** The most layers of one frame that are blended by reading what is beneath; past them, the rest are laid on as they are. */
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
  readonly reach: string;
  readonly lengths: readonly string[];
  /** Its values this frame, as the shape reads them; reused. */
  readonly own: Record<string, number>;
}

/** A layer as drawn: what is in it back to front, itself where its own part is. */
interface Node {
  readonly holds: readonly (Node | Part)[];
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
const isNode = (it: Node | Part): it is Node => "holds" in it;

/** An entity or instance, as drawn: its parts, and what this frame gives them. */
interface Drawn {
  readonly definition: EntityDefinition;
  /** Its parts back to front, and the same as layers. */
  readonly parts: readonly Part[];
  readonly layers: readonly (Node | Part)[];
  /** Something in it is blended some way; and the opacities of what holds more than itself. */
  readonly blended: boolean;
  readonly holders: readonly string[];
  /** The sync that last saw it, and whether it is shown at that sync. */
  frame: number;
  /** Its place in the scene's order at that sync: entities, then template instances. */
  seq: number;
  on: boolean;
  /** Its values and its components' places this frame: kept, and written over each frame. */
  values: Record<string, number>;
  readonly places: Record<string, ComponentPlace>;
  at: Position;
}

/** How the kind `name` is drawn, checked against the properties its entity has `exposed` under `prefix`: every property the kind has. */
function shapeOf(exposed: ReadonlySet<string>, name: string, prefix: string, registry: Registry): ShapeKind {
  const shape = Object.hasOwn(SHAPES, name) ? SHAPES[name] : undefined;
  const kind = Object.hasOwn(registry.components ?? {}, name) ? registry.components![name] : undefined;
  if (shape === undefined || kind === undefined) throw new Error(`no component kind is drawn as "${name}"`);
  for (const property of Object.keys(kind.properties)) {
    if (!exposed.has(prefix + property)) throw new Error(`a ${name} draws "${prefix + property}", which the entity does not expose`);
  }
  return shape;
}

/** An entity's layers, as drawn. A kind that is heard (a voice) is played by web/audio/voices.ts, an unseen one (a pivot) is neither. */
function drawnFrom(entity: Entity, definition: EntityDefinition, registry: Registry): Pick<Drawn, "parts" | "layers" | "blended" | "holders"> {
  const exposed = new Set(entity.exposes.properties);
  const parts: Part[] = [];
  const holders: string[] = [];
  let blended = false;
  const from = ({ component, use, seen, holds }: Layer): Node | Part => {
    const { blend } = use;
    if (blend !== undefined && blend !== THROUGH && !Object.hasOwn(BLENDS, blend)) throw new Error(`no blend is called "${blend}"`);
    const own = (): Part => {
      const kind = componentKind(use, registry);
      const shape = shapeOf(exposed, use.kind, `${component}.`, registry);
      const part: Part = {
        shape,
        kind: KINDS.indexOf(use.kind),
        opacity: `${component}.opacity`,
        cover: holds.length > 1 || blend === undefined ? AS_IT_IS : blend === "add" ? ADDS : blend === "normal" ? COVERS : AS_IT_IS,
        light: kind.light === true,
        blend: holds.length > 1 ? undefined : blend,
        component,
        names: Object.keys(kind.properties).map((name) => [name, `${component}.${name}`] as const),
        reach: kind.reach!,
        lengths: Object.entries(kind.properties).filter(([name, p]) => p.type === "length" && name !== kind.reach).map(([name]) => name),
        own: {},
      };
      parts.push(part);
      return part;
    };
    if (reads(blend)) blended = true;
    if (holds.length === 1 && holds[0] === null) return own();
    const inside = holds.flatMap((held) => (held !== null ? [from(held)] : seen ? [own()] : []));
    holders.push(`${component}.opacity`);
    // One that is all light adds up the same, added whole or a part at a time.
    const light = inside.every((it) => (isNode(it) ? it.light : ((it.light && it.cover === AS_IT_IS) || it.cover === ADDS) && !reads(it.blend)));
    if (blend === "add" && !light) blended = true;
    return {
      holds: inside,
      opacity: `${component}.opacity`,
      blend,
      reading: inside.some((it) => reads(it.blend) || (isNode(it) && it.blend === THROUGH && it.reading)),
      parted: light || (inside.length === 1 && (!isNode(inside[0]!) || inside[0].parted)),
      light: light && (blend === undefined || blend === "normal" || blend === "add" || blend === THROUGH),
    };
  };
  const layers = layersOf(definition, registry).map(from);
  return { parts, layers, blended, holders };
}

/** The values one part is drawn with: its own, unprefixed; its other lengths scaled; its reach as laid out; its turn. */
function partValues(part: Part, values: Readonly<Record<string, number>>, place: ComponentPlace): Record<string, number> {
  const own = part.own;
  for (const [name, full] of part.names) own[name] = values[full]!;
  for (const name of part.lengths) own[name]! *= place.scale;
  own[part.reach] = place.reach;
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
  /** Each row's corners, for a scene with a kind drawn from them. */
  readonly corners?: { readonly rows: Float32Array; readonly buffer: THREE.InstancedInterleavedBuffer };
}

function batch(capacity: number, cornered: boolean): Batch {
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
  let corners: Batch["corners"];
  if (cornered) {
    const at = new Float32Array(capacity * CORNER_ROW);
    corners = { rows: at, buffer: new THREE.InstancedInterleavedBuffer(at, CORNER_ROW, 1) };
    corners.buffer.setUsage(THREE.DynamicDrawUsage);
    for (let k = 0; k < CORNER_ROW / 4; k++) geometry.setAttribute(`shapeCorners${k}`, new THREE.InterleavedBufferAttribute(corners.buffer, 4, k * 4));
  }
  geometry.instanceCount = 0;
  const mesh = new THREE.Mesh(geometry, material(cornered));
  mesh.frustumCulled = false;
  return { mesh, rows, buffer, geometry, ...(corners === undefined ? {} : { corners }) };
}

const shared = new Map<boolean, THREE.MeshBasicNodeMaterial>();

/** The shader every kind shares, made once, and once more with the kinds drawn from corners: a row's square in the vertex stage, its kind's shape in the fragment stage. */
function material(cornered: boolean): THREE.MeshBasicNodeMaterial {
  const had = shared.get(cornered);
  if (had !== undefined) return had;
  const where = attribute<"vec4">("shapePlace", "vec4");
  const lcha = attribute<"vec4">("shapeColour", "vec4");
  // OKLCH to linear RGB once a corner, in the vertex stage, not once a pixel.
  const colour = vec4(varying(oklchToLinearNode(lcha.xyz)), lcha.w);
  const own = attribute<"vec4">("shapeOwn", "vec4");
  const corners = !cornered ? [] : Array.from({ length: CORNER_ROW / 4 }, (_, k) => attribute<"vec4">(`shapeCorners${k}`, "vec4"));
  const listed = corners.slice(0, corners.length * 2 / 3).flatMap((two) => [two.xy, two.zw]).map((at, k) => ({ at, side: corners[corners.length * 2 / 3 + Math.floor(k / 4)]![(["x", "y", "z", "w"] as const)[k % 4]!] }));
  // The square reaches `extent` each way from the row's centre.
  const offset = positionGeometry.xy.mul(where.z.mul(2));
  // Every shape is worked out in its own frame: the turn undone (clockwise, on a world whose y points up), then its stretch.
  const frame = attribute<"vec4">("shapeFrame", "vec4");
  const stretch = varying(frame.x);
  const p = varying(vec2(offset.x.mul(frame.y).sub(offset.y.mul(frame.z)).div(frame.x), offset.x.mul(frame.z).add(offset.y.mul(frame.y))));
  const shade = Fn(() => {
    const out = vec4(0).toVar();
    const kind = where.w;
    let chain: ReturnType<typeof If> | undefined;
    KINDS.forEach((name, i) => {
      if (!cornered && SHAPES[name]!.corners !== undefined) return;
      const draw = () => {
        out.assign(SHAPES[name]!.shade(p, colour, own, stretch, listed));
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
  shared.set(cornered, made);
  return made;
}

const nowhere = (): Lit => ({ left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity });
const widen = (into: Lit, by: Lit): void => {
  into.left = Math.min(into.left, by.left);
  into.right = Math.max(into.right, by.right);
  into.bottom = Math.min(into.bottom, by.bottom);
  into.top = Math.max(into.top, by.top);
};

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
  let frame = 0;
  let count = 0;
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
      seen = { definition, ...drawnFrom(entity, definition, registry), frame, seq, on: false, values: {}, places: {}, at: { x: 0, y: 0 } };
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
    layout(seen.definition, seen.values, registry, seen.places);
    seen.at = at;
  };
  const sort = () => {
    order = [...drawn.values()].sort((a, b) => a.seq - b.seq);
    cornered = order.some(({ parts }) => parts.some((part) => part.shape.corners !== undefined));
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
  /** The centre and extent of each shape of the last layer, while more can join it. */
  let joined: number[] | undefined;
  const last = nowhere();

  /** The batch of the run, with room for `more` rows: as large as it was, or twice. */
  const room = (more: number): Batch => {
    const had = batches[run];
    const capacity = had === undefined ? 0 : had.rows.length / ROW;
    if (had !== undefined && rows + more <= capacity && (had.corners !== undefined) === cornered) return had;
    const made = batch(rows + more <= capacity ? capacity : Math.max(run === 0 ? 256 : 16, (rows + more) * 2), cornered);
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
  /** Write one part's row, its box into `last`. */
  const write = (seen: Drawn, part: Part, cover: Cover, opacity: number) => {
    const into = room(1);
    if (rows === 0) ops.push(into.mesh);
    const place = seen.places[part.component]!;
    const o = rows * ROW;
    const own = partValues(part, seen.values, place);
    part.shape.pack(own, seen.at.x + place.x, seen.at.y + place.y, into.rows, o);
    if (into.corners !== undefined) part.shape.corners?.(own, into.corners.rows, rows * CORNER_ROW);
    into.rows[o + 3] = part.kind;
    packFrame(own, into.rows, o);
    into.rows[o + 15] = laidAs(cover, opacity);
    const [x, y, reach] = [into.rows[o]!, into.rows[o + 1]!, into.rows[o + 2]!];
    last.left = x - reach;
    last.right = x + reach;
    last.bottom = y - reach;
    last.top = y + reach;
    if (last.left < box.left) box.left = last.left;
    if (last.right > box.right) box.right = last.right;
    if (last.bottom < box.bottom) box.bottom = last.bottom;
    if (last.top > box.top) box.top = last.top;
    rows++;
    count++;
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
  const lay = (blend: string, opacity: number, inside: () => void) => {
    close();
    laid = true;
    const [outerOps, outerBox] = [ops, box];
    const one: Laid = { ops: (ops = []), blend, opacity, box: (box = nowhere()) };
    inside();
    close();
    [ops, box] = [outerOps, outerBox];
    if (one.ops.length === 0) return;
    ops.push(one);
    widen(box, one.box);
  };
  const drawPart = (seen: Drawn, part: Part, opacity: number, only: ReadonlySet<string> | undefined) => {
    if (only?.has(part.component) === false) return;
    const { blend } = part;
    if (!reads(blend) || reading >= MOST_READS) {
      if (joined !== undefined) close();
      return write(seen, part, part.cover, opacity);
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
      write(seen, part, part.cover, opacity);
      const [x, y, reach] = [(last.left + last.right) / 2, (last.bottom + last.top) / 2, (last.right - last.left) / 2];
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
    lay(blend!, 1, () => write(seen, part, part.cover, opacity));
    joined = [(last.left + last.right) / 2, (last.bottom + last.top) / 2, (last.right - last.left) / 2];
  };
  const drawLayer = (seen: Drawn, it: Node | Part, opacity: number, only: ReadonlySet<string> | undefined) => {
    const own = clamped(seen.values[it.opacity]);
    if (own * opacity <= 0) return;
    if (!isNode(it)) return drawPart(seen, it, own * opacity, only);
    const inside = (each: number) => {
      // What is in it is faded by its own opacity: the component's is the whole's.
      for (const held of it.holds) isNode(held) || held.opacity !== it.opacity ? drawLayer(seen, held, each, only) : drawPart(seen, held, each, only);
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
        give(see(`entity\u0000${name}`, live.entity, live.definition, ++rank * APART), shown(name), (into) => exposedInto(scene, name, into), scene.placed[name]!);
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
      [count, run, rows, reading, laid, joined, ops, box] = [0, 0, 0, 0, false, undefined, [], lit];
      for (const seen of order) {
        if (seen.frame !== frame || !seen.on) continue;
        const { values } = seen;
        if (seen.blended || seen.holders.some((name) => values[name]! < 1)) {
          for (const layer of seen.layers) drawLayer(seen, layer, 1, only);
          continue;
        }
        // Nothing blended and nothing faded as one: its parts, one after another.
        if (joined !== undefined) close();
        for (const part of seen.parts) {
          const opacity = clamped(values[part.opacity]);
          if (opacity > 0 && only?.has(part.component) !== false) write(seen, part, part.cover, opacity);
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
  };
}

/** An opacity from 0 to 1; one missing, whole. */
const clamped = (opacity: number | undefined): number => (opacity === undefined ? 1 : Math.min(1, Math.max(0, opacity)));
