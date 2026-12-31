// Ceremonies: how a scene leaves as a session moves on by itself, and how the
// next comes (step 385). Each has a closeout of its own, as
// data: its parts go, one after another, and what is left is a point of light.
// The next opens from that light by its own closeout played backwards. So any
// scene can follow any other, and only one is ever run and drawn.
//
// It is done to the rows a scene is drawn from (render/shapes.ts), after they
// are written and before they are drawn: the scene itself knows nothing of it,
// and goes on breathing as it closes.

import type * as THREE from "three/webgpu";
import { isFiltered, isLaid, type Lit, type Op, type SceneDrawing } from "./render/draw.ts";
import { CORNER_ROW, KINDS, laidAs, ROW, SHAPES } from "./render/shapes.ts";

/** How a scene closes. */
export interface Ceremony {
  /** Which of its parts go first. */
  readonly first: "outside" | "inside" | "around" | "left" | "bottom";
  /** How far from the middle each ends, as a share of how far it was. */
  readonly to: number;
  /** How far each goes round the middle on its way, in degrees, clockwise. */
  readonly turn: number;
  /** How large each ends, as a share of its size. */
  readonly size: number;
  /** How far down each goes, in the scene's pixels. */
  readonly sinks?: number;
}

/** What a scene with none of its own does: gathers in the middle. */
export const GATHERS: Ceremony = { first: "outside", to: 0, turn: 60, size: 0.1 };

/** Each scene's own. */
export const CEREMONIES: Readonly<Record<string, Ceremony>> = {
  // Is counted back down to one.
  carry: { first: "outside", to: 0, turn: 120, size: 0.1 },
  // Its doors shut, ring in ring.
  breach: { first: "outside", to: 0, turn: -90, size: 0.1 },
  // They leave the floor, from the left.
  corps: { first: "left", to: 1.6, turn: 0, size: 0.2 },
  // Goes back into the middle it came out of.
  nest: { first: "outside", to: 0, turn: 120, size: 0.05 },
  // Its mirrors close.
  facets: { first: "outside", to: 0, turn: 60, size: 0 },
  // Its discs draw in, one into the next, and cancel.
  negative: { first: "outside", to: 0, turn: 0, size: 0.05 },
  // Its strips are drawn out, from the left.
  sliced: { first: "left", to: 1, turn: 0, size: 0 },
  // Its flowers sink where they are.
  bouquet: { first: "left", to: 1, turn: 40, size: 0, sinks: 60 },
  // Its beads run in along the arm they are on.
  rounds: { first: "outside", to: 0, turn: 180, size: 0.1 },
  // Winds up its line.
  epicycle: { first: "around", to: 0, turn: 200, size: 0.2 },
  // Its petals go by, the closest first.
  standpoint: { first: "inside", to: 2.2, turn: 0, size: 1.6 },
  // Its strokes are taken up from the left.
  maze: { first: "left", to: 1, turn: 90, size: 0 },
  // Packs down to one.
  crystal: { first: "outside", to: 0, turn: 0, size: 0.2 },
  // Folds its petals in, the outer ones first.
  lotus: { first: "outside", to: 0, turn: 70, size: 0.05 },
  // Everything drifts off, as rings do, until the water is still.
  ripples: { first: "inside", to: 1.9, turn: 14, size: 1.25 },
  // Winds inward, ring by ring.
  mandala: { first: "outside", to: 0, turn: 150, size: 0.1 },
  // Sets.
  dawn: { first: "bottom", to: 1, turn: 0, size: 1, sinks: 520 },
  // Throws its lights outward.
  comets: { first: "inside", to: 2.4, turn: 80, size: 0.6 },
  // Closes flower by flower, back into the ground.
  garden: { first: "left", to: 1, turn: 0, size: 0, sinks: 90 },
  // Draws its seeds back in.
  shell: { first: "outside", to: 0, turn: 200, size: 0.3 },
  // Goes out thread by thread, round the curve.
  rose: { first: "around", to: 0.35, turn: 40, size: 0.2 },
  // One more turn as it closes.
  kaleidoscope: { first: "outside", to: 0, turn: 120, size: 0.15 },
  // Shuts like an eye.
  lens: { first: "outside", to: 0, turn: 0, size: 0.05 },
  // Draws its petals under it, then itself in.
  circle: { first: "outside", to: 0, turn: 30, size: 0.05 },
  hum: { first: "outside", to: 0, turn: 30, size: 0.05 },
  // Burns down, turning.
  sunburst: { first: "outside", to: 0, turn: 90, size: 0.1 },
  // Its blades fan shut, one onto the next.
  tapered: { first: "around", to: 0.1, turn: 120, size: 0.1 },
  // Closes, as an iris does.
  iris: { first: "outside", to: 0, turn: 160, size: 0.05 },
  // Runs down, still turning.
  saw: { first: "outside", to: 0, turn: 300, size: 0.1 },
  // The singers leave one at a time.
  choir: { first: "left", to: 1, turn: 0, size: 0 },
  // Swim off to either side.
  whales: { first: "inside", to: 2.2, turn: 0, size: 0.5 },
  // Blown away, from the left.
  windbells: { first: "left", to: 1.6, turn: 25, size: 0.4 },
  // Rolled up.
  drums: { first: "outside", to: 0, turn: 180, size: 0.1 },
  // Go out one by one.
  fireflies: { first: "left", to: 1, turn: 0, size: 0 },
  // Played out, from the first bar to the last.
  bars: { first: "left", to: 1, turn: 0, size: 0 },
  // Folds its petals, the outer ones first, and goes back to sleep.
  bud: { first: "outside", to: 0, turn: 45, size: 0.05 },
  // Holds its breath, once more round.
  downbeat: { first: "around", to: 0, turn: 90, size: 0.1 },
  downbeatSnapped: { first: "around", to: 0, turn: 90, size: 0.1 },
  // Its tiles are taken up, all the way round.
  quilt: { first: "around", to: 0.6, turn: 30, size: 0 },
  // Coasts to a stop.
  flywheel: { first: "outside", to: 0, turn: 360, size: 0.1 },
  // Coils up.
  ribbon: { first: "around", to: 0, turn: 180, size: 0.2 },
  // Its inks come together.
  eclipse: { first: "outside", to: 0, turn: 40, size: 0.15 },
  // Both sets of rings close, straight in.
  moire: { first: "outside", to: 0, turn: 0, size: 0.1 },
  // Folds, petal over petal.
  lattice: { first: "outside", to: 0, turn: 100, size: 0.1 },
  // Tucks itself in.
  pebble: { first: "outside", to: 0, turn: 0, size: 0.05 },
  // Is locked again.
  locket: { first: "outside", to: 0, turn: 180, size: 0.1 },
  // Its little world goes far off.
  seasons: { first: "outside", to: 0, turn: 0, size: 0.05 },
  // Its arms wind in.
  vigil: { first: "outside", to: 0, turn: 200, size: 0.1 },
  // The worlds fall into their sun.
  orbitals: { first: "outside", to: 0, turn: 240, size: 0.1 },
  // The last sparks fall.
  particles: { first: "inside", to: 1, turn: 0, size: 0.4, sinks: 300 },
  // Drawn back down into its ember.
  breath: { first: "outside", to: 0.6, turn: 40, size: 0.3 },
  // Its cloud blows over.
  storm: { first: "left", to: 1, turn: 0, size: 0.6 },
  // Go out, one after another.
  candles: { first: "left", to: 1, turn: 0, size: 0.4 },
  // Turns shut.
  sigil: { first: "outside", to: 0, turn: 260, size: 0.1 },
  // The light goes from the wall.
  afternoon: { first: "left", to: 1, turn: 0, size: 1 },
  // Draws in to one last beat.
  heart: { first: "outside", to: 0, turn: 0, size: 0.1 },
  // Sets.
  moonrise: { first: "bottom", to: 1, turn: 0, size: 0.4 },
  // Drawn back into one drop.
  ink: { first: "outside", to: 0.2, turn: 120, size: 0.2 },
  // Its lights go out, from the edge in.
  tide: { first: "outside", to: 1, turn: 0, size: 0.1 },
  // Rings down to nothing where it was struck.
  resonance: { first: "outside", to: 0.3, turn: -90, size: 0.1 },
  // They all run together.
  confluence: { first: "outside", to: 0.1, turn: 120, size: 0.1 },
  // Burns down to its last seed.
  kindling: { first: "outside", to: 0.2, turn: 0, size: 0.1 },
  // Goes round and in.
  pursuit: { first: "outside", to: 0, turn: 260, size: 0.1 },
  // All of it drawn down one well.
  wells: { first: "outside", to: 0, turn: 160, size: 0.05 },
  // The rings go back to where the stone fell.
  // The field is put away, from its edge in.
  answers: { first: "outside", to: 0, turn: 60, size: 0.1 },
  crossing: { first: "outside", to: 0, turn: 0, size: 0.1 },
  // Winds back in, as it was written out.
  morph: { first: "outside", to: 0, turn: -200, size: 0.1 },
  // The country goes by.
  leap: { first: "left", to: 1, turn: 0, size: 0.2 },
  // Its leaves come down.
  orchard: { first: "outside", to: 0.8, turn: 0, size: 0.2, sinks: 200 },
  // Folds shut.
  gilt: { first: "outside", to: 0, turn: 180, size: 0.1 },
  // Dies down into its coals.
  campfire: { first: "outside", to: 0.4, turn: 0, size: 0.3 },
  // One last time, outward.
  blast: { first: "inside", to: 1.6, turn: 0, size: 0.3 },
  // The smoke thins away.
  incense: { first: "outside", to: 1, turn: 0, size: 0.3 },
  // Blows over.
  cloud: { first: "left", to: 1, turn: 0, size: 0.6 },
  // The beams go out along the row.
  lights: { first: "left", to: 1, turn: 0, size: 0.6 },
  // Its tiles go, in a ring from the middle.
  tessellation: { first: "inside", to: 1.15, turn: 0, size: 0 },
  // Its bands thin away, from the lowest up.
  current: { first: "bottom", to: 1, turn: 0, size: 0 },
  // Brushed away, all the way round.
  pelt: { first: "around", to: 1, turn: 0, size: 0 },
  // Its cells close, from the middle out.
  tissue: { first: "inside", to: 1, turn: 0, size: 0 },
  // Its cords are drawn out of one another.
  loom: { first: "inside", to: 3.2, turn: 0, size: 1 },
  // Breaks up, and its pieces fly.
  fault: { first: "inside", to: 2.2, turn: 30, size: 0.3 },
  // Stroked away, from one side to the other.
  fur: { first: "left", to: 1, turn: 0, size: 0 },
  // Unpicked, from its edge in.
  lace: { first: "outside", to: 1, turn: 0, size: 0 },
  // Twists shut.
  warp: { first: "outside", to: 0, turn: 240, size: 0.02 },
};

/** The share of a closeout between the first part's start and the last one's. */
const APART = 0.4;
/** Half of what a scene is made for, in its pixels: a part this far out is at its edge. */
const EDGE = 190;
/** What is drawn is never boxed further out than this: past any window. */
const FARTHEST = 4000;
/** The light is seen once this much of the scene has gone. */
const LIGHTS = 0.55;

const share = (x: number): number => Math.min(1, Math.max(0, x));
const eased = (x: number): number => x * x * (3 - 2 * x);

/** How bright the light the scenes meet in is, with a scene `gone` of the way (0 whole, 1 gone). */
export const lightAt = (gone: number): number => share((gone - LIGHTS) / (1 - LIGHTS));

type Mesh = THREE.Mesh<THREE.InstancedBufferGeometry>;
interface Row {
  readonly rows: Float32Array;
  readonly o: number;
  /** Its corners, for a scene with a kind drawn from them. */
  readonly corners?: Float32Array | undefined;
  readonly c: number;
}
const bufferOf = (mesh: Mesh, name: string) => (mesh.geometry.getAttribute(name) as THREE.InterleavedBufferAttribute | undefined)?.data;
/** Every mesh of `ops`, once: what cuts a layer too, or it would be cut where it was. */
function meshesOf(ops: readonly Op[], into = new Set<Mesh>()): Set<Mesh> {
  for (const op of ops) {
    if (isLaid(op) || isFiltered(op)) {
      if (op.mask !== undefined) meshesOf(op.mask.ops, into);
      if (isLaid(op)) meshesOf(op.ops, into);
    } else into.add(op as Mesh);
  }
  return into;
}
function* rowsOf(mesh: Mesh): Iterable<Row> {
  const rows = bufferOf(mesh, "shapePlace")!.array as Float32Array;
  const corners = bufferOf(mesh, "shapeCorners0")?.array as Float32Array | undefined;
  for (let k = 0; k < mesh.geometry.instanceCount; k++) yield { rows, o: k * ROW, corners, c: k * CORNER_ROW };
}

const [GLOW, RING, FREE] = ["glow", "ring", "free"].map((name) => KINDS.indexOf(name));
/** How many of a kind's own four numbers, from the first, are lengths. */
const LENGTHS = KINDS.map((name) => (["glow", "ring", "line", "path"].includes(name) ? 2 : 1));
/** What a ring's glow reaches past it, however small it is (shapes.ts). */
const RING_GLOW = 60;

/** Make a row's shape `by` times as large. */
function sized({ rows, o, corners, c }: Row, by: number): void {
  const kind = rows[o + 3]!;
  const margin = kind === RING ? RING_GLOW : 0;
  rows[o + 2] = (rows[o + 2]! - margin) * by + margin;
  for (let k = 0; k < LENGTHS[kind]!; k++) rows[o + 8 + k]! *= by;
  // Its rounding, its stroke and its blur.
  for (let k = 16; k <= 18; k++) rows[o + k]! *= by;
  if (corners === undefined || SHAPES[KINDS[kind]!]!.corners === undefined) return;
  // A free polygon's sides, after its corners, are curves and not lengths.
  const lengths = kind === FREE ? (CORNER_ROW * 2) / 3 : CORNER_ROW;
  for (let k = 0; k < lengths; k++) corners[c + k]! *= by;
}
function faded({ rows, o }: Row, by: number): void {
  const cover = Math.floor(rows[o + 15]! / 2 + 0.1) as 0 | 1 | 2;
  rows[o + 15] = laidAs(cover, share(rows[o + 15]! - cover * 2) * share(by));
}

/** Leave `by` of what each filter does. */
function unfiltered(ops: readonly Op[], by: number): void {
  for (const op of ops) {
    if (isLaid(op)) unfiltered(op.ops, by);
    else if (isFiltered(op)) (op.values as Record<string, number>).mix! *= by;
  }
}

/** Where in the closeout a part at (`x`, `y`) from the middle, y up, begins: 0 with the first, 1 with the last. */
function turnOf(first: Ceremony["first"], x: number, y: number): number {
  switch (first) {
    case "outside": return 1 - share(Math.hypot(x, y) / EDGE);
    case "inside": return share(Math.hypot(x, y) / EDGE);
    case "around": return share((Math.atan2(x, y) / Math.PI + 1) / 2);
    case "left": return share((x + EDGE) / (2 * EDGE));
    case "bottom": return share((y + EDGE) / (2 * EDGE));
  }
}

/** Put one row where it is with the scene `gone` of the way, about `middle`, y up. */
function put(row: Row, { first, to, turn, size, sinks = 0 }: Ceremony, gone: number, middle: { readonly x: number; readonly y: number }): void {
  const { rows, o } = row;
  const isGlow = rows[o + 3] === GLOW;
  // A wide light with no body is the scene's ground: it stays where it is, and goes last.
  if (isGlow && rows[o + 2]! > 1.7 * EDGE && rows[o + 8]! < 30) {
    // What it does inside a body, where it lightens, goes with the body, or a dark spot is left there.
    rows[o + 8]! *= 1 - eased(share(gone / APART));
    return faded(row, 1 - eased(share((gone - 0.45) / 0.55)));
  }
  const [x, y] = [rows[o]! - middle.x, rows[o + 1]! - middle.y];
  const t = eased(share((gone - turnOf(first, x, y) * APART) / (1 - APART)));
  if (t === 0) return;
  const by = (turn * Math.PI * t) / 180;
  const [cos, sin] = [Math.cos(by), Math.sin(by)];
  const out = 1 + (to - 1) * t;
  rows[o] = middle.x + (x * cos + y * sin) * out;
  rows[o + 1] = middle.y + (y * cos - x * sin) * out - sinks * t;
  const [c, s] = [rows[o + 13]!, rows[o + 14]!];
  rows[o + 13] = c * cos - s * sin;
  rows[o + 14] = s * cos + c * sin;
  sized(row, Math.max(0.001, 1 + (size - 1) * t));
  // The light inside a body is hidden by it, so it goes before it.
  const behind = isGlow && rows[o + 8]! >= 30 ? (1 - t) ** 2 : 1;
  faded(row, (1 - eased(share((t - 0.7) / 0.3))) * behind);
}

/** The box of what is drawn, from the rows as they are now; written in every picture on the way. */
function boxed(ops: readonly Op[]): Lit {
  const all: Lit = { left: FARTHEST, right: -FARTHEST, bottom: FARTHEST, top: -FARTHEST };
  const widen = (left: number, right: number, bottom: number, top: number) => {
    all.left = Math.min(all.left, Math.max(-FARTHEST, left));
    all.right = Math.max(all.right, Math.min(FARTHEST, right));
    all.bottom = Math.min(all.bottom, Math.max(-FARTHEST, bottom));
    all.top = Math.max(all.top, Math.min(FARTHEST, top));
  };
  for (const op of ops) {
    if (isLaid(op) || isFiltered(op)) {
      if (op.mask !== undefined) Object.assign(op.mask.box, boxed(op.mask.ops));
      if (isLaid(op)) {
        Object.assign(op.box, boxed(op.ops));
        if (op.whole !== undefined) Object.assign(op.whole, op.box);
      }
      widen(op.box.left, op.box.right, op.box.bottom, op.box.top);
    } else {
      for (const { rows, o } of rowsOf(op as Mesh)) {
        // As far as its square's corners go, however it is turned.
        const reach = rows[o + 2]! * Math.SQRT2;
        widen(rows[o]! - reach, rows[o]! + reach, rows[o + 1]! - reach, rows[o + 1]! + reach);
      }
    }
  }
  return all;
}

/**
 * Put what `drawing` last wrote on `stage` where it is with the scene `gone` of the
 * way (0 whole, 1 gone), about `middle`, in the scene's units, y up. Gives what is
 * to be drawn. The next `sync` writes it all again.
 */
export function perform(stage: THREE.Scene, drawing: Pick<SceneDrawing, "lit" | "ops">, ceremony: Ceremony, gone: number, middle: { readonly x: number; readonly y: number }): Pick<SceneDrawing, "lit" | "ops"> {
  if (gone <= 0) return drawing;
  const ops = drawing.ops ?? (stage.children.filter((it) => it.visible) as Mesh[]);
  unfiltered(ops, 1 - gone);
  for (const mesh of meshesOf(ops)) {
    for (const row of rowsOf(mesh)) put(row, ceremony, gone, middle);
    for (const name of ["shapePlace", "shapeCorners0"]) {
      const buffer = bufferOf(mesh, name);
      if (buffer !== undefined) buffer.needsUpdate = true;
    }
  }
  return { lit: boxed(ops), ops: drawing.ops };
}
