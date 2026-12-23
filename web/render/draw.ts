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
// Draw order: by layer (the kind's, unless the component sets `layer`), then
// in the scene's order (entities, then template instances), then in the
// entity's order of components. One blend, premultiplied "over", draws bodies
// and light alike (shapes.ts), so order is the only thing that differs
// between kinds.
//
// The renderer names no kind and no property: a kind's reach and its lengths
// come from the kind, its look from shapes.ts. Each component's properties are
// looked up once, when it is first drawn, not on every frame.

import * as THREE from "three/webgpu";
import { attribute, Fn, If, positionGeometry, varying, vec2, vec3, vec4 } from "three/tsl";
import { componentKind, exposedInto, isLive, layout, type ComponentPlace, type Entity, type EntityDefinition, type Position, type Registry, type Scene } from "../../src/scene/index.ts";
import { oklchToLinearNode } from "./colour-node.ts";
import { CORNER_ROW, KINDS, packFrame, ROW, SHAPES, type ShapeKind } from "./shapes.ts";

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
  /** The box the last sync's shapes are in, in the scene's units, y up; empty (left past right) if it drew none. */
  readonly lit: Lit;
}

/** One component, as drawn: its shape, where its values come from, and a record they are copied into. */
interface Part {
  readonly shape: ShapeKind;
  readonly kind: number;
  readonly layer: number;
  readonly component: string;
  /** Its own names and the entity's names for them: ["radius", "disc.radius"] ... */
  readonly names: readonly (readonly [string, string])[];
  readonly reach: string;
  readonly lengths: readonly string[];
  /** Its values this frame, as the shape reads them; reused. */
  readonly own: Record<string, number>;
}

/** An entity or instance, as drawn: its parts, and what this frame gives them. */
interface Drawn {
  readonly definition: EntityDefinition;
  readonly parts: readonly Part[];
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

function partsOf(entity: Entity, definition: EntityDefinition, registry: Registry): Part[] {
  const exposed = new Set(entity.exposes.properties);
  // A kind that is heard (a voice) is played by web/audio/voices.ts, not drawn.
  // An unseen kind (a pivot) is neither.
  return Object.entries(definition.components ?? {}).filter(([, use]) => componentKind(use, registry).heard !== true && componentKind(use, registry).unseen !== true).map(([component, use]) => {
    const kind = componentKind(use, registry);
    const shape = shapeOf(exposed, use.kind, `${component}.`, registry);
    return {
      shape,
      kind: KINDS.indexOf(use.kind),
      layer: use.layer ?? shape.layer,
      component,
      names: Object.keys(kind.properties).map((name) => [name, `${component}.${name}`] as const),
      reach: kind.reach!,
      lengths: Object.entries(kind.properties).filter(([name, p]) => p.type === "length" && name !== kind.reach).map(([name]) => name),
      own: {},
    };
  });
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
 * The one mesh every shape is drawn on: a unit square, made once per row of
 * the instance buffer, moved and sized by its row in the vertex shader, and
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

export function drawScene(stage: THREE.Scene): SceneDrawing {
  let drawing = batch(256, false);
  stage.add(drawing.mesh);
  /** Everything drawn so far, by key: an entity's name, or a template's name and an instance's number. */
  const drawn = new Map<string, Drawn>();
  /** Every part of everything drawn, in draw order; made again when a part is added. */
  let order: { readonly drawn: Drawn; readonly part: Part }[] = [];
  let changed = false;
  /** Whether anything drawn has corners of its own. */
  let cornered = false;
  let frame = 0;
  let count = 0;
  const lit: Lit = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };

  let seq = 0;
  let registry: Registry;
  /**
   * What `key` draws, made on first use, and again if its definition changed
   * (the editor rebuilt it). Keys tell entities and template instances apart
   * with a character names do not hold, so "spark 1" the entity and instance
   * 1 of the template "spark" never meet. A change of place in the scene's
   * order puts everything in order again.
   */
  const see = (key: string, entity: Entity, definition: EntityDefinition): Drawn => {
    let seen = drawn.get(key);
    if (seen === undefined || seen.definition !== definition) {
      seen = { definition, parts: partsOf(entity, definition, registry), frame, seq, on: false, values: {}, places: {}, at: { x: 0, y: 0 } };
      drawn.set(key, seen);
      changed = true;
    }
    if (seen.seq !== seq) changed = true;
    seen.seq = seq++;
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
    order = [];
    for (const seen of drawn.values()) for (const part of seen.parts) order.push({ drawn: seen, part });
    // By layer, then the scene's order; within one entity, its components' order (stable).
    order.sort((a, b) => a.part.layer - b.part.layer || a.drawn.seq - b.drawn.seq);
    cornered = order.some(({ part }) => part.shape.corners !== undefined);
    changed = false;
  };

  return {
    lit,
    get count() {
      return count;
    },
    sync(scene, shown = () => true, only) {
      frame++;
      seq = 0;
      registry = scene.registry;
      for (const name in scene.entities) {
        const live = scene.entities[name]!;
        give(see(`entity\u0000${name}`, live.entity, live.definition), shown(name), (into) => exposedInto(scene, name, into), scene.placed[name]!);
      }
      for (const [name, template] of Object.entries(scene.templates)) {
        template.pool.instances.forEach((instance, i) => {
          const parent = template.parents[i];
          const on = only === undefined && isLive(template.pool, instance) && (parent === undefined || shown(parent));
          give(see(`template\u0000${name}\u0000${i}`, template.entity, template.definition), on, (into) => {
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
      const full = order.length * ROW > drawing.rows.length;
      if (full || cornered !== (drawing.corners !== undefined)) {
        stage.remove(drawing.mesh);
        drawing.geometry.dispose();
        const had = drawing.rows.length / ROW;
        drawing = batch(full ? Math.max(order.length, had) * 2 : had, cornered);
        stage.add(drawing.mesh);
      }
      const rows = drawing.rows;
      lit.left = lit.bottom = Infinity;
      lit.right = lit.top = -Infinity;
      count = 0;
      for (const { drawn: seen, part } of order) {
        if (seen.frame !== frame || !seen.on || only?.has(part.component) === false) continue;
        const place = seen.places[part.component]!;
        const o = count * ROW;
        const own = partValues(part, seen.values, place);
        part.shape.pack(own, seen.at.x + place.x, seen.at.y + place.y, rows, o);
        if (drawing.corners !== undefined) part.shape.corners?.(own, drawing.corners.rows, count * CORNER_ROW);
        rows[o + 3] = part.kind;
        packFrame(own, rows, o);
        const [x, y, reach] = [rows[o]!, rows[o + 1]!, rows[o + 2]!];
        if (x - reach < lit.left) lit.left = x - reach;
        if (x + reach > lit.right) lit.right = x + reach;
        if (y - reach < lit.bottom) lit.bottom = y - reach;
        if (y + reach > lit.top) lit.top = y + reach;
        count++;
      }
      drawing.geometry.instanceCount = count;
      // Upload the rows drawn, not the whole buffer.
      drawing.buffer.clearUpdateRanges();
      drawing.buffer.addUpdateRange(0, count * ROW);
      drawing.buffer.needsUpdate = true;
      if (drawing.corners !== undefined) {
        drawing.corners.buffer.clearUpdateRanges();
        drawing.corners.buffer.addUpdateRange(0, count * CORNER_ROW);
        drawing.corners.buffer.needsUpdate = true;
      }
    },
  };
}
