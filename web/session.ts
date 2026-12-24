// A session: the app to experience, not to build in. One scene fills the
// screen, already moving, with nothing to choose. Every minute or so it gives
// way to the next; a flick goes on sooner, or back, and a scene that is touched
// stays. The finger that shows what a touch does comes once, in the first.
//
// One scene is run at a time (play.ts), on one renderer. As it gives way, its
// last picture is kept over the canvas, the next scene is made and drawn under
// it, and only then does the picture fade: nothing is made while a scene is
// played, and no two are run at once (step 383).

import * as THREE from "three/webgpu";
import { createPlayer } from "./audio/player.ts";
import { BINDINGS } from "./bindings.ts";
import { createPlay, type Play } from "./play.ts";
import { drawScene } from "./render/draw.ts";
import { createPicture } from "./render/effects.ts";
import { createPace } from "./render/pace.ts";
import { rooted, SCENES, studioAt } from "./scenes/index.ts";
import { createFirstGesture } from "./ui/first-gesture.ts";
import { attachGestures } from "./ui/gestures.ts";
import { icon } from "./ui/icons.ts";

/** The scenes gone through, in order, and round again: a calm one first. */
export const JOURNEY = ["lotus", "ripples", "mandala", "dawn", "comets", "garden", "shell", "rose", "kaleidoscope", "lens"] as const;

/** Seconds a scene has, and seconds it has at least from when it was last touched. */
export const STAYS = 60;
export const LINGERS = 30;
/** Seconds one scene takes to fade into the next: by itself, and asked to. */
const MELTS = 2;
const SKIPS = 0.7;
/** Phones are limited by pixel count, so never draw above twice base resolution. */
const MAX_PIXEL_RATIO = 2;

/** Whether the scene showing gives way to the next, `now`, all in seconds: not under a finger, nor soon after one. */
export function due(now: number, { shown, touched, down }: { readonly shown: number; readonly touched: number | undefined; readonly down: boolean }): boolean {
  return !down && now - shown >= STAYS && (touched === undefined || now - touched >= LINGERS);
}

/** Which scene is `by` from `at`, round the ends. */
export const placeFrom = (at: number, by: number, of: number = JOURNEY.length): number => (((at + by) % of) + of) % of;

/** The least a finger goes to flick on to another scene, in CSS pixels, and the longest it takes, in ms: slower, it drags what it is on. */
const FLICK = 70;
const FLICK_IN = 350;
/** Which way a finger that went (`x`, `y`) in `ms` flicked: on to the next, back, or neither. */
export function flicked(x: number, y: number, ms: number): 1 | -1 | undefined {
  return ms > FLICK_IN || Math.abs(x) < FLICK || Math.abs(x) < 2 * Math.abs(y) ? undefined : x < 0 ? 1 : -1;
}

export async function openSession(container: HTMLElement): Promise<void> {
  const canvas = container.querySelector<HTMLCanvasElement>("#sessionView")!;
  /** The scene that gave way, as it was last drawn. */
  const still = container.querySelector<HTMLCanvasElement>("#sessionStill")!;
  const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const player = createPlayer();

  // ---- drawing, as main.ts has it: one renderer, one drawing, whatever the scene
  const makeRenderer = (): THREE.WebGPURenderer => {
    const made = new THREE.WebGPURenderer({ canvas, antialias: false, alpha: false });
    made.setClearColor(0x000000, 1);
    made.onDeviceLost = (info: { api: string }) => void recover(made, info.api);
    return made;
  };
  /** Phones drop a page's GPU while it is away: another is made on the same canvas. */
  const recover = async (lost: THREE.WebGPURenderer, api: string) => {
    if (lost !== renderer) return;
    drawable = false;
    if (api === "WebGL") await new Promise((resolve) => canvas.addEventListener("webglcontextrestored", resolve, { once: true }));
    try {
      picture.dispose();
      lost.dispose();
    } catch {
      // Its context is gone: there may be nothing left to free.
    }
    const made = makeRenderer();
    await made.init();
    [renderer, picture, sized, drawable] = [made, createPicture(made), "", true];
  };
  let renderer = makeRenderer();
  let picture = createPicture(renderer);
  let drawable = true;
  const stage = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  camera.position.z = 1;
  const drawing = drawScene(stage);
  const pace = createPace();
  let sized = "";
  let pacedFor = "";
  const resize = () => {
    const { width, height } = room();
    const windowNow = `${width} ${height} ${devicePixelRatio}`;
    if (windowNow !== pacedFor) pace.reset();
    pacedFor = windowNow;
    const size = `${windowNow} ${pace.scale}`;
    if (size === sized || width === 0 || height === 0) return;
    sized = size;
    renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO) * pace.scale);
    renderer.setSize(width, height, false);
  };
  const room = () => ({ width: canvas.clientWidth, height: canvas.clientHeight });
  await renderer.init();

  // ---- the scenes
  const make = (at: number): Play => createPlay(rooted(SCENES[JOURNEY[at]!]!.scene), player, { stage, camera, drawing, picture: () => picture }, room, () => lessMotion.matches);
  let at = 0;
  let play = make(at);
  container.dataset.scene = JOURNEY[at];
  /** The one before, still heard as it goes. */
  let going: { readonly play: Play; left: number } | undefined;
  /** Seconds the session has been in view, and when the scene showing came and was last touched. */
  let now = 0;
  let [shown, touched] = [0, undefined as number | undefined];
  /** Which scene to go to with the next frame, and how long that takes. */
  let asked: { readonly by: 1 | -1; readonly seconds: number } | undefined;
  const drop = () => {
    going?.play.end();
    going = undefined;
  };
  const change = (by: 1 | -1, seconds: number) => {
    // Kept in the turn it was drawn in: a page's canvas has no picture later.
    [still.width, still.height] = [canvas.width, canvas.height];
    still.getContext("2d")!.drawImage(canvas, 0, 0);
    still.getAnimations().forEach((one) => one.cancel());
    still.hidden = false;
    drop();
    finger.stop();
    play.hand.releaseAll();
    play.loud(0, 1 / seconds);
    going = { play, left: seconds + 0.2 };
    at = placeFrom(at, by);
    [shown, touched] = [now, undefined];
    // Once the picture is over it, or the wait for the next would be seen.
    waiting = true;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      play = make(at);
      container.dataset.scene = JOURNEY[at];
      play.loud(1, 1 / seconds);
      drawNext = seconds;
      waiting = false;
    }));
  };
  /** The next scene is being made. */
  let waiting = false;
  /** Its first picture is to be drawn, and the last one's then fades over so long. */
  let drawNext: number | undefined;
  const reveal = (seconds: number) => {
    const fades = still.animate([{ opacity: 1 }, { opacity: 0 }], { duration: seconds * 1000, easing: "ease-in-out", fill: "forwards" });
    fades.onfinish = () => (still.hidden = true);
  };

  // ---- touch
  const down = new Map<number, { readonly x: number; readonly y: number; readonly at: number }>();
  const finger = createFirstGesture(container.querySelector<HTMLElement>("#firstGesture")!, { set: (...of) => play.hand.set(...of), read: (...of) => play.hand.read(...of), isHeld: (...of) => play.hand.isHeld(...of), releaseAll: () => play.hand.releaseAll() }, {
    touch: BINDINGS.touch,
    hit: (x, y) => play.on.hit(x, y),
    place: (name) => play.on.place(name),
    point: (where) => play.point(where),
    aim: () => play.aim(),
    answers: (name) => play.touch.answers(name),
    calm: () => lessMotion.matches,
    quiet: (quiet) => play.loud(quiet ? 0 : 1, quiet ? undefined : 1000),
  });
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, () => finger.stop(), { capture: true, passive: true });
  // iOS lets a page sound as a finger lifts, not as it lands.
  for (const type of ["touchend", "pointerup", "click", "keydown"]) document.addEventListener(type, () => play.waits && player.unlock(), { capture: true, passive: true });
  /** Each finger's own scene: one that lifts after a change lets go of what it held. */
  const hands = new Map<string, Play>();
  attachGestures(canvas, {
    set(entity, input, owner, held, ...rest) {
      const its = held ? hands.get(owner) ?? play : hands.get(owner);
      if (held) hands.set(owner, its!);
      if (its === play) play.hand.set(entity, input, owner, held, ...rest);
    },
    read: (...of) => play.hand.read(...of),
    isHeld: (...of) => play.hand.isHeld(...of),
    releaseAll: () => play.hand.releaseAll(),
  }, {
    point: (where) => play.point(where),
    touch: BINDINGS.touch,
    hit: (x, y) => play.on.hit(x, y),
    place: (name) => play.on.place(name),
    beside: (x, y) => play.on.beside(x, y),
  });
  const ask = (by: 1 | -1, seconds = SKIPS) => {
    if (!waiting && drawNext === undefined) asked = { by, seconds };
  };
  canvas.addEventListener("pointerdown", (event) => {
    down.set(event.pointerId, { x: event.clientX, y: event.clientY, at: event.timeStamp });
    touched = now;
  });
  for (const type of ["pointerup", "pointercancel"] as const) window.addEventListener(type, (event) => {
    const from = down.get(event.pointerId);
    hands.delete(`pointer ${event.pointerId}`);
    if (from === undefined) return;
    down.delete(event.pointerId);
    touched = now;
    // One finger alone: two are playing.
    const by = type === "pointerup" && down.size === 0 ? flicked(event.clientX - from.x, event.clientY - from.y, event.timeStamp - from.at) : undefined;
    if (by !== undefined) ask(by);
  });
  window.addEventListener("blur", () => {
    down.clear();
    hands.clear();
    play.hand.releaseAll();
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") ask(event.key === "ArrowRight" ? 1 : -1);
  });
  // The page never zooms (main.ts).
  for (const type of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
  const button = (name: string, label: string, glyph: Parameters<typeof icon>[0], press: () => void) => {
    const it = document.createElement("button");
    it.type = "button";
    it.className = name;
    it.title = label;
    it.setAttribute("aria-label", label);
    it.append(icon(glyph));
    it.addEventListener("click", press);
    container.append(it);
  };
  button("session-studio", "Studio", "faders", () => (location.href = studioAt().href));
  button("session-next", "Next scene", "chev", () => ask(1));

  // ---- each frame
  let last: number | undefined;
  const frame = (time: number) => {
    requestAnimationFrame(frame);
    // Away, or late for making a scene: the time is not the scene's.
    const gap = last === undefined ? 0 : (time - last) / 1000;
    const seconds = Math.min(0.1, gap);
    last = time;
    now += seconds;
    if (going !== undefined) {
      going.left -= seconds;
      if (going.left <= 0) drop();
      else going.play.fade(seconds);
    }
    if (waiting || !drawable) return;
    if (drawNext === undefined && pace.frame(gap * 1000)) sized = "";
    resize();
    finger.step(seconds);
    play.frame(seconds);
    if (drawNext !== undefined) {
      reveal(drawNext);
      drawNext = undefined;
    } else if (asked !== undefined || due(now, { shown, touched, down: down.size > 0 })) {
      const { by, seconds: over } = asked ?? { by: 1 as const, seconds: MELTS };
      asked = undefined;
      change(by, over);
    }
  };
  resize();
  play.frame(0);
  finger.start();
  canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1200, easing: "ease-out" });
  requestAnimationFrame(frame);
}
