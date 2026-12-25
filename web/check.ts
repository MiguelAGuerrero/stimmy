// A scene played by a clock of its own and its picture taken: the page that
// `npm run scene` (check/scene.ts) opens at each size (docs/scene-check.md). It
// is the scene as a session plays it (play.ts), touched where a session's
// finger would. Each touch is compared with the same scene left alone for as
// long, so what a scene does by itself is not taken for its answer.

import * as THREE from "three/webgpu";
import { LIBRARY, soundOfNumber } from "../src/library/index.ts";
import { createScene } from "../src/scene/index.ts";
import { createPlayer } from "./audio/player.ts";
import { isPlain, timbreOf } from "./audio/timbres.ts";
import { BINDINGS, strengthOf } from "./bindings.ts";
import { createPlay, type Play } from "./play.ts";
import { drawScene } from "./render/draw.ts";
import { createPicture, type Picture } from "./render/effects.ts";
import { imagesIn, wantImage } from "./render/images.ts";
import { rooted, SCENES } from "./scenes/index.ts";
import { PATTERNS } from "./session.ts";
import { HOLD_AFTER, measureTouch } from "./ui/gestures.ts";

/** The seconds between frames, how long a scene is left before it is touched, and the seconds drawn before a picture, for what an effect remembers. */
const FRAME = 1 / 30;
const BEFORE = 2.5;
const REMEMBERS = 0.7;
/** How high a session's strip is, which a scene goes on under. */
const FOOT = 56;
/** How far across a drag goes, a share of the shorter side, and in how many seconds. */
const DRAGS = 0.35;
const DRAG_TAKES = 0.8;
/** What is compared is this wide; how different a point is before it counts, of 255; and how near the finger is near, a share of the shorter side. */
const COMPARED = 320;
const DIFFERS = 10;
const NEAR = 0.16;

/** What is done to it, and when its picture is taken, in seconds from the touch. */
const TAKES = { "left alone": 0.4, tapped: 0.4, held: 1.8, dragged: DRAG_TAKES } as const;
export type Take = keyof typeof TAKES;

export interface Taken {
  readonly take: Take;
  readonly picture: string;
  /** Where the finger is, as a share of the picture. */
  readonly at?: { readonly x: number; readonly y: number };
  /** The share of the picture, and of what is near the finger, that is not as it would have been. */
  readonly all?: number;
  readonly near?: number;
}

// Its clock is the page's, moved on with each frame: a voice with no audio to
// sound on plays by that, unheard, and what goes by how loud it is moves as it
// would. Never back, as what is drawn is kept by when it was.
let clock = performance.now();
performance.now = () => clock;
const beats = new Map<number, () => void>();
let beating = 0;
Object.assign(window, {
  setInterval: (beat: () => void) => (beats.set(++beating, beat), beating),
  clearInterval: (id: number) => void beats.delete(id),
});
const tick = () => {
  clock += FRAME * 1000;
  for (const beat of [...beats.values()]) beat();
};

/** The sounds of a voice's own, made before it is played: else it waits for them. */
function makeSounds(it: unknown): void {
  if (typeof it !== "object" || it === null) return;
  const { kind, properties } = it as { kind?: unknown; properties?: Record<string, unknown> };
  if (kind === "voice") {
    const wave = properties?.wave as { rest?: number } | number | undefined;
    const sound = soundOfNumber((typeof wave === "object" ? wave.rest : wave) ?? 1);
    if (!isPlain(sound)) timbreOf(sound);
  }
  Object.values(it).forEach(makeSounds);
}

const canvas = document.querySelector("canvas")!;
const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, alpha: false, depth: false });
renderer.setClearColor(0x000000, 1);
renderer.dithering = true;
await renderer.init();
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight, false);
const stage = new THREE.Scene();
const camera = new THREE.OrthographicCamera();
camera.position.z = 1;
const drawing = drawScene(stage);
const player = createPlayer();
const room = () => ({ width: innerWidth, height: innerHeight - FOOT, foot: FOOT });

/** Seconds drawn before a picture: more than the frame itself only where an effect remembers the last ones. */
const drawnFor = (name: string): number => (Object.values(SCENES[name]!.scene.entities).some(({ definition }) => Object.values(definition.effects ?? {}).some(({ kind }) => kind === "trails")) ? REMEMBERS : 1.5 * FRAME);

/** The scene run afresh to its touch, and on; `seen` is given it at each of `ends`, in seconds from then. */
function run(name: string, touch: ((play: Play) => (t: number) => void) | undefined, ends: readonly number[], seen: (end: number) => void): void {
  let picture: Picture | undefined;
  // What the last run left on the canvas would show past what this one draws.
  renderer.setRenderTarget(null);
  renderer.setScissorTest(false);
  renderer.clear();
  const made = createPicture(renderer);
  const unseen: Picture = { ...made, render: () => {} };
  const play = createPlay(rooted(SCENES[name]!.scene), player, { stage, camera, drawing, picture: () => picture ?? unseen }, room, () => false, PATTERNS[name]);
  let act: ((t: number) => void) | undefined;
  const drawn = drawnFor(name);
  const last = Math.round((BEFORE + Math.max(...ends)) / FRAME);
  for (let k = 1; k <= last; k++) {
    const t = k * FRAME - BEFORE;
    const end = ends.find((it) => Math.abs(it - t) < FRAME / 2);
    if (t >= 0) (act ??= touch?.(play) ?? (() => {}))(t);
    // Drawn only where it is to be seen, soon.
    picture = ends.some((it) => t <= it + FRAME / 2 && t > it - drawn) ? made : undefined;
    tick();
    play.frame(FRAME);
    if (end !== undefined) seen(end);
  }
  play.end();
  made.dispose();
}

/** A finger where a session's would press, and what it is doing `t` seconds on. */
function finger(play: Play, take: Take, told: (at: { x: number; y: number }) => void): (t: number) => void {
  const { tap, hold, drag, strength } = BINDINGS.touch;
  const from = play.aim() ?? { x: innerWidth / 2, y: (innerHeight - FOOT) / 2 };
  const landed = play.point(from);
  const touched = play.on.hit(landed.x, landed.y);
  const entity = touched ?? play.on.beside(landed.x, landed.y);
  told(from);
  if (entity === undefined) return () => {};
  const place = play.on.place(entity);
  const on = { x: (landed.x - place.x) / place.scale, y: (landed.y - place.y) / place.scale };
  const value = strengthOf(strength, measureTouch({ landed, entity: place }));
  const give = (input: string, down: boolean) => {
    if (touched !== undefined) play.hand.set(entity, input, "finger", down, value, on);
  };
  const clamp = (v: number) => Math.min(1, Math.max(-1, v));
  const far = DRAGS * Math.min(innerWidth, innerHeight);
  give(tap, true);
  let held = false;
  return (t) => {
    if (take === "tapped" && t > 0.1) give(tap, false);
    if (take !== "tapped" && t >= HOLD_AFTER && !held) {
      held = true;
      give(tap, false);
      give(hold, true);
    }
    if (take !== "dragged" || drag === undefined || t <= 0) return;
    // To the side with more room.
    const x = from.x + (from.x < innerWidth / 2 ? 1 : -1) * far * Math.min(1, t / DRAG_TAKES);
    const now = play.point({ x, y: from.y });
    told({ x, y: from.y });
    play.hand.set(entity, drag, "finger", true, 1, on, { across: clamp((now.x - place.x) / place.reach), up: clamp((place.y - now.y) / place.reach), speed: 0.5, at: { x: (now.x - place.x) / place.scale, y: (now.y - place.y) / place.scale } });
  };
}

/** The picture now, small, to compare. */
function small(): ImageData {
  const it = new OffscreenCanvas(COMPARED, Math.round((COMPARED * canvas.height) / canvas.width));
  const to = it.getContext("2d")!;
  to.drawImage(canvas, 0, 0, it.width, it.height);
  return to.getImageData(0, 0, it.width, it.height);
}
/** The share of two pictures that differs: of all, and of what is near `at`. */
function differs(a: ImageData, b: ImageData, at: { x: number; y: number }): { all: number; near: number } {
  const reach = NEAR * Math.min(a.width, a.height);
  let [all, near, round] = [0, 0, 0];
  for (let y = 0, o = 0; y < a.height; y++) for (let x = 0; x < a.width; x++, o += 4) {
    const other = Math.max(Math.abs(a.data[o]! - b.data[o]!), Math.abs(a.data[o + 1]! - b.data[o + 1]!), Math.abs(a.data[o + 2]! - b.data[o + 2]!)) >= DIFFERS ? 1 : 0;
    all += other;
    if (Math.hypot(x - at.x * a.width, y - at.y * a.height) > reach) continue;
    round++;
    near += other;
  }
  return { all: all / (a.width * a.height), near: near / Math.max(1, round) };
}

async function take(name: string): Promise<Taken[]> {
  const { scene } = SCENES[name]!;
  // Long after the last scene, whose images then make room.
  clock += 10_000;
  // As it is made, what its components bring with it too.
  for (const { definition } of Object.values(createScene(rooted(scene), LIBRARY).entities)) makeSounds(definition);
  await Promise.all(imagesIn(scene).map((image) => wantImage(image)));
  const alone = new Map<number, ImageData>();
  const taken: Taken[] = [];
  const picture = () => canvas.toDataURL("image/jpeg", 0.9);
  run(name, undefined, [...new Set(Object.values(TAKES))], (end) => {
    alone.set(end, small());
    if (end === TAKES["left alone"]) taken.push({ take: "left alone", picture: picture() });
  });
  for (const [take, end] of Object.entries(TAKES).slice(1) as [Take, number][]) {
    let at = { x: 0, y: 0 };
    run(name, (play) => finger(play, take, (now) => (at = { x: now.x / innerWidth, y: now.y / innerHeight })), [end], () => taken.push({ take, picture: picture(), at, ...differs(small(), alone.get(end)!, at) }));
  }
  return taken;
}
Object.assign(window, { take });
