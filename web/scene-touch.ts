// A touch on a running scene: which of its entities a point of the screen is on,
// and what the hand (web/ui/hand.ts) gives each of them as signals. The page of
// a scene (main.ts) and a session (play.ts) read a scene's touches the same way.

import { FINGER_FAR } from "../src/library/index.ts";
import { heardAnywhere, type LiveEntity, type Registry, type Scene, type Signal } from "../src/scene/index.ts";
import { BINDINGS, played } from "./bindings.ts";
import { foundIn } from "./found.ts";
import { cameraRest, type View } from "./render/view.ts";
import type { Surfaces } from "./surfaces.ts";
import type { GestureOptions } from "./ui/gestures.ts";
import type { Hand, Place } from "./ui/hand.ts";
import { createTwoFingers } from "./two-fingers.ts";
import { givenBy, twoInputs, wordOf, type Word } from "./vocabulary.ts";

/** Inputs given by the hand, as bound (web/bindings.ts). */
export const GESTURES = played(BINDINGS);
/** Whether a layout of it gives its slots a look by where it is touched (src/scene/touched.ts). */
export const followsTouch = (live: LiveEntity): boolean => (live.definition.reached?.touching.length ?? 0) > 0;

export interface SceneTouch {
  /** What the hand gives now. A `peek` leaves a tap as short as a frame for the step to hear. `chosen`: read whatever it hears, and `told` how strongly each input is held on it. `until`: only what the hand had done by then (web/ui/hand.ts). */
  signals(peek?: boolean, chosen?: string, told?: (input: string, value: number) => void, until?: number): Signal[];
  /** The entities that hear where a finger is, or what is touched. */
  hearing(where: { readonly on: string; readonly across: string; readonly up: string }): string[];
  /** A finger at (`x`, `y`) from the middle of `name`, in the scene's pixels, as it hears it. */
  fingerAt(finger: NonNullable<Word["finger"]>, name: string, by: string, value: number, x: number, y: number): Signal[];
  /** Which of a tap and a hold on it do anything. */
  answers(name: string): { readonly tap: boolean; readonly hold: boolean };
  /** What a point of the screen is on, for gestures: the scene seen as `view` has it, those `shown` says no to left out. */
  onScreen(view: () => View, shown: (name: string) => boolean): Required<Pick<GestureOptions, "hit" | "place" | "beside">>;
}

export function createSceneTouch(world: Scene, registry: Registry, surfaces: Surfaces, hand: Hand): SceneTouch {
  const reachNow = (name: string) => surfaces.reach(name);
  const hearing = (where: { readonly on: string; readonly across: string; readonly up: string }): string[] => Object.keys(world.entities).filter((name) => [where.on, where.across, where.up].some((input) => world.entities[name]!.hears.includes(input)));
  function fingerAt(finger: NonNullable<Word["finger"]>, name: string, by: string, value: number, x: number, y: number): Signal[] {
    const far = (v: number) => Math.min(1, Math.max(-1, v / FINGER_FAR));
    return [{ input: finger.on, value, to: [name], by }, { input: finger.across, value: far(x) * value, to: [name], by }, { input: finger.up, value: far(-y) * value, to: [name], by }];
  }
  const twoFingers = createTwoFingers();
  /** Whether anything goes to what a tap or a hold touches. */
  const goesTo = (input: string): boolean => {
    const { finds } = input === BINDINGS.touch.tap || input === BINDINGS.touch.hold ? wordOf(BINDINGS.touch.tap) ?? {} : {};
    return finds !== undefined && hearing(finds).length > 0;
  };
  /** What a touch at `place` on `name` finds, as each of `going` hears it: from its own middle, or, for the scene's camera, from where that rests. */
  function foundBy(finds: NonNullable<Word["finds"]>, name: string, by: string, place: { readonly x: number; readonly y: number }, going: readonly string[]): Signal[] {
    const live = world.entities[name]!;
    const found = foundIn(live.definition, place, surfaces.places(name), registry);
    return going.flatMap((to) => {
      const on: Signal = { input: finds.on, value: 1, to: [to], by };
      if (found === undefined) return [on];
      const rest = to === world.root ? cameraRest(world.entities[to]!.definition, registry) : { x: 0, y: 0 };
      const far = (v: number) => Math.min(1, Math.max(-1, v / FINGER_FAR));
      const x = world.placed[name]!.x + found.x - world.placed[to]!.x - rest.x;
      const y = world.placed[name]!.y + found.y - world.placed[to]!.y - rest.y;
      return [on, { input: finds.thing, value: 1, to: [to], by }, { input: finds.across, value: far(x), to: [to], by }, { input: finds.up, value: far(-y), to: [to], by }];
    });
  }
  /** Which entities hear any of what a hand's `input` gives. */
  const heard = (input: string) => {
    const said = [...givenBy(input), ...Object.values(wordOf(input)?.lands ?? {})];
    return { said, by: (entity: LiveEntity) => followsTouch(entity) || said.some((one) => entity.hears.includes(one)) };
  };
  /** Whether it is heard past what is touched: anywhere in the scene, or by what goes to a touch. */
  const elsewhere = (input: string, said: readonly string[]) => goesTo(input) || said.some((one) => heardAnywhere(one, world.inputs) && Object.values(world.entities).some((entity) => entity.hears.includes(one)));

  return {
    signals(peek = false, chosen, told, until) {
      const signals: Signal[] = [];
      for (const [name, live] of Object.entries(world.entities)) {
        const two = twoInputs().filter(([input]) => live.hears.includes(input));
        /** Where each finger on it is now. */
        const fingers = new Map<string, Place>();
        // What it hears: its parameters, and what its feeds read (a tap, a hold).
        for (const input of GESTURES) {
          const { said, by: heardBy } = heard(input);
          // What others hear of a hand on this one: what the scene hears anywhere, and where a finger is.
          const { finger } = wordOf(input) ?? {};
          const following = finger === undefined ? [] : hearing(finger);
          const past = following.length > 0 || elsewhere(input, said);
          const root = world.root !== undefined && heardBy(world.entities[world.root]!);
          // The chosen entity's hand is read whatever it hears: what it remembers shows it (ui/history.ts).
          if (!heardBy(live) && !root && !past && name !== chosen && two.length === 0) continue;
          const holds = hand.read(name, input, peek, until);
          if (two.length > 0) for (const { owner, place, way } of holds) {
            const now = way?.at ?? (fingers.has(owner) ? undefined : place);
            if (now !== undefined) fingers.set(owner, now);
          }
          if (name === chosen) told?.(input, Math.max(0, ...holds.map((hold) => hold.value)));
          // The root stands for the whole scene, so it hears a hand anywhere in it.
          const to = root && name !== world.root ? [name, world.root!] : [name];
          if (holds.length === 0) signals.push({ input, value: 0, to });
          for (const { owner, value, place } of holds) signals.push({ input, value, to, by: owner, ...(place === undefined ? {} : { place }) });
          // A tap gives where it landed: from the middle of what it is on to its edge.
          const lands = wordOf(input)?.lands;
          if (lands !== undefined) {
            const reach = Math.max(reachNow(name), 1);
            const within = (v: number) => Math.min(1, Math.max(-1, v / reach));
            for (const { owner, place } of holds) if (place !== undefined) signals.push({ input: lands.across, value: within(place.x), to, by: owner, place }, { input: lands.up, value: within(-place.y), to, by: owner, place });
          }
          // And in the scene's pixels, for a formula that reads them.
          const spot = wordOf(input)?.spot;
          if (spot !== undefined && (live.hears.includes(spot.across) || live.hears.includes(spot.up))) {
            const far = (v: number) => Math.min(1, Math.max(-1, v / FINGER_FAR));
            for (const { owner, place } of holds) if (place !== undefined) signals.push({ input: spot.across, value: far(place.x), to, by: owner, place }, { input: spot.up, value: far(-place.y), to, by: owner, place });
          }
          // A flick gives which way it went, as far as it is strong.
          const flies = wordOf(input)?.flies;
          if (flies !== undefined) for (const { owner, value, place, way } of holds) {
            if (way === undefined) continue;
            const from = { to, by: owner, ...(place === undefined ? {} : { place }) };
            signals.push({ input: flies.across, value: way.across * value, ...from }, { input: flies.up, value: way.up * value, ...from });
          }
          // What is touched, for what goes to it wherever it is (found.ts): as long as the touch lasts, tapped or held.
          const { finds } = wordOf(input === BINDINGS.touch.hold ? BINDINGS.touch.tap : input) ?? {};
          if (finds !== undefined) {
            const going = holds.length === 0 ? [] : hearing(finds);
            for (const { owner, place } of going.length === 0 ? [] : holds) signals.push(...foundBy(finds, name, owner, place ?? { x: 0, y: 0 }, going));
          }
          // A drag gives where it is and how fast it goes too, as far as it is strong (a loop fading).
          const path = wordOf(input)?.path;
          if (path !== undefined) for (const { owner, value, place, way } of holds) {
            if (way === undefined) continue;
            const from = { to, by: owner, ...(place === undefined ? {} : { place }) };
            signals.push({ input: path.across, value: way.across * value, ...from }, { input: path.up, value: way.up * value, ...from }, { input: path.speed, value: way.speed * value, ...from });
            if (finger === undefined) continue;
            const { x, y } = way.at ?? { x: way.across * reachNow(name), y: -way.up * reachNow(name) };
            for (const other of following) {
              const off = { x: world.placed[name]!.x - world.placed[other]!.x, y: world.placed[name]!.y - world.placed[other]!.y };
              signals.push(...fingerAt(finger, other, owner, value, x + off.x, y + off.y));
            }
          }
        }
        if (two.length > 0) {
          const now = twoFingers(name, fingers);
          if (now !== undefined) for (const [input, what] of two) signals.push({ input, value: what === "on" ? 1 : now[what], to: [name] });
        }
      }
      return signals;
    },
    hearing,
    fingerAt,
    answers(name) {
      const does = (input: string) => {
        const { said, by } = heard(input);
        return by(world.entities[name]!) || (world.root !== undefined && by(world.entities[world.root]!)) || elsewhere(input, said);
      };
      return { tap: does(BINDINGS.touch.tap), hold: does(BINDINGS.touch.hold) };
    },
    onScreen: (view, shown) => ({
      // Where an entity is on screen, and how far it reaches: for how near its centre a touch landed.
      place: (name) => {
        const { x, y, scale } = view();
        const at = world.placed[name]!;
        return { x: x + at.x * scale, y: y + at.y * scale, reach: Math.max(reachNow(name) * scale, 1), scale };
      },
      hit: (x, y) => {
        // Where each entity is on screen: the scene's origin plus its position. A
        // small one is still easy to touch. Where two overlap, the nearer centre wins.
        const { scale, ...centre } = view();
        let hit: string | undefined;
        let nearest = Infinity;
        for (const name in world.entities) {
          if (name === world.root || !shown(name)) continue;
          const reach = Math.max(reachNow(name) * scale + 12, 44);
          const at = world.placed[name]!;
          const distance = Math.hypot(x - centre.x - at.x * scale, y - centre.y - at.y * scale);
          if (distance <= reach && distance < nearest) [hit, nearest] = [name, distance];
        }
        return hit;
      },
      // Beside everything, a finger is still one to follow: the nearest that does.
      beside: (x, y) => {
        const { finger } = wordOf(BINDINGS.touch.drag ?? "") ?? {};
        const { scale, ...centre } = view();
        const far = (name: string) => Math.hypot(x - centre.x - world.placed[name]!.x * scale, y - centre.y - world.placed[name]!.y * scale);
        return finger === undefined ? undefined : hearing(finger).filter((name) => name !== world.root && shown(name)).sort((a, b) => far(a) - far(b))[0];
      },
    }),
  };
}
