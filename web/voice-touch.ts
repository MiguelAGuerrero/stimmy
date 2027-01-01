// Which voices a touch plays (docs/voices-plan.md): every played voice of the
// scene (web/ui/voices.ts), brought up to date each frame, and told each step
// who touches it. In Play those shown are heard; in Edit, the one played from
// its view (web/ui/voice-view.ts), and those of what is tried.
//
// A finger, a pad and a loop say where they are, so of the voices on one
// entity's shapes the one on the shape nearest the touch answers, and any on
// the whole of it; what says no place (a key, a sound's marks, the metronome)
// plays them all.

import { componentProperties, type ComponentPlace, type EntityDefinition, type LiveEntity, type Registry, type Scene, type Signal } from "../src/scene/index.ts";
import type { PlayedVoices, VoiceNow } from "./audio/played.ts";
import type { Bindings } from "./bindings.ts";
import { inPart, type Play, type Slot, type Touch } from "./sources/voice.ts";
import type { Heard } from "./sources/on-sound.ts";
import type { Surfaces } from "./surfaces.ts";
import { playedVoicesOf, VOICE_GIVES, voiceInput, wayTo, type VoiceGives } from "./ui/voices.ts";
import { wordOf } from "./vocabulary.ts";

export interface VoiceTouchHooks {
  readonly world: Scene;
  readonly registry: Registry;
  /** Where its shapes are, this frame. */
  readonly surfaces: Surfaces;
  readonly played: PlayedVoices;
  readonly touch: Bindings["touch"];
  /** Whether the scene is played, rather than edited; and whether it is held. */
  readonly playing: () => boolean;
  readonly paused: () => boolean;
  readonly shown: (entity: string) => boolean;
  /** In Edit, whether a voice of `entity` on `on` (the whole of it, if not given) is of what is tried: played by a touch, as in Play. */
  readonly tried?: (entity: string, on: string | undefined) => boolean;
}

export interface VoiceTouch {
  /** Every voice as it is now: once a frame. */
  sync(): void;
  /** Who touches each: once a step. */
  step(signals: readonly Signal[]): void;
  /** What each voice is sounding, for the links that hear it. */
  signals(): Signal[];
  /** Where each of the person's sounds a voice plays is. */
  heads(): Map<string, Heard>;
  /** A voice played from its view, or let go: all of it, or one part alone (at rest, without a touch). */
  press(key: string, touch: Touch | undefined, alone?: Slot): void;
  readonly active: boolean;
  /** Whether the scene has any to hear. */
  readonly any: boolean;
}

export const voiceKey = (entity: string, voice: string): string => `${entity}\u0000${voice}`;

/** At most this many voices sound while nothing touches them. */
const MOST_RESTING = 8;
const share = (v: number) => Math.max(-1, Math.min(1, v));

/** Where a voice's shape is on its entity: its middle, how far it reaches, and how far a point is from its edge. */
interface Target {
  readonly x: number;
  readonly y: number;
  readonly reach: number;
  readonly from: (x: number, y: number) => number;
}
/** The components of `definition` that are `target`, or in it: the same for as long as it is not edited. */
const inTarget = new WeakMap<EntityDefinition, Map<string, readonly string[]>>();
/** `target` as it is laid out now: all a group made, or all a shape holds, as one. Undefined where nothing of it is seen. */
export function targetIn(definition: EntityDefinition, target: string, places: Readonly<Record<string, ComponentPlace>>): Target | undefined {
  let byTarget = inTarget.get(definition);
  if (byTarget === undefined) inTarget.set(definition, (byTarget = new Map()));
  let names = byTarget.get(target);
  if (names === undefined) byTarget.set(target, (names = componentsIn(definition, target, Object.keys(places))));
  const its = names.map((name) => places[name]!).filter((place) => place.reach > 0);
  if (its.length === 0) return undefined;
  const [x0, x1] = [Math.min(...its.map((p) => p.x - p.reach)), Math.max(...its.map((p) => p.x + p.reach))];
  const [y0, y1] = [Math.min(...its.map((p) => p.y - p.reach)), Math.max(...its.map((p) => p.y + p.reach))];
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, reach: Math.max(1, (x1 - x0) / 2, (y1 - y0) / 2), from: (x, y) => Math.min(...its.map((p) => Math.hypot(x - p.x, y - p.y) - p.reach)) };
}
/** Those of `names` that are `target`, or in it. */
export function componentsIn(definition: EntityDefinition, target: string, names: readonly string[]): string[] {
  const { components = {}, arrangements = {} } = definition;
  // What a group's copies hold: each is named by the copies down to it ("wheel 3 petal").
  const way = Object.hasOwn(components, target) ? [target] : wayTo(target);
  const held = way.length === 1 ? undefined : new RegExp(`^${way.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(" \\d+ ")}(?: |$)`);
  const within = (name: string | undefined): boolean => {
    if (name === undefined) return false;
    const made = components[name]?.made;
    // Or what a group inside one copy of another holds ("wheel 3 spokes"), whose own name is no group's.
    if (held !== undefined) return made !== undefined && (made === way[0] || !Object.hasOwn(arrangements, way[0]!)) && held.test(name);
    // One copy of a group, and all it holds ("wheel 3").
    return name === target || made === target || (made !== undefined && name.startsWith(`${target} `)) || within(components[name]?.parent) || (made !== undefined && within(arrangements[made]?.parent));
  };
  return names.filter(within);
}

export function createVoiceTouch(hooks: VoiceTouchHooks): VoiceTouch {
  const { world, registry, surfaces, played } = hooks;
  const kept = new WeakMap<EntityDefinition, readonly { name: string; play: Play; properties: readonly string[] }[]>();
  /** A definition's voices, read once for as long as it is not edited. */
  const voicesIn = (definition: EntityDefinition) => {
    let found = kept.get(definition);
    if (found === undefined) {
      found = playedVoicesOf(definition).map((it) => ({ ...it, properties: Object.keys(componentProperties(definition.components![it.name]!, registry)) }));
      kept.set(definition, found);
    }
    return found;
  };
  // One object for each of a voice's tunes, so a voice that goes on as it was is seen to.
  const parts = new WeakMap<Play, Map<number, Play>>();
  const partOf = (play: Play, part = 0): Play => {
    if (play.tunes === undefined) return play;
    let known = parts.get(play);
    if (known === undefined) parts.set(play, (known = new Map()));
    const which = Math.round(part);
    let now = known.get(which);
    if (now === undefined) known.set(which, (now = inPart(play, which)));
    return now;
  };
  let pad: { readonly key: string; readonly touch: Touch } | undefined;
  /** The part last tried by itself: still it alone as it dies away. */
  let tried: { readonly key: string; readonly alone: Slot; readonly rests: boolean } | undefined;
  const triedOf = (key: string) => (hooks.playing() || tried?.key !== key ? undefined : tried);
  /** The shape each touch landed on, by entity and owner: it stays with it, however far it is then dragged. */
  const landed = new Map<string, Map<string, string | undefined>>();

  /** Each owner's touch of an entity: how strong, and where, from its middle, if it says. */
  const touchesOf = (name: string, reach: () => number, signals: readonly Signal[]) => {
    const { tap, hold, drag } = hooks.touch;
    const path = drag === undefined ? undefined : wordOf(drag)?.path;
    const touches = new Map<string, { strength: number; at?: { x: number; y: number }; speed: number }>();
    for (const { input, value, to, by, place } of signals) {
      if (to !== undefined && !to.includes(name)) continue;
      const owner = by ?? "all";
      let one = touches.get(owner);
      if (input === tap || input === hold || input === drag) {
        if (value <= 0) continue;
        if (one === undefined) touches.set(owner, (one = { strength: 0, ...(place === undefined ? {} : { at: { ...place } }), speed: 0 }));
        // A drag is as strong as the touch it began with.
        if (input !== drag) one.strength = Math.max(one.strength, value);
      } else if (one === undefined || path === undefined) continue;
      else if (input === path.speed) one.speed = value;
      else if (input === path.across) one.at = { x: value * reach(), y: one.at?.y ?? 0 };
      else if (input === path.up) one.at = { x: one.at?.x ?? 0, y: -value * reach() };
    }
    return touches;
  };

  const stepOne = (name: string, live: LiveEntity, signals: readonly Signal[]) => {
    const all = voicesIn(live.definition);
    if (all.length === 0) return;
    // Those a touch plays: another's shape is not one it may land on.
    const its = hooks.playing() ? all : all.filter(({ play }) => hooks.tried?.(name, play.on) === true);
    const reach = () => Math.max(1, surfaces.reach(name));
    const touches = its.length > 0 && !hooks.paused() ? touchesOf(name, reach, signals) : new Map<string, never>();
    const targets = new Map<string, Target>();
    if (touches.size > 0 && its.some(({ play }) => play.on !== undefined)) {
      const places = surfaces.places(name);
      for (const { play: { on } } of its) {
        const target = on === undefined ? undefined : targetIn(live.definition, on, places);
        if (target !== undefined) targets.set(on!, target);
      }
    }
    const onto = landed.get(name) ?? new Map<string, string | undefined>();
    landed.set(name, onto);
    for (const owner of onto.keys()) if (!touches.has(owner)) onto.delete(owner);
    // A touch plays all of a voice again, after a part of it by itself.
    if (!hooks.playing() && [...touches.keys()].some((owner) => !onto.has(owner))) tried = undefined;
    for (const [owner, { at }] of touches) if (!onto.has(owner)) onto.set(owner, at === undefined ? undefined : [...targets].map(([target, it]) => [target, it.from(at.x, at.y)] as const).sort((a, b) => a[1] - b[1])[0]?.[0]);
    for (const { name: voice, play: { on } } of all) {
      const key = voiceKey(name, voice);
      const target = on === undefined ? undefined : targets.get(on);
      const owners = new Map<string, Touch>();
      const plays = its.some((one) => one.name === voice);
      for (const [owner, { strength, at, speed }] of touches) {
        if (!plays) break;
        const to = onto.get(owner);
        if (target !== undefined && to !== undefined && to !== on) continue;
        const far = target?.reach ?? reach();
        owners.set(owner, { strength: strength || 1, speed, across: at === undefined ? 0 : share((at.x - (target?.x ?? 0)) / far), up: at === undefined ? 0 : share(((target?.y ?? 0) - at.y) / far) });
      }
      if (pad?.key === key) owners.set("voice pad", pad.touch);
      played.touch(key, owners, triedOf(key)?.alone);
    }
  };

  return {
    sync() {
      const now: VoiceNow[] = [];
      let resting = 0;
      if (!hooks.paused()) for (const [name, live] of Object.entries(world.entities)) {
        const its = voicesIn(live.definition);
        if (its.length === 0 || (hooks.playing() && !hooks.shown(name))) continue;
        const { values } = live.state;
        for (const { name: voice, play, properties } of its) {
          const own = Object.fromEntries(properties.flatMap((key) => {
            const value = values[`${voice}.${key}`];
            return value === undefined ? [] : [[key, value]];
          }));
          const key = voiceKey(name, voice);
          const only = triedOf(key);
          const rests = only?.rests === true || ((hooks.playing() || hooks.tried?.(name, play.on) === true) && (play.slots.rest === undefined || resting < MOST_RESTING));
          if (rests && play.slots.rest !== undefined) resting++;
          now.push({ key, play: partOf(play, own.part), own, rests, ...(only === undefined ? {} : { alone: only.alone }) });
        }
      }
      played.sync(now);
    },
    step(signals) {
      for (const [name, live] of Object.entries(world.entities)) stepOne(name, live, signals);
    },
    signals: () => Object.entries(world.entities).flatMap(([name, live]) => voicesIn(live.definition).flatMap(({ name: voice }) => {
      const now = played.given(voiceKey(name, voice));
      return (Object.keys(VOICE_GIVES) as VoiceGives[]).map((gives): Signal => ({ input: voiceInput(voice, gives), value: now[gives], to: [name] }));
    })),
    heads: () => new Map(Object.entries(world.entities).flatMap(([name, live]) => voicesIn(live.definition).flatMap(({ name: voice, play }) => {
      const its = play.sound === undefined ? undefined : played.reading(voiceKey(name, voice));
      return its === undefined ? [] : [[its.sound, its] as const];
    }))),
    press(key, touch, alone) {
      pad = touch === undefined ? undefined : { key, touch };
      if (alone !== undefined) tried = { key, alone, rests: touch === undefined };
      else if (touch !== undefined) tried = undefined;
      else if (tried?.rests === true) tried = { ...tried, rests: false };
    },
    get active() {
      return pad !== undefined || tried?.rests === true || played.active;
    },
    get any() {
      return Object.values(world.entities).some((live) => voicesIn(live.definition).length > 0);
    },
  };
}
