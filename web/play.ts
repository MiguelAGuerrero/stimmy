// A scene played, and no more: run, drawn, touched and heard, with nothing of
// the editor. A session (session.ts) makes one for each scene it shows and
// lets go of the last; they share its renderer, its drawing and its audio.
// The page of a scene, with the editor round it, is main.ts.

import type * as THREE from "three/webgpu";
import { LIBRARY } from "./library.ts";
import { finish, type Pieces } from "../src/core/index.ts";
import { creatingScene, exposedInto, stepScene, type SceneDefinition, type Signal } from "../src/scene/index.ts";
import { createPlayedVoices, heardLate } from "./audio/played.ts";
import { createVoices } from "./audio/voices.ts";
import type { Player } from "./audio/player.ts";
import { BINDINGS } from "./bindings.ts";
import { perform, type Ceremony } from "./ceremony.ts";
import { effectsNow, type Picture } from "./render/effects.ts";
import type { SceneDrawing } from "./render/draw.ts";
import { softness } from "./render/shapes.ts";
import { createLandings } from "./landings.ts";
import { cameraNow, seenAt, seenThrough, unturned, type View } from "./render/view.ts";
import { lyingScale, sessionScale, standingScale } from "./room.ts";
import { createSceneTouch, type SceneTouch } from "./scene-touch.ts";
import { chordAt } from "./sources/harmony.ts";
import { STEP, stepsFor } from "./stepper.ts";
import { createSurfaces } from "./surfaces.ts";
import { SHOWN_BY } from "./ui/first-gesture.ts";
import type { GestureOptions } from "./ui/gestures.ts";
import { createHand, type Hand } from "./ui/hand.ts";
import { harmonyOf, lagInput, useInputs } from "./vocabulary.ts";
import { createVoiceTouch } from "./voice-touch.ts";

/** How fast its loudness goes to what it is asked for, a second, unless told. */
const HUSHES = 6;

/** What every scene of a session is drawn with. */
export interface DrawnWith {
  readonly stage: THREE.Scene;
  readonly camera: THREE.OrthographicCamera;
  readonly drawing: SceneDrawing;
  readonly picture: () => Picture;
}

export interface Play {
  readonly hand: Hand;
  readonly touch: SceneTouch;
  /** What a point of the screen is on. */
  readonly on: Required<Pick<GestureOptions, "hit" | "place" | "beside">>;
  /** The view, straight where its camera turns it. */
  point(at: { readonly x: number; readonly y: number }): { x: number; y: number };
  /** Where to press to show what it does (ui/first-gesture.ts), on what is nearest the middle and answers. */
  aim(): { x: number; y: number } | undefined;
  /** Compile what drawing it needs, before it is shown. What is drawn is another's: to be drawn again before it is seen. */
  ready(): Promise<void>;
  /** `seconds` went by: it is run that far, drawn, and heard. `leaving`: how it closes, and how far of the way it is (0 whole, 1 gone). `now`: when this is, in the page's milliseconds, for a touch to be heard at the step it landed. */
  frame(seconds: number, leaving?: { readonly ceremony: Ceremony; readonly gone: number }, now?: number): void;
  /** Only heard, as it was left: it is going. */
  fade(seconds: number): void;
  /** How loud it is to be, 0 to 1, going there by `rate` a second. */
  loud(to: number, rate?: number): void;
  /** Whether it has sound that waits for a touch to be allowed. */
  readonly waits: boolean;
  /** Done with. */
  end(): void;
}

/** What a scene is drawn in, in CSS pixels: the room it is whole in, and how much more is under that, which it only goes on into. */
export interface Room {
  readonly width: number;
  readonly height: number;
  readonly foot: number;
}

/** `room`: how much there is to draw in. `calm`: Reduce Motion. `tall`: it is all pattern, so high, and fills the window, lying on its side in a wide one. */
export function createPlay(definition: SceneDefinition, player: Player, drawn: DrawnWith, room: () => Room, calm: () => boolean, tall?: number): Play {
  return finish(creatingPlay(definition, player, drawn, room, calm, tall));
}

/** The same, a piece at a time: while another is played, its inputs to be used again after each (`useInputs`, vocabulary.ts). */
export function* creatingPlay(definition: SceneDefinition, player: Player, drawn: DrawnWith, room: () => Room, calm: () => boolean, tall?: number): Pieces<Play> {
  const world = yield* creatingScene(definition, LIBRARY);
  // Its first step ties its nodes together, which every other then uses.
  stepScene(world, [], STEP);
  yield;
  const surfaces = createSurfaces(world, world.registry);
  const hand = createHand();
  // Read here for what it is now; and again before each step, as another scene may have been read since.
  useInputs(world.inputs);
  const touch = createSceneTouch(world, world.registry, surfaces, hand);
  const chordNow = () => {
    const its = harmonyOf();
    const chord = its === undefined ? undefined : chordAt(its.harmony, world.beat.at);
    return its === undefined || chord === undefined ? undefined : { input: its.input, key: its.harmony.key, chord };
  };
  const all = () => true;
  const voices = createVoices(() => player.current());
  const played = createPlayedVoices(() => player.current(), () => undefined, () => world.beat.period, chordNow, world.beat);
  const voiceTouch = createVoiceTouch({ world, registry: world.registry, surfaces, played, touch: BINDINGS.touch, playing: all, paused: () => false, shown: all });

  const rootValues: Record<string, number> = {};
  /** Turned on its side, a pattern reaches every edge of a window wider than it is high. */
  const lies = () => {
    const { width, height, foot } = room();
    return tall !== undefined && width > height + foot;
  };
  /** How large its pixel is drawn, before its camera. */
  const size = () => {
    const { width, height, foot } = room();
    if (lies()) return lyingScale(width, height + foot, tall!);
    return tall === undefined ? sessionScale(width, height) : standingScale(width, height + foot, tall);
  };
  const view = (): View => {
    const { width, height, foot } = room();
    const root = world.root;
    const camera = root === undefined || calm() ? undefined : cameraNow(world.entities[root]!.definition, exposedInto(world, root, rootValues), world.placed[root]!, world.registry);
    // A pattern goes on under the foot as over it.
    const middle = { x: width / 2, y: (tall === undefined ? height : height + foot) / 2, scale: size() };
    if (!lies()) return seenThrough(middle, camera);
    const { x, y, zoom, turn } = camera ?? { x: 0, y: 0, zoom: 1, turn: 0 };
    return seenThrough(middle, { x, y, zoom, turn: turn + Math.PI / 2 });
  };
  const point = (at: { readonly x: number; readonly y: number }) => unturned(view(), at);
  const on = touch.onScreen(view, all);

  const landed = createLandings(world);
  /** One step, the hand as it was `until` then; `at`: when it is. Both in the page's milliseconds. */
  const step = (until?: number, at?: number) => {
    world.beat.late = heardLate(player.current());
    const signals: Signal[] = [...landed(touch.signals(false, undefined, undefined, until)), ...voiceTouch.signals()];
    const sounding = chordNow();
    if (sounding !== undefined) signals.push({ input: sounding.input, value: sounding.chord.lean });
    const lag = lagInput();
    if (lag !== undefined) signals.push({ input: lag, value: voices.lag });
    // The finger that shows what a touch does plays no voice.
    voiceTouch.step(signals.filter(({ by }) => by !== SHOWN_BY));
    for (const event of stepScene(world, signals, STEP).events) voices.strike(world, event, undefined, landed.now ? undefined : at);
  };
  let [loudness, asked, rate] = [0, 1, HUSHES];
  const sound = (seconds: number) => {
    loudness += Math.max(-rate * seconds, Math.min(rate * seconds, asked - loudness));
    voices.loud(loudness);
    played.loud(loudness);
    voices.sync(world);
    voiceTouch.sync();
  };

  /** What it is drawn with, brought up to date with it: its camera and its shapes. */
  const arrange = () => {
    surfaces.fresh();
    const { stage, camera, drawing } = drawn;
    const { width, height, foot } = room();
    const { x, y, scale, turn } = view();
    [camera.left, camera.right, camera.top, camera.bottom] = [-x / scale, (width - x) / scale, y / scale, (y - height - foot) / scale];
    camera.rotation.z = turn;
    camera.updateProjectionMatrix();
    softness.value = size() / scale;
    drawing.calm = calm();
    drawing.sync(world);
    const root = world.root;
    return [stage, camera, root === undefined ? [] : effectsNow(world.entities[root]!.definition, exposedInto(world, root, rootValues), world.placed[root]!, world.registry), drawing] as const;
  };

  let carry = 0;
  return {
    hand,
    touch,
    on,
    point,
    aim() {
      const { width, height } = room();
      const now = view();
      const off = (at: { x: number; y: number }) => Math.hypot(at.x - width / 2, at.y - height / 2);
      return Object.keys(world.entities).filter((name) => name !== world.root).map((name) => {
        const middle = seenAt(now, world.placed[name]!);
        // Beside its middle, so what answers is not hidden under it.
        const share = Math.min(1, (surfaces.reach(name) * now.scale) / 130);
        return { middle, at: { x: middle.x + 52 * share, y: middle.y + 40 * share } };
      }).sort((a, b) => off(a.middle) - off(b.middle)).map(({ at }) => at).find((at) => {
        const landed = point(at);
        const name = at.x > 40 && at.x < width - 40 && at.y > 60 && at.y < height - 40 ? on.hit(landed.x, landed.y) : undefined;
        const does = name === undefined ? undefined : touch.answers(name);
        return does !== undefined && (does.tap || does.hold);
      });
    },
    ready: () => drawn.picture().ready(arrange),
    frame(seconds, leaving, now) {
      useInputs(world.inputs);
      surfaces.fresh();
      const next = stepsFor(carry, seconds);
      carry = next.carry;
      for (let k = 0; k < next.steps; k++) {
        const at = now === undefined ? undefined : now - (carry + (next.steps - 1 - k) * STEP) * 1000;
        step(k === next.steps - 1 ? undefined : at, at);
      }
      const [stage, camera, effects, drawing] = arrange();
      let shown: Pick<SceneDrawing, "lit" | "ops"> = drawing;
      if (leaving !== undefined) {
        // About the middle of the room, wherever the scene's camera is.
        const { width, height } = room();
        const seen = view();
        const middle = unturned(seen, { x: width / 2, y: height / 2 });
        shown = perform(stage, drawing, leaving.ceremony, leaving.gone, { x: (middle.x - seen.x) / seen.scale, y: (seen.y - middle.y) / seen.scale });
      }
      drawn.picture().render(stage, camera, effects, shown, seconds);
      sound(seconds);
    },
    fade: sound,
    loud(to, by = HUSHES) {
      [asked, rate] = [to, by];
    },
    get waits() {
      return voices.waiting || (player.current()?.state !== "running" && voiceTouch.any);
    },
    end() {
      hand.releaseAll();
      voices.sync(world, () => false);
      played.sync([]);
    },
  };
}
