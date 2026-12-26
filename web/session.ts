// A session: the app to experience, not to build in. One scene fills the
// screen, already moving, with nothing to choose. Every minute or so it gives
// way to the next, and a scene that is touched stays. Every touch on it plays
// it: going on sooner, or back, is asked for in a strip of its own under it, by
// its two buttons or a swipe along it (step 421). The finger that shows what a
// touch does comes once, in the first.
//
// One scene is run at a time (play.ts), on one renderer. As it gives way, its
// last picture is kept over the canvas and the next scene is made and run under
// it: nothing is made while a scene is played, and no two are run at once (step
// 383). The picture then goes aside and the next comes in from the other side,
// under the finger where one is swiping, which may as well take it back: the
// scene is then as it was left (step 427). The next is made ahead, and the
// one before, a few milliseconds a frame while the scene showing is played, so
// that going on waits for neither (step 384).
//
// Going on by itself, a scene closes in a way of its own (ceremony.ts), down to
// a point of light, and the next opens from that. Asked to, in the
// strip, it goes aside as above; with Reduce Motion, one fades into the other.

import { finish, type Pieces } from "../src/core/index.ts";
import * as THREE from "three/webgpu";
import { createPlayer } from "./audio/player.ts";
import { BINDINGS } from "./bindings.ts";
import { CEREMONIES, GATHERS, lightAt } from "./ceremony.ts";
import { creatingPlay, type Play } from "./play.ts";
import { PATTERNS } from "./room.ts";
import { drawScene } from "./render/draw.ts";
import { createPicture } from "./render/effects.ts";
import { perform, type Performer } from "./performed.ts";
import { imagesIn, wantImage } from "./render/images.ts";
import { createPace } from "./render/pace.ts";
import { BUILT_IN, rooted, SCENES, studioAt } from "./scenes/index.ts";
import { createFirstGesture } from "./ui/first-gesture.ts";
import { attachFrameRate, timedScene } from "./ui/frame-rate.ts";
import { attachGestures } from "./ui/gestures.ts";
import { icon } from "./ui/icons.ts";

/** The order they are gone through: a calm one first, and those alike apart. */
const ORDER: readonly string[] = [
  "lotus", "ripples", "mandala", "dawn", "comets", "garden", "resonance", "wells", "shell", "rose", "kaleidoscope", "lens",
  "seasons", "leap", "confluence", "iris", "tissue", "kindling", "orbitals", "lattice", "pebble", "bud", "downbeat", "downbeatSnapped", "current", "sunburst", "particles", "moire",
  "ribbon", "orchard", "loom", "eclipse", "hum", "fur", "lights", "quilt", "tapered", "crossing", "bars", "warp",
  "flywheel", "morph", "pursuit", "locket", "pelt", "choir", "tessellation", "saw", "lace", "vigil", "circle", "fault", "heart", "storm", "afternoon", "sigil", "candles", "breath",
  "campfire", "cloud", "blast", "incense", "gilt", "moonrise", "fireflies", "ink", "tide", "whales", "drums", "windbells",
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
/** How briskly one scene gives way to another (`settled`): asked to or let go, with another asked for already, and by itself with Reduce Motion. */
const GOES = 13;
const HURRIES = 45;
const MELTS = 3;
/** A scene's loudness goes there in a frame (`Play.loud`). */
const AT_ONCE = 1e6;
/** Seconds a scene has to itself before another is made ahead, and how much of each frame that may take, in ms. */
const SETTLES = 2;
const SPARE = 4;
/** How far off the next scene comes from as the last goes aside, as a share of the width. */
const COMES_FROM = 0.35;
/** How long the first scene takes to come through its picture, or out of the dark, in ms. */
const OPENS = 300;
/** Its picture, as it was first drawn the last time, for the next: shown by index.html before any script has come. */
const FIRST = "stimmy.first.3";
/** Phones are limited by pixel count, so never draw above twice base resolution. */
const MAX_PIXEL_RATIO = 2;

/** Whether the scene showing gives way to the next, `now`, all in seconds: not under a finger, nor soon after one. */
export function due(now: number, { shown, touched, down }: { readonly shown: number; readonly touched: number | undefined; readonly down: boolean }): boolean {
  return !down && now - shown >= STAYS && (touched === undefined || now - touched >= LINGERS);
}

/** Which scene is `by` from `at`, round the ends. */
export const placeFrom = (at: number, by: number, of: number = JOURNEY.length): number => (((at + by) % of) + of) % of;

/** How far a finger goes along the strip before it is a swipe, and at most to bring in the whole of the next scene, in CSS pixels. */
const SWIPES = 8;
const SPAN = 480;
/** The share of the way at which a scene let go goes on rather than back, once carried on for so long as fast as it was going, in ms. */
const ENOUGH = 0.3;
const CARRIES = 150;
/** Whether a swipe let go `gone` of the way, 0 to 1, moving on by `speed` of it a ms, brings the next scene in. */
export const goesOn = (gone: number, speed: number): boolean => gone + speed * CARRIES > ENOUGH;

/** Where something at `at`, moving by `speed` a second, is `seconds` later on its way to rest at `to`: the faster the larger `brisk`. */
export function settled(at: number, speed: number, to: number, brisk: number, seconds: number): { readonly at: number; readonly speed: number } {
  // Critically damped: it carries on as it was going, and does not swing.
  const off = at - to;
  const push = speed + brisk * off;
  const left = Math.exp(-brisk * seconds);
  return { at: to + (off + push * seconds) * left, speed: (speed - brisk * push * seconds) * left };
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
    const made = new THREE.WebGPURenderer({ canvas, antialias: false, alpha: false, depth: false });
    made.setClearColor(0x000000, 1);
    made.dithering = true;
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
    const { clientWidth: width, clientHeight: height } = canvas;
    const windowNow = `${width} ${height} ${devicePixelRatio}`;
    if (windowNow !== pacedFor) pace.reset();
    pacedFor = windowNow;
    const size = `${windowNow} ${pace.scale}`;
    if (size === sized || width === 0 || height === 0) return;
    sized = size;
    renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO) * pace.scale);
    renderer.setSize(width, height, false);
  };
  const strip = container.querySelector<HTMLElement>(".session-strip")!;
  /** A scene is whole above the strip, and goes on under it. */
  const room = () => ({ width: canvas.clientWidth, height: canvas.clientHeight - strip.offsetHeight, foot: strip.offsetHeight });
  // Its graphics start by themselves while the first scene is made.
  const starting = renderer.init();

  // ---- the scenes
  const making = (at: number): Pieces<Play> => {
    const scene = rooted(SCENES[JOURNEY[at]!]!.scene);
    // On their way before it is seen.
    for (const image of imagesIn(scene)) void wantImage(image);
    return creatingPlay(scene, player, { stage, camera, drawing, picture: () => picture }, room, () => lessMotion.matches, PATTERNS[JOURNEY[at]!]);
  };
  /** The scene timed, where the address asks for one (ui/frame-rate.ts). */
  const timed = timedScene();
  const frameRate = timed === undefined ? undefined : attachFrameRate(container);
  let at = Math.max(0, JOURNEY.indexOf(timed ?? ""));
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
  const name = container.querySelector<HTMLElement>(".session-name")!;
  const named = (place = at) => {
    if (container.dataset.scene === JOURNEY[place]) return;
    container.dataset.scene = JOURNEY[place];
    name.textContent = SCENES[JOURNEY[place]!]!.label;
  };
  named();
  /** Seconds the session has been in view, and when the scene showing came and was last touched. */
  let now = 0;
  let [shown, touched] = [0, undefined as number | undefined];
  /** How many scenes to go on by, or back, with the next frame. */
  let asked = 0;
  /** Where the finger swiping along the strip is, in CSS pixels from where it landed. */
  let pull: number | undefined;
  /**
   * One scene giving way to another, `by` places on: `from` is the picture going aside, `play` the one coming in, `gone`
   * how far of the way they are. A finger has it until it is let go, and it then goes on (1) or back (0).
   * `late`: how far the finger had gone before there was anything to move, made up for in a moment.
   */
  interface Turn {
    by: number;
    readonly from: Play;
    readonly was: typeof passing;
    gone: number;
    speed: number;
    to: 0 | 1 | undefined;
    late: number;
    readonly brisk: number;
  }
  let turn: Turn | undefined;
  /** How far a finger goes to bring in the whole of the next. */
  const span = () => Math.min(SPAN, canvas.clientWidth);
  /** The scene `turn` brings in, made and ready to be drawn under the picture. */
  const bring = (turn: Turn) => {
    const place = placeFrom(at, turn.by);
    // Once the picture is over it, or the wait for the next would be seen.
    waiting = true;
    const made = ahead.get(place)?.play !== undefined;
    const soon = (then: () => void) => requestAnimationFrame(made ? then : () => requestAnimationFrame(then));
    soon(() => {
      play = make(place);
      play.loud(0, AT_ONCE);
      turn.late = pull ?? 0;
      waiting = false;
    });
  };
  /** The scene `turn` brought in is not wanted after all: silent, and kept for when it is. */
  const takeBack = (turn: Turn) => {
    play.hand.releaseAll();
    play.loud(0, AT_ONCE);
    play.fade(1);
    const place = placeFrom(at, turn.by);
    ahead.set(place, { work: making(place), play, readied: true });
  };
  const change = (by: number, to: 1 | undefined, brisk = GOES) => {
    // Kept in the turn it was drawn in: a page's canvas has no picture later.
    [still.width, still.height] = [canvas.width, canvas.height];
    still.getContext("2d")!.drawImage(canvas, 0, 0);
    still.hidden = false;
    if (passing !== undefined) light.animate([{ opacity: light.style.opacity }, { opacity: 0 }], { duration: 300 });
    light.style.opacity = "0";
    finger.stop();
    play.hand.releaseAll();
    turn = { by, from: play, was: passing, gone: 0, speed: 0, to, late: 0, brisk };
    passing = undefined;
    lay(turn);
    bring(turn);
  };
  /** Both scenes and the name, where `turn` has them. */
  const lay = ({ by, gone }: Turn) => {
    const side = Math.sign(by);
    if (lessMotion.matches) still.style.opacity = String(1 - gone);
    else {
      // The next comes from less far, under the picture, whose edge is soft while there is something under it.
      still.style.transform = `translateX(${-side * gone * 100}%)`;
      canvas.style.transform = `translateX(${side * (1 - gone) * COMES_FROM * 100}%)`;
      const soft = Math.min(2 * gone, 0.3, (1 - COMES_FROM) * (1 - gone));
      still.style.maskImage = `linear-gradient(to ${side > 0 ? "left" : "right"}, transparent, #000 ${soft * 100}%)`;
      // The name goes out one side and the next comes in from the other.
      name.style.transform = `translateX(${side * (gone < 0.5 ? -gone : 1 - gone) * 120}px)`;
    }
    name.style.opacity = String(Math.abs(1 - 2 * gone));
    named(gone < 0.5 ? at : placeFrom(at, by));
  };
  /** The next scene has the canvas, or the one before has it again. */
  const over = () => {
    still.hidden = true;
    for (const one of [still, canvas, name]) one.removeAttribute("style");
    named();
    turn = undefined;
  };
  /** `turn`, `seconds` on: with the finger, or by itself once let go. False while another scene is made for it, the finger having gone the other way. */
  const follow = (turn: Turn, seconds: number): boolean => {
    if (turn.to === undefined && pull !== undefined) {
      if (Math.abs(pull) > SWIPES && Math.sign(pull) === Math.sign(turn.by)) {
        takeBack(turn);
        [turn.by, turn.gone] = [-turn.by, 0];
        lay(turn);
        bring(turn);
        return false;
      }
      turn.late *= Math.exp(-seconds / 0.05);
      turn.gone = Math.min(1, Math.max(0, (-Math.sign(turn.by) * (pull - turn.late)) / span()));
    } else {
      const to = turn.to ?? 0;
      const next = settled(turn.gone, turn.speed, to, asked !== 0 || pull !== undefined ? HURRIES : turn.brisk, seconds);
      turn.speed = next.speed;
      turn.gone = Math.abs(next.at - to) < 0.002 ? to : Math.min(1, Math.max(0, next.at));
    }
    turn.from.loud(1 - turn.gone, AT_ONCE);
    turn.from.fade(seconds);
    play.loud(turn.gone, AT_ONCE);
    lay(turn);
    return true;
  };
  /** `turn` has come to rest: one of the two is let go of. */
  const rest = (it: Turn) => {
    if (it.to === 1) {
      it.from.end();
      at = placeFrom(at, it.by);
      [shown, touched] = [now, undefined];
    } else {
      takeBack(it);
      play = it.from;
      play.loud(1, AT_ONCE);
      // One that was closing opens again.
      passing = it.was?.way === "closing" ? { way: "returning", gone: it.was.gone } : it.was;
      touched = now;
      pass(0);
    }
    over();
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
      named();
      play.loud(1, 1 / COMES);
      [shown, touched] = [now, undefined];
      passing = { way: "opening", gone: 1 };
      waiting = false;
      // Still, once it has gone back to its size.
      breathes.effect!.updateTiming({ iterations: 2 * Math.ceil((Number(breathes.currentTime) + 1) / 1400) });
    }, LIGHT * 1000);
  };
  /** The scene showing, `seconds` further on its way out or in. */
  const pass = (seconds: number, time?: number) => {
    if (passing === undefined) return play.frame(seconds, undefined, time);
    const { way } = passing;
    passing.gone = Math.min(1, Math.max(0, passing.gone + (way === "closing" ? seconds / CLOSES : -seconds / (way === "opening" ? COMES : RETURNS))));
    const { gone } = passing;
    light.style.opacity = String(lightAt(gone));
    play.frame(seconds, { ceremony: CEREMONIES[JOURNEY[at]!] ?? GATHERS, gone }, time);
    if (way === "closing" && gone === 1) meet();
    else if (way !== "closing" && gone === 0) passing = undefined;
  };
  /** The next scene is being made. */
  let waiting = false;
  // ---- touch
  const down = new Set<number>();
  const finger = createFirstGesture(container.querySelector<HTMLElement>("#firstGesture")!, { set: (...of) => play.hand.set(...of), read: (...of) => play.hand.read(...of), isHeld: (...of) => play.hand.isHeld(...of), releaseAll: () => play.hand.releaseAll() }, {
    touch: BINDINGS.touch,
    hit: (x, y) => play.on.hit(x, y),
    place: (name) => play.on.place(name),
    point: (where) => play.point(where),
    // One that plays itself shows how by that.
    aim: () => (SCENES[JOURNEY[at]!]!.performance === undefined ? play.aim() : undefined),
    answers: (name) => play.touch.answers(name),
    calm: () => lessMotion.matches,
    quiet: (quiet) => play.loud(quiet ? 0 : 1, quiet ? undefined : 1000),
  });
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, () => finger.stop(), { capture: true, passive: true });
  /** The scene showing played by itself, where it comes with how: from when it has come to rest until it is touched. */
  let performer: Performer | undefined;
  let performed: Play | undefined;
  const performs = (seconds: number) => {
    const { performance } = SCENES[JOURNEY[at]!]!;
    if (performed !== play) {
      performer?.stop();
      performed = play;
      performer = performance === undefined ? undefined : perform(performance, play.hand, () => play.on.place(performance.on));
    }
    // Not to be gone on from meanwhile.
    if (performer?.step(seconds) === true) touched = now;
  };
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
  /** Go `by` scenes on: with the next frame, or once the change under way is made, and as many as were asked for by then. */
  const ask = (by: 1 | -1) => {
    // In the light between two, the next is coming already.
    if (waiting && passing?.way === "closing" && by === 1) return;
    asked += by;
  };
  canvas.addEventListener("pointerdown", (event) => {
    down.add(event.pointerId);
    performer?.stop();
    touched = now;
    // One that is touched stays.
    if (passing?.way === "closing" && !waiting) {
      passing = { way: "returning", gone: passing.gone };
      play.loud(1, 1 / RETURNS);
    }
  });
  for (const type of ["pointerup", "pointercancel"] as const) window.addEventListener(type, (event) => {
    hands.delete(`pointer ${event.pointerId}`);
    if (down.delete(event.pointerId)) touched = now;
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
  const button = (into: Element, name: string, label: string, glyph: Parameters<typeof icon>[0]) => {
    const it = document.createElement("button");
    it.type = "button";
    it.className = name;
    it.title = label;
    it.setAttribute("aria-label", label);
    it.append(icon(glyph));
    into.append(it);
    return it;
  };
  button(container.querySelector(".session-room")!, "session-studio", "Studio", "edit").addEventListener("click", () => (location.href = studioAt().href));

  // ---- the strip under the scene: on, back, and its name, which goes with a finger along it
  const ways = new Map<Element, 1 | -1>([[button(strip, "session-previous", "Previous scene", "chev"), -1], [button(strip, "session-next", "Next scene", "chev"), 1]]);
  let swipe: { readonly id: number; readonly x: number; readonly on: 1 | -1 | undefined; swiping: boolean; readonly went: { readonly x: number; readonly at: number }[] } | undefined;
  /** When a finger last lifted from it: the click that may follow is the same press. */
  let lifted = -Infinity;
  strip.addEventListener("pointerdown", (event) => {
    if (swipe !== undefined || event.button !== 0) return;
    swipe = { id: event.pointerId, x: event.clientX, on: ways.get((event.target as Element).closest("button")!), swiping: false, went: [{ x: event.clientX, at: event.timeStamp }] };
    strip.setPointerCapture(event.pointerId);
  });
  strip.addEventListener("pointermove", (event) => {
    if (event.pointerId !== swipe?.id) return;
    swipe.went.push({ x: event.clientX, at: event.timeStamp });
    swipe.swiping ||= Math.abs(event.clientX - swipe.x) > SWIPES;
    if (swipe.swiping) pull = event.clientX - swipe.x;
  });
  for (const type of ["pointerup", "pointercancel"] as const) strip.addEventListener(type, (event) => {
    if (event.pointerId !== swipe?.id) return;
    const { swiping, on, went } = swipe;
    const far = pull ?? 0;
    [swipe, pull, lifted] = [undefined, undefined, event.timeStamp];
    if (!swiping) return void (type === "pointerup" && on !== undefined && ask(on));
    // How fast it was going as it let go: not at all, where it had stopped.
    const since = went.find(({ at }) => event.timeStamp - at < 80);
    const speed = since === undefined || event.timeStamp - since.at < 1 ? 0 : (went.at(-1)!.x - since.x) / (event.timeStamp - since.at) / span();
    const held = turn !== undefined && turn.to === undefined ? turn : undefined;
    const by = held === undefined ? (far < 0 ? 1 : -1) : (Math.sign(held.by) as 1 | -1);
    const goes = type === "pointerup" && goesOn((-by * far) / span(), -by * speed);
    // Let go before there was anything to move.
    if (held === undefined) return void (goes && ask(by));
    held.to = goes ? 1 : 0;
    held.speed = -by * speed * 1000;
  });
  // A key, or a screen reader: pressed with no finger.
  for (const [it, by] of ways) it.addEventListener("click", (event) => event.timeStamp - lifted > 500 && ask(by));

  // ---- each frame
  let last: number | undefined;
  const frame = (time: number) => {
    requestAnimationFrame(frame);
    // Away, or late for making a scene: the time is not the scene's.
    const gap = last === undefined ? 0 : (time - last) / 1000;
    const seconds = Math.min(0.1, gap);
    last = time;
    now += seconds;
    if (waiting || !drawable) return;
    const preparing = now - shown > SETTLES && turn === undefined && asked === 0 && pull === undefined && passing === undefined && prepare();
    // A frame that did more than draw says nothing of how fast this device draws.
    if (turn === undefined && passing === undefined && !preparing && pace.frame(gap * 1000)) sized = "";
    if (turn !== undefined && !follow(turn, seconds)) return;
    resize();
    finger.step(seconds);
    if (turn === undefined && passing === undefined) performs(seconds);
    pass(seconds, time);
    frameRate?.frame(time, pace.scale);
    if (turn !== undefined) {
      if (turn.to !== undefined && turn.gone === turn.to) rest(turn);
    } else if (asked !== 0) {
      const by = asked;
      asked = 0;
      change(by, 1);
    } else if (pull !== undefined) change(pull < 0 ? 1 : -1, undefined);
    else if (passing === undefined && due(now, { shown, touched, down: down.size > 0 })) {
      if (lessMotion.matches) change(1, 1, MELTS);
      else close();
    }
  };
  resize();
  play.frame(0);
  finger.start();
  const first = container.querySelector<HTMLImageElement>("#sessionFirst");
  if (timed === undefined) keepFirst(canvas);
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
  try { for (const old of ["stimmy.first", "stimmy.first.2"]) localStorage.removeItem(old); } catch { /* refused */ }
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
