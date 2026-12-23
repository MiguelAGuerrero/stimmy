// A still of a scene, for its card in the launcher (web/ui/launcher.ts): the
// scene run for a moment by itself, touched once so it is seen doing what it
// does, and its picture copied onto the card. One renderer draws them all, off
// the page, a scene at a time.

import * as THREE from "three/webgpu";
import { createScene, exposedInto, stepScene, type Registry, type SceneDefinition } from "../../src/scene/index.ts";
import { STEP } from "../stepper.ts";
import { drawScene } from "./draw.ts";
import { createPicture, effectsNow } from "./effects.ts";

/** How much of the scene a still shows, in its own pixels: about what a phone's Play does. */
const ACROSS = 400;
/** A still's own pixels, each way. */
const PIXELS = 360;
/** Run before the touch, and after it, in steps. */
const BEFORE = 120;
const AFTER = 42;
/** Trails are made of the frames before: this many steps are drawn, one in four. */
const DRAWN = 60;

export interface Stills {
  /** Draw `scene` on `canvas`. Throws if the scene cannot be made. */
  draw(scene: SceneDefinition, canvas: HTMLCanvasElement): void;
  /** Done with: its GPU context is given back. */
  dispose(): void;
}

export async function createStills(registry: Registry): Promise<Stills> {
  const renderer = new THREE.WebGPURenderer({ canvas: document.createElement("canvas"), antialias: false, alpha: false });
  renderer.setClearColor(0x000000, 1);
  await renderer.init();
  renderer.setPixelRatio(PIXELS / ACROSS);
  renderer.setSize(ACROSS, ACROSS, false);
  const half = ACROSS / 2;
  const camera = new THREE.OrthographicCamera(-half, half, half, -half);
  camera.position.z = 1;
  return {
    draw(definition, canvas) {
      const world = createScene(definition, registry);
      const stage = new THREE.Scene();
      const drawing = drawScene(stage);
      const picture = createPicture(renderer);
      const touch = Object.keys(world.entities).filter((name) => name !== world.root).map((name) => ({ input: "hit", value: 1, by: "still", place: { x: 0, y: 0 }, to: [name] }));
      const root = world.root;
      // A picture draws only where its scene is lit: the last scene's is wiped first.
      renderer.setRenderTarget(null);
      renderer.setScissorTest(false);
      void renderer.clear();
      const total = BEFORE + AFTER;
      try {
        for (let at = 1; at <= total; at++) {
          stepScene(world, at === BEFORE ? touch : [], STEP);
          if (at !== total && (root === undefined || at < total - DRAWN || (total - at) % 4 !== 0)) continue;
          const effects = root === undefined ? [] : effectsNow(world.entities[root]!.definition, exposedInto(world, root, {}), world.placed[root]!, registry);
          if (at !== total && effects.length === 0) continue;
          drawing.sync(world);
          picture.render(stage, camera, effects, drawing, 4 * STEP);
        }
        canvas.width = canvas.height = PIXELS;
        // In the same turn as it was drawn: a page's canvas keeps its picture no longer.
        canvas.getContext("2d")!.drawImage(renderer.domElement, 0, 0, PIXELS, PIXELS);
      } finally {
        picture.dispose();
      }
    },
    dispose: () => renderer.dispose(),
  };
}
