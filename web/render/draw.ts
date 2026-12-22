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
import { attribute, Fn, If, positionGeometry, varying, vec3, vec4 } from "three/tsl";
import { componentKind, exposedInto, isLive, layout, placeRow, tableState, tableValue, updateTable, type ComponentPlace, type CopyTable, type TableState, type Entity, type EntityDefinition, type Position, type Registry, type Scene } from "../../src/scene/index.ts";
import { oklchToLinearNode } from "./colour-node.ts";
import { KINDS, ROW, SHAPES, type ShapeKind } from "./shapes.ts";

export interface SceneDrawing {
  /**
   * Bring every shape up to date with the scene. An entity `shown` says no
   * to is not drawn, nor are the template instances it spawned.
   */
  sync(scene: Scene, shown?: (entity: string) => boolean): void;
  /** How many components the last sync drew. */
  readonly count: number;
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
  /** A row of a copy table (docs/copies-plan.md), not a component: its values are the table's, its place worked out from its anchor's into `place`. */
  readonly row?: { readonly table: CopyTable; readonly index: number; readonly place: ComponentPlace; readonly state: TableState | undefined };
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
  /** Its own live values of each table with a linked knob (a table is shared by every entity of its definition). */
  readonly tables: readonly (readonly [CopyTable, TableState])[];
}

/** How the kind `name` is drawn, checked against what the entity exposes under `prefix`: every property the kind has. */
function shapeOf(entity: Entity, name: string, prefix: string, registry: Registry): ShapeKind {
  const shape = Object.hasOwn(SHAPES, name) ? SHAPES[name] : undefined;
  const kind = Object.hasOwn(registry.components ?? {}, name) ? registry.components![name] : undefined;
  if (shape === undefined || kind === undefined) throw new Error(`no component kind is drawn as "${name}"`);
  for (const property of Object.keys(kind.properties)) {
    if (!entity.exposes.properties.includes(prefix + property)) throw new Error(`a ${name} draws "${prefix + property}", which the entity does not expose`);
  }
  return shape;
}

function partsOf(entity: Entity, definition: EntityDefinition, registry: Registry, states: Map<CopyTable, TableState>): Part[] {
  // A table's rows are drawn where its components would have been: after its anchor, the arrangement's path.
  const tables = new Map(Object.values(definition.tables ?? {}).map((table) => [table.anchor, table]));
  for (const table of tables.values()) {
    const state = tableState(table);
    if (state !== undefined) states.set(table, state);
  }
  const parts: Part[] = [];
  for (const [component, use] of Object.entries(definition.components ?? {})) {
    const kind = componentKind(use, registry);
    // A kind that is heard (a voice) is played by web/audio/voices.ts, not drawn.
    // An unseen kind (a pivot, a path) is neither.
    if (kind.heard !== true && kind.unseen !== true) {
      const shape = shapeOf(entity, use.kind, `${component}.`, registry);
      parts.push({
        shape,
        kind: KINDS.indexOf(use.kind),
        layer: use.layer ?? shape.layer,
        component,
        names: Object.keys(kind.properties).map((name) => [name, `${component}.${name}`] as const),
        reach: kind.reach!,
        lengths: Object.entries(kind.properties).filter(([name, p]) => p.type === "length" && name !== kind.reach).map(([name]) => name),
        own: {},
      });
    }
    const table = tables.get(component);
    if (table === undefined) continue;
    for (let index = 0; index < table.rows; index++) {
      const name = table.kinds[table.kind[index]!]!;
      const kind = registry.components?.[name];
      const shape = Object.hasOwn(SHAPES, name) ? SHAPES[name] : undefined;
      if (kind === undefined || shape === undefined) throw new Error(`no component kind is drawn as "${name}"`);
      const own = typeof table.layer === "number" ? table.layer : table.layer[index]!;
      parts.push({
        shape,
        kind: KINDS.indexOf(name),
        layer: Number.isNaN(own) ? shape.layer : own,
        component,
        names: Object.keys(kind.properties).map((key) => [key, key] as const),
        reach: kind.reach!,
        lengths: Object.entries(kind.properties).filter(([key, p]) => p.type === "length" && key !== kind.reach).map(([key]) => key),
        own: {},
        row: { table, index, place: { x: 0, y: 0, scale: 1, angle: 0, reach: 0 }, state: states.get(table) },
      });
    }
  }
  return parts;
}

/** The values a table's row is drawn with, as `partValues` gives a component's: from the table's columns. */
function rowValues(part: Part, table: CopyTable, index: number, place: ComponentPlace, state: TableState | undefined): Record<string, number> {
  const own = part.own;
  for (const [name] of part.names) own[name] = tableValue(table, name, index, state);
  for (const name of part.lengths) own[name]! *= place.scale;
  own[part.reach] = place.reach;
  own.angle = place.angle;
  return own;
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
function batch(capacity: number): { mesh: THREE.Mesh; rows: Float32Array; buffer: THREE.InstancedInterleavedBuffer; geometry: THREE.InstancedBufferGeometry } {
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
  geometry.instanceCount = 0;
  const mesh = new THREE.Mesh(geometry, material());
  mesh.frustumCulled = false;
  return { mesh, rows, buffer, geometry };
}

let shared: THREE.MeshBasicNodeMaterial | undefined;

/** The shader every kind shares, made once: a row's square in the vertex stage, its kind's shape in the fragment stage. */
function material(): THREE.MeshBasicNodeMaterial {
  if (shared !== undefined) return shared;
  const where = attribute<"vec4">("shapePlace", "vec4");
  const lcha = attribute<"vec4">("shapeColour", "vec4");
  // OKLCH to linear RGB once a corner, in the vertex stage, not once a pixel.
  const colour = vec4(varying(oklchToLinearNode(lcha.xyz)), lcha.w);
  const own = attribute<"vec4">("shapeOwn", "vec4");
  // The square reaches `extent` each way from the row's centre.
  const offset = positionGeometry.xy.mul(where.z.mul(2));
  const p = varying(offset);
  const shade = Fn(() => {
    const out = vec4(0).toVar();
    const kind = where.w;
    let chain: ReturnType<typeof If> | undefined;
    KINDS.forEach((name, i) => {
      const draw = () => {
        out.assign(SHAPES[name]!.shade(p, colour, own));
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
  shared = made;
  return made;
}

export function drawScene(stage: THREE.Scene): SceneDrawing {
  let drawing = batch(256);
  stage.add(drawing.mesh);
  /** Everything drawn so far, by key: an entity's name, or a template's name and an instance's number. */
  const drawn = new Map<string, Drawn>();
  /** Every part of everything drawn, in draw order; made again when a part is added. */
  let order: { readonly drawn: Drawn; readonly part: Part }[] = [];
  let changed = false;
  let frame = 0;
  let count = 0;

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
      const states = new Map<CopyTable, TableState>();
      seen = { definition, parts: partsOf(entity, definition, registry, states), frame, seq, on: false, values: {}, places: {}, at: { x: 0, y: 0 }, tables: [...states] };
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
    // Linked knobs: what reads them worked out again, only when one has changed.
    for (const [table, state] of seen.tables) updateTable(table, state, seen.values);
    seen.at = at;
  };
  const sort = () => {
    order = [];
    for (const seen of drawn.values()) for (const part of seen.parts) order.push({ drawn: seen, part });
    // By layer, then the scene's order; within one entity, its components' order (stable).
    order.sort((a, b) => a.part.layer - b.part.layer || a.drawn.seq - b.drawn.seq);
    changed = false;
  };

  return {
    get count() {
      return count;
    },
    sync(scene, shown = () => true) {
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
          const on = isLive(template.pool, instance) && (parent === undefined || shown(parent));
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
      if (order.length * ROW > drawing.rows.length) {
        stage.remove(drawing.mesh);
        drawing.geometry.dispose();
        drawing = batch(Math.max(order.length, drawing.rows.length / ROW) * 2);
        stage.add(drawing.mesh);
      }
      const rows = drawing.rows;
      count = 0;
      for (const { drawn: seen, part } of order) {
        if (seen.frame !== frame || !seen.on) continue;
        const row = part.row;
        const place = row === undefined ? seen.places[part.component]! : placeRow(row.table, row.index, seen.places[part.component]!, registry, row.place, row.state);
        const o = count * ROW;
        part.shape.pack(row === undefined ? partValues(part, seen.values, place) : rowValues(part, row.table, row.index, place, row.state), seen.at.x + place.x, seen.at.y + place.y, rows, o);
        rows[o + 3] = part.kind;
        count++;
      }
      drawing.geometry.instanceCount = count;
      // Upload the rows drawn, not the whole buffer.
      drawing.buffer.clearUpdateRanges();
      drawing.buffer.addUpdateRange(0, count * ROW);
      drawing.buffer.needsUpdate = true;
    },
  };
}
