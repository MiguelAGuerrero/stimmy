// A session: the app to experience, not to build in. One scene fills the
// screen, already moving, with nothing to choose. Every minute or so it gives
// way to the next; a flick goes on sooner, or back, and a scene that is touched
// stays. The finger that shows what a touch does comes once, in the first.
//
// One scene is run at a time (play.ts), on one renderer. As it gives way, its
// last picture is kept over the canvas, the next scene is made and drawn under
// it, and only then does the picture fade: nothing is made while a scene is
// played, and no two are run at once (step 383). The next is made ahead, and the
// one before, a few milliseconds a frame while the scene showing is played, so
// that going on waits for neither (step 384).
//
// Going on by itself, a scene closes in a way of its own (ceremony.ts), down to
// a point of light, and the next opens from that. Asked to, by a flick or the
// button, it is the quick fade above, as it is with Reduce Motion (step 385).

import { finish, type Pieces } from "../src/core/index.ts";
import * as THREE from "three/webgpu";
import { createPlayer } from "./audio/player.ts";
import { BINDINGS } from "./bindings.ts";
import { CEREMONIES, GATHERS, lightAt } from "./ceremony.ts";
import { creatingPlay, type Play } from "./play.ts";
import { drawScene } from "./render/draw.ts";
import { createPicture } from "./render/effects.ts";
import { createPace } from "./render/pace.ts";
import { BUILT_IN, rooted, SCENES, studioAt } from "./scenes/index.ts";
import { createFirstGesture } from "./ui/first-gesture.ts";
import { attachGestures } from "./ui/gestures.ts";
import { icon } from "./ui/icons.ts";

/** The order they are gone through: a calm one first, and those alike apart. */
const ORDER: readonly string[] = [
  "lotus", "ripples", "mandala", "dawn", "comets", "garden", "shell", "rose", "kaleidoscope", "lens",
  "seasons", "iris", "tissue", "orbitals", "lattice", "pebble", "current", "sunburst", "particles", "moire",
  "ribbon", "loom", "eclipse", "hum", "fur", "lights", "quilt", "tapered", "bars", "warp",
  "flywheel", "locket", "pelt", "choir", "tessellation", "saw", "lace", "vigil", "circle", "fault",
];
/** The scenes gone through, and round again: every built-in one, any not in the order after those that are. */
export const JOURNEY: readonly string[] = [...ORDER.filter((name) => Object.hasOwn(BUILT_IN, name)), ...Object.keys(BUILT_IN).filter((name) => !ORDER.includes(name))];

/** Seconds a scene has, and seconds it has at least from when it was last touched. */
export const STAYS = 60;
export const LINGERS = 30;
/** Seconds a scene takes to close by itself, to open again when touched as it does, and the next to open; and the least the light between them stays. */
const CLOSES = 2.4;
const RETURNS = 0.6;
const COMES = 2.6;
const LIGHT = 0.4;
/** Seconds one scene takes to fade into the next: by itself, with Reduce Motion, and asked to. */
const MELTS = 2;
const SKIPS = 0.7;
/** Seconds a scene has to itself before another is made ahead, and how much of each frame that may take, in ms. */
const SETTLES = 2;
const SPARE = 4;
/** How long the first scene takes to come through its picture, or out of the dark, in ms. */
const OPENS = 300;
/** Its picture, as it was first drawn the last time, for the next: shown by index.html before any script has come. */
const FIRST = "stimmy.first";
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
/** Seconds after a stroke that was no flick in which another is not taken for one: a scene combed is being played. */
const PLAYING = 1.5;
/** Which way a finger that went (`x`, `y`) in `ms` flicked: on to the next, back, or neither. */
export function flicked(x: number, y: number, ms: number): 1 | -1 | undefined {
  return ms > FLICK_IN || Math.abs(x) < FLICK || Math.abs(x) < 2 * Math.abs(y) ? undefined : x < 0 ? 1 : -1;
}

export async function openSession(container: HTMLElement): Promise<void> {
  const canvas = container.querySelector<HTMLCanvasElement>("#sessionView")!;
  /** The scene that gave way, as it was last drawn. */
  const still = container.querySelector<HTMLCanvasElement>("#sessionStill")!;
  /** What one scene ends in and the next begins from. */
  const light = container.querySelector<HTMLElement>("#sessionLight")!;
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
    for (const one of ahead.values()) one.readied = false;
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
  // Its graphics start by themselves while the first scene is made.
  const starting = renderer.init();

  // ---- the scenes
  const making = (at: number): Pieces<Play> => creatingPlay(rooted(SCENES[JOURNEY[at]!]!.scene), player, { stage, camera, drawing, picture: () => picture }, room, () => lessMotion.matches);
  let at = 0;
  /** Those made ahead, by their place in the journey: being made, then made, then with what draws them compiled. */
  const ahead = new Map<number, { readonly work: Pieces<Play>; play?: Play; readied: boolean }>();
  const make = (at: number): Play => {
    const its = ahead.get(at);
    ahead.delete(at);
    return its?.play ?? finish(its?.work ?? making(at));
  };
  /** A little of the next scene, or of the one before, whichever is not made yet. Before the one showing is run and drawn, as it uses the same inputs and shapes. Whether it did any. */
  let compiling = false;
  const prepare = (): boolean => {
    if (compiling) return true;
    const beside = [placeFrom(at, 1), placeFrom(at, -1)];
    for (const [place, { play }] of ahead) if (!beside.includes(place)) {
      play?.end();
      ahead.delete(place);
    }
    for (const place of beside) {
      let its = ahead.get(place);
      if (its === undefined) ahead.set(place, (its = { work: making(place), readied: false }));
      if (its.play === undefined) {
        const until = performance.now() + SPARE;
        while (its.play === undefined && performance.now() < until) {
          const { done, value } = its.work.next();
          if (done === true) its.play = value;
        }
        return true;
      }
      if (!its.readied) {
        its.readied = true;
        // Not to be waited for: what is not compiled by then is compiled as it is first drawn.
        compiling = true;
        its.play.ready().catch((error) => console.warn("not compiled ahead:", error)).finally(() => (compiling = false));
        return true;
      }
    }
    return false;
  };
  let play = make(at);
  await starting;
  container.dataset.scene = JOURNEY[at];
  /** The one before, still heard as it goes. */
  let going: { readonly play: Play; left: number } | undefined;
  /** Seconds the session has been in view, and when the scene showing came and was last touched. */
  let now = 0;
  let [shown, touched] = [0, undefined as number | undefined];
  /** When a stroke that was no flick last ended. */
  let played = -Infinity;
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
    if (passing !== undefined) light.animate([{ opacity: light.style.opacity }, { opacity: 0 }], { duration: seconds * 1000 });
    light.style.opacity = "0";
    passing = undefined;
    drop();
    finger.stop();
    play.hand.releaseAll();
    play.loud(0, 1 / seconds);
    going = { play, left: seconds + 0.2 };
    at = placeFrom(at, by);
    [shown, touched] = [now, undefined];
    // Once the picture is over it, or the wait for the next would be seen.
    waiting = true;
    const made = ahead.get(at)?.play !== undefined;
    const soon = (then: () => void) => requestAnimationFrame(made ? then : () => requestAnimationFrame(then));
    soon(() => {
      play = make(at);
      container.dataset.scene = JOURNEY[at];
      play.loud(1, 1 / seconds);
      drawNext = seconds;
      waiting = false;
    });
  };
  /** The scene showing is closing, opening again as it was touched, or has just come and is opening: how much of it is `gone`, 0 to 1. */
  let passing: { readonly way: "closing" | "returning" | "opening"; gone: number } | undefined;
  const close = () => {
    finger.stop();
    play.hand.releaseAll();
    play.loud(0, 1 / CLOSES);
    passing = { way: "closing", gone: 0 };
  };
  /** Nothing is left but the light, which breathes by itself, off this thread: what is made or drawn first now is not seen to take time. */
  const meet = () => {
    waiting = true;
    light.style.opacity = "1";
    const breathes = light.animate([{ transform: "scale(1)" }, { transform: "scale(1.25)" }], { duration: 700, direction: "alternate", iterations: Infinity, easing: "ease-in-out" });
    setTimeout(() => {
      play.end();
      at = placeFrom(at, 1);
      play = make(at);
      container.dataset.scene = JOURNEY[at];
      play.loud(1, 1 / COMES);
      [shown, touched] = [now, undefined];
      passing = { way: "opening", gone: 1 };
      waiting = false;
      // Still, once it has gone back to its size.
      breathes.effect!.updateTiming({ iterations: 2 * Math.ceil((Number(breathes.currentTime) + 1) / 1400) });
    }, LIGHT * 1000);
  };
  /** The scene showing, `seconds` further on its way out or in. */
  const pass = (seconds: number) => {
    if (passing === undefined) return play.frame(seconds);
    const { way } = passing;
    passing.gone = Math.min(1, Math.max(0, passing.gone + (way === "closing" ? seconds / CLOSES : -seconds / (way === "opening" ? COMES : RETURNS))));
    const { gone } = passing;
    light.style.opacity = String(lightAt(gone));
    play.frame(seconds, { ceremony: CEREMONIES[JOURNEY[at]!] ?? GATHERS, gone });
    if (way === "closing" && gone === 1) meet();
    else if (way !== "closing" && gone === 0) passing = undefined;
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
    // One that is touched stays.
    if (passing?.way === "closing" && !waiting) {
      passing = { way: "returning", gone: passing.gone };
      play.loud(1, 1 / RETURNS);
    }
  });
  for (const type of ["pointerup", "pointercancel"] as const) window.addEventListener(type, (event) => {
    const from = down.get(event.pointerId);
    hands.delete(`pointer ${event.pointerId}`);
    if (from === undefined) return;
    down.delete(event.pointerId);
    touched = now;
    // One finger alone: two are playing.
    const by = type === "pointerup" && down.size === 0 ? flicked(event.clientX - from.x, event.clientY - from.y, event.timeStamp - from.at) : undefined;
    if (by !== undefined && now - played > PLAYING) ask(by);
    else if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > FLICK) played = now;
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
    const preparing = now - shown > SETTLES && drawNext === undefined && asked === undefined && passing === undefined && prepare();
    // A frame that did more than draw says nothing of how fast this device draws.
    if (drawNext === undefined && passing === undefined && !preparing && pace.frame(gap * 1000)) sized = "";
    resize();
    finger.step(seconds);
    pass(seconds);
    if (drawNext !== undefined) {
      reveal(drawNext);
      drawNext = undefined;
    } else if (asked !== undefined && !waiting) {
      const { by, seconds: over } = asked;
      asked = undefined;
      change(by, over);
    } else if (passing === undefined && due(now, { shown, touched, down: down.size > 0 })) {
      if (lessMotion.matches) change(1, MELTS);
      else close();
    }
  };
  resize();
  play.frame(0);
  finger.start();
  const first = container.querySelector<HTMLImageElement>("#sessionFirst");
  keepFirst(canvas);
  if (first === null) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: OPENS, easing: "ease-out" });
  // Two frames: by the second the scene is drawn.
  else requestAnimationFrame(() => requestAnimationFrame(() => (first.animate([{ opacity: 1 }, { opacity: 0 }], { duration: OPENS, easing: "ease-in-out", fill: "forwards" }).onfinish = () => first.remove())));
  requestAnimationFrame(frame);
}

/** Keep the canvas as it is now, half as large, for the next opening in a window of this size; written once the scene has had a moment. */
function keepFirst(canvas: HTMLCanvasElement): void {
  const kept = document.createElement("canvas");
  [kept.width, kept.height] = [Math.ceil(canvas.width / 2), Math.ceil(canvas.height / 2)];
  kept.getContext("2d")!.drawImage(canvas, 0, 0, kept.width, kept.height);
  const window = `${innerWidth} ${innerHeight}`;
  setTimeout(() => kept.toBlob((blob) => {
    if (blob === null) return;
    const reader = new FileReader();
    reader.onload = () => {
      try { localStorage.setItem(FIRST, `${window} ${String(reader.result)}`); } catch { /* storage full or refused: the next opens from the dark */ }
    };
    reader.readAsDataURL(blob);
  }, "image/jpeg", 0.85), 3000);
}
