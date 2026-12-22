// The bench (docs/performance-plan.md, step 1): what a step of the engine and
// a frame's drawing cost, for each scene the page runs and for the
// tessellation's tile repeated in larger fields, so every change to the
// engine or the renderer reports what it gained. Run with `npm run bench`;
// `npm run bench -- quick` stops at 469 copies.
//
// The drawing is measured on the CPU only, and only its first half: `pack`
// is bringing the shapes' rows up to date with the scene (`sync`). Not
// measured here: three's own work in `renderer.render`, the upload of the
// rows, and the GPU, which need a browser. `meshes` counts the visible
// meshes that draw at least one instance: each is one draw call.

import * as THREE from "three/webgpu";
import { LIBRARY } from "../src/library/index.ts";
import { createPool, createScene, stepPool, stepScene, wake, type Scene, type SceneDefinition } from "../src/scene/index.ts";
import { drawScene } from "../web/render/draw.ts";
import { SCENES } from "../web/scenes/index.ts";
import { TESSELLATION } from "../web/scenes/tessellation.ts";
import { PARTICLES } from "../web/scenes/particles.ts";

const STEP = 1 / 120;
/** A step's share of a second at 120 steps a second, in ms. */
const BUDGET = 1000 / 120;

/** The tessellation's tile in a hex field `rings` deep: 3r(r + 1) + 1 copies. */
function field(rings: number): SceneDefinition {
  const tile = TESSELLATION.entities.tile;
  return { ...TESSELLATION, entities: { tile: { ...tile, repeat: { layout: "hex", rings, gap: 8 } } } };
}

/** Mean ms of `run` over `times`, after `warm` runs. */
function time(run: () => void, times: number, warm = Math.ceil(times / 4)): number {
  for (let i = 0; i < warm; i++) run();
  const start = performance.now();
  for (let i = 0; i < times; i++) run();
  return (performance.now() - start) / times;
}

function measure(label: string, definition: SceneDefinition, times: number): void {
  const built = performance.now();
  const scene: Scene = createScene(definition, LIBRARY);
  const build = performance.now() - built;
  const signals = [{ input: "note", value: 1 }];
  const step = time(() => stepScene(scene, signals, STEP), times);
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  const sync = time(() => drawing.sync(scene), times);
  let meshes = 0;
  stage.traverseVisible((object) => {
    const mesh = object as THREE.Mesh;
    const instances = (mesh.geometry as THREE.InstancedBufferGeometry | undefined)?.instanceCount;
    if (mesh.isMesh && instances !== 0) meshes++;
  });
  let nodes = 0;
  for (const live of Object.values(scene.entities)) nodes += Object.keys(live.state.nodes).length;
  const row = [
    label.padEnd(14),
    String(Object.keys(scene.entities).length).padStart(6),
    String(nodes).padStart(8),
    `${build.toFixed(0)} ms`.padStart(9),
    `${step.toFixed(2)} ms`.padStart(10),
    `${((step / BUDGET) * 100).toFixed(0)}%`.padStart(6),
    `${sync.toFixed(2)} ms`.padStart(10),
    String(meshes).padStart(6),
  ];
  console.log(row.join(" "));
}

const quick = process.argv.includes("quick");
console.log(["scene".padEnd(14), "copies".padStart(6), "nodes".padStart(8), "build".padStart(9), "step".padStart(10), "budget".padStart(6), "pack".padStart(10), "meshes".padStart(6)].join(" "));
for (const [name, entry] of Object.entries(SCENES)) measure(name, entry.scene, 200);
for (const rings of quick ? [12] : [12, 18, 25]) measure(`tiles ×${3 * rings * (rings + 1) + 1}`, field(rings), rings > 12 ? 30 : 100);

/**
 * An arrangement of `seeds` copies (docs/copies-plan.md), its spread linked to
 * a clock or held: each sync timed after a step, so a linked knob has moved
 * and its table's program runs every time.
 */
function measureSeeds(seeds: number, linked: boolean, times: number): void {
  const definition = {
    components: {},
    arrangements: { a: { use: "sunflower", knobs: { seeds } } },
    properties: {},
    nodes: { clock: { op: "age", reset: 0 }, grows: { op: "multiply", a: "clock", b: 0.5 }, spread: { op: "add", a: "grows", b: 4 } },
    links: linked ? [{ from: "spread", to: "a (path).spread", scale: 1 }] : [],
    exposes: { properties: [], events: {} },
  };
  const built = performance.now();
  const scene = createScene({ inputs: SCENES.garden!.scene.inputs, entities: { seeds: { definition, racks: [], position: { x: 0, y: 0 } } } } as unknown as SceneDefinition, LIBRARY);
  const build = performance.now() - built;
  const step = time(() => stepScene(scene, [], STEP), times);
  const drawing = drawScene(new THREE.Scene());
  let sync = 0;
  for (let i = 0; i < times + 10; i++) {
    stepScene(scene, [], STEP);
    const start = performance.now();
    drawing.sync(scene);
    if (i >= 10) sync += performance.now() - start;
  }
  const nodes = Object.keys(scene.entities.seeds!.state.nodes).length;
  console.log([`seeds ×${seeds}${linked ? " ~" : ""}`.padEnd(14), "1".padStart(6), String(nodes).padStart(8), `${build.toFixed(0)} ms`.padStart(9), `${step.toFixed(2)} ms`.padStart(10), `${((step / BUDGET) * 100).toFixed(0)}%`.padStart(6), `${(sync / times).toFixed(2)} ms`.padStart(10), "1".padStart(6)].join(" "));
}
measureSeeds(1000, false, 100);
measureSeeds(1000, true, 100);

/** A template's pool at scale: the particles' spark, `size` of them, every one live, stepped as the scene steps a pool. */
function measurePool(size: number, times: number): void {
  const scene = createScene(PARTICLES, LIBRARY);
  const pool = createPool(scene.templates.spark!.pool.patch, size, 1e9);
  for (let i = 0; i < size; i++) wake(pool, { aim: (i % 13) / 13, speed: (i % 7) / 7, h: (i * 37) % 360 });
  const step = time(() => stepPool(pool, STEP), times);
  const nodes = size * Object.keys(pool.instances[0]!.state.nodes).length;
  console.log([`sparks ×${size}`.padEnd(14), String(size).padStart(6), String(nodes).padStart(8), "".padStart(9), `${step.toFixed(2)} ms`.padStart(10), `${((step / BUDGET) * 100).toFixed(0)}%`.padStart(6)].join(" "));
}
measurePool(quick ? 500 : 2000, 60);

