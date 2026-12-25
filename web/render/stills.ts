// A still of a scene, for its card in the launcher (web/ui/launcher.ts): the
// scene run for a moment by itself, touched once so it is seen doing what it
// does, and its picture copied onto the card. One renderer draws them all, off
// the page, a scene at a time.

import * as THREE from "three/webgpu";
import { createScene, exposedInto, stepScene, type Registry, type SceneDefinition } from "../../src/scene/index.ts";
import { ACROSS, type Area } from "../opening.ts";
import { STEP } from "../stepper.ts";
import { drawScene } from "./draw.ts";
import { createPicture, effectsNow } from "./effects.ts";
import { cameraNow, seenThrough, type View } from "./view.ts";

/** A card's own pixels, each way. */
const PIXELS = 360;
/** The step a scene is seen at first, as its page opens: what stands for it then is drawn at it, so it goes on from there. */
const OPENS = 2;
/** Run before the touch, and after it, in steps. */
const BEFORE = 120;
const AFTER = 42;
/** Trails are made of the frames before: this many steps are drawn, one in four. */
const DRAWN = 60;

/** Nothing left on the renderer's canvas. */
function wipe(renderer: THREE.WebGPURenderer): void {
  renderer.setRenderTarget(null);
  renderer.setScissorTest(false);
  void renderer.clear();
}

export interface Stills {
  /** Draw `scene` on `canvas`, its middle, doing what it does. Gives the scene as it opens, the whole of its area, until the next. Throws if it cannot be made. */
  draw(scene: SceneDefinition, canvas: HTMLCanvasElement): HTMLCanvasElement;
  /** Done with: its GPU context is given back. */
  dispose(): void;
}

/** `area`: how much of each scene is drawn, for the picture that stands for it as it opens; a card shows the middle of it. */
export async function createStills(registry: Registry, area: Area): Promise<Stills> {
  // On a canvas of its own making: three gives back the GPU context, once disposed of, of no other.
  const renderer = new THREE.WebGPURenderer({ antialias: false, alpha: false, depth: false });
  renderer.setClearColor(0x000000, 1);
  await renderer.init();
  renderer.setPixelRatio(PIXELS / ACROSS);
  const { width, height } = area;
  renderer.setSize(width, height, false);
  const all = document.createElement("canvas");
  const camera = new THREE.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2);
  camera.position.z = 1;
  return {
    draw(definition, canvas) {
      const world = createScene(definition, registry);
      const stage = new THREE.Scene();
      const drawing = drawScene(stage);
      const picture = createPicture(renderer);
      const touch = Object.keys(world.entities).filter((name) => name !== world.root).map((name) => ({ input: "hit", value: 1, by: "still", place: { x: 0, y: 0 }, to: [name] }));
      const root = world.root;
      const total = BEFORE + AFTER;
      const rest: Record<string, number> = {};
      let seen: View | undefined;
      try {
        for (let at = 1; at <= total; at++) {
          stepScene(world, at === BEFORE ? touch : [], STEP);
          if (at === OPENS && root !== undefined) exposedInto(world, root, rest);
          if (at !== total && at !== OPENS && (root === undefined || at < total - DRAWN || (total - at) % 4 !== 0)) continue;
          const effects = root === undefined ? [] : effectsNow(world.entities[root]!.definition, exposedInto(world, root, {}), world.placed[root]!, registry);
          if (at !== total && at !== OPENS && effects.length === 0) continue;
          drawing.sync(world);
          if (seen === undefined) {
            // From where its camera rests, as it opens.
            seen = seenThrough({ x: width / 2, y: height / 2, scale: 1 }, root === undefined ? undefined : cameraNow(world.entities[root]!.definition, rest, world.placed[root]!, registry));
            [camera.left, camera.right, camera.top, camera.bottom] = [-seen.x / seen.scale, (width - seen.x) / seen.scale, seen.y / seen.scale, (seen.y - height) / seen.scale];
            camera.rotation.z = seen.turn;
            camera.updateProjectionMatrix();
          }
          // A picture draws only where its scene is lit, and the canvas it is copied from may still hold another scene
          // everywhere else: wiped before each that is copied. Once is not enough, since Safari goes on to another of
          // the canvas's buffers once one has been copied, with whatever was drawn on that one last.
          if (at === OPENS || at === total) wipe(renderer);
          picture.render(stage, camera, effects, drawing, 4 * STEP);
          // In the same turn as it was drawn: a page's canvas keeps its picture no longer.
          if (at !== OPENS) continue;
          [all.width, all.height] = [renderer.domElement.width, renderer.domElement.height];
          all.getContext("2d")!.drawImage(renderer.domElement, 0, 0);
        }
        canvas.width = canvas.height = PIXELS;
        canvas.getContext("2d")!.drawImage(renderer.domElement, (all.width - PIXELS) / 2, (all.height - PIXELS) / 2, PIXELS, PIXELS, 0, 0, PIXELS, PIXELS);
        return all;
      } finally {
        picture.dispose();
        drawing.dispose();
      }
    },
    dispose: () => renderer.dispose(),
  };
}
