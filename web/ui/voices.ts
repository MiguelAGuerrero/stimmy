// Voices as components (docs/voices-plan.md): one attached to a shape or a
// group of the entity, or to the whole of it, playing a tone of its own or one
// of the person's sounds by touch (web/sources/voice.ts). Edits of an
// entity's definition, all pure; web/ui/voice-view.ts builds their view.
//
// What a voice is sounding is an input its entity may be linked to, as a
// sound's own are (`soundInput`, ui/links.ts): how loud and how high it is
// now. A new voice comes with one such link, so what it is on moves by the
// steps it plays; it is a motion like any other, changed or removed as one.

import { controlName, isBehaviour, isEntryUse, isHole, isShapeMade, pathName, type BehaviourUse, type EntityDefinition, type RackDefinition, type Registry } from "../../src/scene/index.ts";
import { soundNumber, type Sound } from "../../src/library/index.ts";
import { BEHAVIOURS, checkPlay, FIRST_BEHAVIOUR, type Play } from "../sources/voice.ts";
import { FIRST_TOUCHUP } from "../sources/blend.ts";
import { freshName, madeAt } from "./compose.ts";
import { freshRack } from "./links.ts";

/**
 * What a voice is on, by name: a component, a group, or what the copies of a
 * group hold, by the names down to it ("wheel › petal"). The parts of it.
 */
export const wayTo = (on: string): string[] => on.split(" › ");
export const wayOf = (group: string, inner: readonly string[], key?: string): string => [group, ...inner, ...(key === undefined ? [] : [key])].join(" › ");
/** Whether what a voice is on is still there. */
export function isThere(definition: EntityDefinition, on: string): boolean {
  if (Object.hasOwn(definition.components ?? {}, on)) return true;
  const [group, ...inner] = wayTo(on);
  const root = Object.hasOwn(definition.arrangements ?? {}, group!) ? definition.arrangements![group!] : undefined;
  const made = root === undefined ? undefined : madeAt(root, inner);
  return made !== undefined && !isHole(made);
}
/** The voices whose shape or group an edit took away. */
export const strayVoices = (definition: EntityDefinition): string[] => playedVoicesOf(definition).filter(({ name, play: { on } }) => on !== undefined && definition.components?.[name]?.made === undefined && !isThere(definition, on)).map(({ name }) => name);
/** `definition` with every voice on what `to` renames on it by its new name. */
export function voicesBy(definition: EntityDefinition, to: (on: string) => string): EntityDefinition {
  return playedVoicesOf(definition).reduce((now, { name, play }) => (play.on === undefined || to(play.on) === play.on ? now : withPlay(now, name, { ...play, on: to(play.on) })), definition);
}
/** A motion played by a voice, played by the one `to` names instead. */
export function heardBy(rack: RackDefinition, to: (voice: string) => string): RackDefinition {
  if (!isBehaviour(rack) || rack.in === undefined) return rack;
  return { ...rack, in: Object.fromEntries(Object.entries(rack.in).map(([port, from]) => {
    const its = typeof from === "string" ? voiceOf(from) : undefined;
    return [port, its === undefined ? from : voiceInput(to(its.voice), its.gives)];
  })) } as BehaviourUse;
}

/** What a voice gives its entity, by the name of its input. */
export const VOICE_GIVES = { level: "level", pitch: "direction" } as const;
export type VoiceGives = keyof typeof VOICE_GIVES;
export const voiceInput = (voice: string, gives: VoiceGives): string => `${gives} of voice ${voice}`;
/** The voice and what of it an input is, if it is one of theirs. */
export function voiceOf(input: string): { readonly voice: string; readonly gives: VoiceGives } | undefined {
  const [, gives, voice] = /^(level|pitch) of voice (.+)$/s.exec(input) ?? [];
  return gives === undefined ? undefined : { voice: voice!, gives: gives as VoiceGives };
}
/** What such an input is called, by its voice. */
export function voiceLabel(input: string): string | undefined {
  const its = voiceOf(input);
  return its === undefined ? undefined : `${its.voice} ${its.gives === "level" ? "loudness" : "pitch"}`;
}

/** What the component `name` plays when it is touched, if it is such a voice. */
export function playOf(definition: EntityDefinition, name: string): Play | undefined {
  const use = definition.components?.[name];
  return use?.plays === undefined ? undefined : checkPlay(use.plays);
}
/** Every voice of `definition` that is played by touch, with what it plays. */
export const playedVoicesOf = (definition: EntityDefinition): { readonly name: string; readonly play: Play }[] =>
  Object.keys(definition.components ?? {}).flatMap((name) => {
    const play = playOf(definition, name);
    return play === undefined ? [] : [{ name, play }];
  });
/** Every voice on `target`: one, unless a scene was kept with more. */
export const voicesOn = (definition: EntityDefinition, target: string | undefined): string[] => playedVoicesOf(definition).filter(({ play }) => play.on === target).map(({ name }) => name);
/** The voice on `target` (a component or an arrangement; the whole entity without one). */
export const voiceOn = (definition: EntityDefinition, target: string | undefined): string | undefined => voicesOn(definition, target)[0];

export const withPlay = (definition: EntityDefinition, name: string, play: Play): EntityDefinition => ({
  ...definition,
  components: { ...definition.components, [name]: { ...definition.components![name]!, plays: play } },
});

/** How far a new voice moves what it is on, as a share of its size. */
const MOVES = 0.25;

/** The properties that size what a voice is on: a shape's scale, a group's path's (or, where it lays none, those of what it made); the whole entity's, those of all that is in it by itself. */
function sizesOf(definition: EntityDefinition, target: string | undefined, registry: Registry): string[] {
  const { components = {}, arrangements = {} } = definition;
  const sizes = (name: string): string[] => {
    if (!Object.hasOwn(arrangements, name)) return [`${name}.scale`];
    if (Object.hasOwn(components, pathName(name))) return [`${pathName(name)}.scale`];
    return Object.entries(components).filter(([, use]) => use.made === name && components[use.parent ?? ""]?.made !== name).map(([made]) => `${made}.scale`);
  };
  if (target !== undefined) {
    const [group, ...inner] = wayTo(target);
    if (inner.length === 0 || Object.hasOwn(components, target)) return sizes(target);
    const made = madeAt(arrangements[group!]!, inner);
    const shape = made !== undefined && (isShapeMade(made) || (isEntryUse(made) && registry.entries?.[made.use]?.group === "shape"));
    return [`${shape ? controlName.each(group!, inner.slice(0, -1), inner.at(-1)!) : controlName.path(group!, inner)}.scale`];
  }
  return [
    ...Object.entries(components).filter(([, use]) => use.made === undefined && use.parent === undefined && use.kind !== "voice").flatMap(([name]) => sizes(name)),
    ...Object.entries(arrangements).filter(([, root]) => root.parent === undefined).flatMap(([name]) => sizes(name)),
  ];
}

/** A voice added on `target`, playing `sound` (without one, one of its own, `tone`), its entity listening to `hears`, and moving what it is on. */
export function withVoice(definition: EntityDefinition, racks: readonly string[], target: string | undefined, sound: string | undefined, hears: readonly string[], registry: Registry, tone?: Sound): { readonly definition: EntityDefinition; readonly racks: readonly string[]; readonly name: string } {
  // Called by what it is on, so that several are told apart.
  const name = freshName(definition, target === undefined ? "voice" : `${wayTo(target).at(-1)} voice`);
  const play: Play = { ...(sound === undefined ? {} : { sound }), ...(target === undefined ? {} : { on: target }), ...BEHAVIOURS[FIRST_BEHAVIOUR]!, blend: FIRST_TOUCHUP };
  const components = { ...definition.components, [name]: { kind: "voice", plays: play, hears, properties: { level: { rest: 0.8 }, bright: { rest: 12000 }, ...(tone === undefined ? {} : { wave: { rest: soundNumber(tone) } }) } } };
  const sizes = sizesOf(definition, target, registry);
  const next = { ...definition, components };
  if (sizes.length === 0) return { definition: next, racks, name };
  const rack = freshRack(definition, `${name} moves`);
  const use: BehaviourUse = { behaviour: "follows", in: { value: voiceInput(name, "level") }, on: sizes[0]!.slice(0, -".scale".length), moves: sizes.map((to) => ({ to, scale: MOVES })) };
  return { definition: { ...next, racks: { ...definition.racks, [rack]: use } }, racks: [...racks, rack], name };
}

/** The properties of a voice that do nothing as it is: a tone's wave under a sound, a pluck where steps are played, a step's place where none are; and there is nothing of it to see through. */
export function idleIn(definition: EntityDefinition, name: string): ReadonlySet<string> {
  const play = playOf(definition, name);
  if (definition.components?.[name]?.kind !== "voice") return new Set();
  if (play === undefined) return new Set(["place", "tempo", "length", "part"]);
  return new Set(["strike", "ring", "opacity", ...(play.tunes === undefined ? ["part"] : []), ...(play.sound === undefined ? [] : ["wave"])]);
}
