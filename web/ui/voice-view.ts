// A voice's view (docs/voices-plan.md, mockup docs/mockups/voice-parts.html),
// one of a shape's or a voice's own: which part of the sound each moment of a
// touch plays, in sight at once.
//
//   the map      the four moments of a touch over the sound's wave, a ribbon
//                from each to the part it plays, all named
//   a moment     Plays, one of the sound's parts, and Does, what is done to it
//   a part       heard, reshaped and named, and which moments play it: it is
//                the sound's own, so changed wherever that sound is
//   the tune     the notes it plays on the scene's beat (tune-view.ts)
//   blend        how the moments meet (docs/voice-blend-plan.md): a touch as
//                loud as it is, its jumps, and touch-ups and remixes of it
//   a gesture    a tap, a hold, across, up and a flick, and what it bends
//
// Each is a level of the trail (`at`), and going into one is hearing it. A tap
// on the wave opens the part there and never changes what a moment plays. Any
// choice made is heard at once. A drag on the wave marks a region of one's own,
// and in a moment that moment plays it. The more room the drawer has, the more is in
// sight: a toolbar, then rows, then everything as grids and sliders.
//
// Its loudness, pitch and brightness are values like any other, in its Sound view.

import { SOUND_GROUPS, type Sound } from "../../src/library/index.ts";
import type { Loaded } from "../audio/played.ts";
import { BEHAVIOURS, behaviourOf, BENT, BENT_LABELS, blockOf, GESTURE_BENDS, gestureAt, GESTURES, HOWS, MOST_PULLS, PART_GESTURES, partsPlayed, placeOf, proposed, sketch, SLOT_LABELS, SLOTS, type Gesture, type GestureName, type Ground, type Play, type Pull, type Slot, type Slotted, type Spot, type Touch, type VoiceStep, withTune } from "../sources/voice.ts";
import { FIRST_TUNE } from "../sources/tune.ts";
import { MOST_PARTS, named, newPart, newPartId, partAt, partName, ROLE_LABELS, ROLES, roomFor, slidTo, withEnd, type SoundPart, type Stretch } from "../sources/parts.ts";
import { BLENDED, BLENDED_LABELS, fadeInto, FIRST_TOUCHUP, MOST_FADE, TOUCHUPS, touchupOf, UNBLENDED, type Blend } from "../sources/blend.ts";
import { EVERY, JUMP, jumpsIn, remixes, whole, type Measures, type Whole } from "../sources/blended.ts";
import { decibels } from "../sources/loudness.ts";
import { el } from "./dom.ts";
import type { TempoHooks } from "./tempo-control.ts";
import { tuneView } from "./tune-view.ts";
import { emptyLine } from "./empty-view.ts";
import { icon, type IconName } from "./icons.ts";

/** Where the view is: the part of it gone into, by its label, and how to go to another, or back up. */
export interface VoiceAt {
  readonly open: string | undefined;
  readonly go: (part: string | undefined) => void;
  /** How much room there is for it: a toolbar's, a few rows', or all it has. */
  readonly room: () => VoiceRoom;
}
export type VoiceRoom = "low" | "mid" | "high";
/** The view, what the level it is at is called, and what is done to all of it. */
export interface VoiceShown {
  readonly element: HTMLElement;
  readonly title: string | undefined;
  readonly tools: readonly HTMLElement[];
}

export interface VoiceViewHooks {
  /** Whose view it is. */
  readonly key: string;
  readonly at: VoiceAt;
  /** What it plays; undefined where there is no voice yet. */
  readonly play: Play | undefined;
  readonly sounds: Readonly<Record<"scene" | "library", readonly { readonly id: string; readonly name: string }[]>>;
  /** A sound was chosen: one of the scene's or the library's by id, or one of a voice's own by name. Where there is no voice, one is added. */
  readonly choose: (sound: { readonly id: string } | { readonly own: Sound }) => void;
  /** The one of its own that it sounds, where it plays no other. */
  readonly own: () => Sound;
  /** Its own note, as a MIDI number: a tune's home. */
  readonly pitch: () => number;
  /** Bring a sound for it to play: import one, or make one. */
  readonly bring: (by: "import" | "make") => void;
  /** The Sounds: the scene's list, or one of them open to edit. */
  readonly manage: (sound?: string) => void;
  /** Take the voice away. */
  readonly remove: () => void;
  readonly set: (play: Play) => void;
  /** The sound it plays, once it is read. */
  readonly loaded: () => Loaded | undefined;
  /** The sound's parts as they are kept with it, before they are read to be played; undefined where they are those found in it. */
  readonly parts: () => readonly SoundPart[] | undefined;
  /** Mark the sound's parts, wherever it is used; undefined for a tone, whose parts are its own. */
  readonly mark: ((parts: readonly SoundPart[]) => void) | undefined;
  readonly period: () => number;
  /** Its moments, measured. */
  readonly measures: (loaded: Loaded) => Measures;
  /** Played: where the touch is, or let go; or one part of it alone (at rest, without a touch). */
  readonly press: (touch: Touch | undefined, alone?: Slot) => void;
  /** A stretch of its sound, once, and nothing else. */
  readonly hear: (stretch: Stretch) => void;
  /** One note of it, in semitones from its own, once. */
  readonly note: (semitones: number) => void;
  /** The beat of the scene heard now, and how fast that goes: a tune's. */
  readonly beat: () => number;
  readonly tempo: TempoHooks;
  readonly trace: () => { readonly steps: readonly VoiceStep[]; readonly now: number };
}

const SPOT_COLOURS: Record<Spot, string> = { region: "#7fe0a8", windup: "#ffd35a", attack: "#ff8c9a", release: "#6fc3ff", hit: "#c3a6e8", all: "#9ba4dc" };
const SOUND = "Sound";
/** A voice's own sound, by its name as it is shown. */
const titled = (own: Sound) => own[0]!.toUpperCase() + own.slice(1);
const BEHAVIOUR = "Behaviour";
const BLEND = "Blend";
const TUNE = "Tune";
const AS_IT_IS = "As it is";
const FACES: Record<GestureName, IconName> = { Tap: "moment", Hold: "span", Across: "direction", Up: "direction", Flick: "swell" };
const NAMES = Object.keys(GESTURES) as GestureName[];
const GREY = "#7c83a3";
/** A part's level of the trail, by its id: its name is another once its kind is. */
const PART = "part:";
const partOpen = (id: string) => PART + id;
/** Pixels a finger goes before it drags. */
const DRAGGED = 5;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/** Milliseconds a moment waits to be heard once a part was changed: the sound is read again with it first. */
const READ_AGAIN = 160;
/** One of a voice's own sounds, once it was chosen, waits to be heard for this many frames, for the scene to have it, and at most for this many milliseconds, to be made. */
const CHOSEN = 3;
const CHOSEN_MOST = 3000;
/** What is to be heard by the view made next: a gesture, a moment alone, or a part of the sound. */
let toHear: GestureName | Slot | Stretch | Gesture | { readonly soon: Slot } | undefined;
/** One of its own sounds was chosen for a voice: heard once it is made and the scene has it, by whichever view of the voice is there then. Without a key, a voice added by it. */
let picked: { readonly key: string | undefined; readonly until: number } | undefined;
/** The touch a blend is shown and heard by: a tap, whose hit may outlast it, or a hold. */
let tapping = false;
const blendGesture = (): Gesture => ({ lasts: tapping ? 0.12 : 1.5, speed: 0.5 });
/** Remixes drawn already, by what they were drawn from, and which draw each voice is at. */
const remixed = new Map<string, readonly Play["slots"][]>();
const draws = new Map<string, number>();
/** Numbers from 0 to 1, the same for the same seed. */
const drawnFrom = (seed: number) => () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
/** A sound's parts as they were before each change made here, the last one last, to undo, with what it changed of the moments of the voice (`key`) it was made in. */
const before = new Map<string, { readonly parts: readonly SoundPart[]; readonly key: string; readonly slots: readonly { readonly slot: Slot; readonly was: Slotted | undefined; readonly now: Slotted | undefined }[] }[]>();
const MOST_UNDONE = 30;
/** What each moment played when it was cleared here, by voice and moment: chosen for again, it does the rest as it did. */
const cleared = new Map<string, Slotted>();
/** The voice whose tune is being heard as it is written, over and over: on through every change of it. */
let singing: string | undefined;
/** Seconds that is, at most. */
const SINGS = 600;
/** The view whose touch the voice is under, so that one taken off the page lets go of its own alone. */
let playedBy: HTMLElement | undefined;
/** Where each row was swiped to, by voice, so an edit does not send it back to its start. */
const swiped = new Map<string, number>();

/** A canvas sized to its box, cleared; undefined while it has none. */
function sized(canvas: HTMLCanvasElement): { g: CanvasRenderingContext2D; w: number; h: number } | undefined {
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  const g = canvas.getContext("2d");
  if (w === 0 || h === 0 || g === null) return undefined;
  const k = Math.min(3, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * k)) canvas.width = Math.round(w * k);
  if (canvas.height !== Math.round(h * k)) canvas.height = Math.round(h * k);
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h };
}
type On = NonNullable<ReturnType<typeof sized>>;

/** How loud the sound is between two moments of it. */
function loudest({ peak }: Ground, from: number, to: number): number {
  let top = 0;
  const by = Math.max(0.002, (to - from) / 4);
  for (let t = from; t <= to; t += by) top = Math.max(top, peak(t));
  return top;
}
/** The colour of the part of the sound at `t`; grey where none is marked. */
const colourAt = (t: number, { parts }: Ground) => {
  const at = partAt(parts, t);
  return at === undefined ? GREY : SPOT_COLOURS[at.role];
};
/** Steps as the pieces of the sound they read, each when it plays, as loud, and as far up as it is high, in the colour of its part. */
function pieces({ g, w, h }: On, steps: readonly VoiceStep[], ground: Ground): void {
  const long = Math.max(0.05, ...steps.map((step) => step.at + step.lasts));
  const [low, high] = [Math.min(0, ...steps.map((step) => step.semitones)), Math.max(0, ...steps.map((step) => step.semitones))];
  const climb = high > low ? 0.4 : 0;
  const tall = h * (1 - climb);
  for (const step of steps) {
    const left = (step.at / long) * w;
    const right = Math.max(left + 1.5, ((step.at + step.lasts) / long) * w);
    const middle = h - tall / 2 - (high > low ? (step.semitones - low) / (high - low) : 0) * h * climb;
    g.globalAlpha = step.grain ? 0.3 : 1;
    for (let x = left; x < right - 0.4; x += 2.4) {
      const u = (x - left) / (right - left);
      const t = placeOf(ground, step.from + (step.reversed ? 1 - u : u) * step.lasts * step.rate);
      const half = Math.max(0.6, loudest(ground, t, t + 0.012) * Math.min(1, step.strength) * (tall / 2 - 1));
      g.fillStyle = colourAt(t, ground);
      g.fillRect(x, middle - half, 1.5, 2 * half);
    }
  }
  g.globalAlpha = 1;
}

/** How high a loudness is drawn, 0 to 1. */
const highOf = (v: number) => clamp((decibels(v) + 45) / 43, 0, 1);
/** A whole touch, moment by moment, each between the two places `at` gives it, as high as it is loud; what still rings from before, in thin bars over it. */
function touched({ g }: Pick<On, "g">, it: Whole, h: number, at: (slot: Slot) => readonly [number, number], colour: (slot: Slot) => string, step: number): void {
  for (const slot of it.slots) {
    const [[from, to], [x0, x1]] = [it.spans[slot]!, at(slot)];
    for (let x = x0; x < x1 - 1; x += step) {
      const i = Math.min(it.all.length - 1, Math.round((from + ((to - from) * (x - x0)) / (x1 - x0)) / EVERY));
      for (const one of [slot, ...it.slots.filter((other) => other !== slot)]) {
        const half = (highOf(it.of[one]![i]!) * h) / 2;
        if (half === 0) continue;
        g.fillStyle = colour(one);
        g.fillRect(one === slot ? x : x + step * 0.5, h / 2 - half, step * (one === slot ? 0.66 : 0.5), 2 * half);
      }
      if (it.all[i]! < 0.006) {
        g.fillStyle = GREY;
        g.fillRect(x, h / 2 - 0.5, step * 0.66, 1);
      }
    }
  }
}

/** Where on the map each thing is, down from its top, by how high it is. */
const heights = (room: VoiceRoom, high: number) => {
  const slots = room === "high" ? 76 : 40;
  const wave = Math.round(high * 0.29);
  return { slots, label: high - wave - 26, top: high - wave - 4, wave };
};

export function voiceView(hooks: VoiceViewHooks): VoiceShown {
  const { play, at } = hooks;
  const room = at.room();
  /** Heard without a finger: what, and from when. Known from the start: a sound is chosen where there is no voice yet, too. */
  let trying: { readonly gesture: Gesture; readonly from: number; readonly alone?: Slot } | undefined;
  // A moment that is to play a tune has one to play.
  const set = (next: Play) => hooks.set(withTune(next));
  const box = el("div", "voice-view");
  box.dataset.room = room;

  /** Make a change, or go to a level, and hear it: the view is made anew by it. */
  const heard = (by: typeof toHear, run: () => void) => {
    toHear = by;
    run();
    toHear = undefined;
  };
  const button = (className: string, label: string, pressed: boolean | undefined, run: () => void, ...inside: (Node | string)[]) => {
    const b = el("button", className, ...inside);
    b.type = "button";
    b.setAttribute("aria-label", label);
    if (pressed !== undefined) b.setAttribute("aria-pressed", String(pressed));
    b.addEventListener("click", run);
    return b;
  };
  const coloured = <E extends HTMLElement>(it: E, colour: string): E => {
    it.style.setProperty("--k", colour);
    return it;
  };
  const group = (label: string, className: string, items: readonly Node[]) => {
    const it = el("div", className, ...items);
    it.setAttribute("role", "group");
    it.setAttribute("aria-label", label);
    return it;
  };

  // ---- The sounds, and where there is no voice yet nothing else ----
  const sounds = () => {
    const one = (name: string, face: IconName, on: boolean, run: () => void) => button("voice-field", name, on, run, icon(face), el("span", "", name));
    const some = (list: readonly { readonly id: string; readonly name: string }[]) => list.map(({ id, name }) => one(name, "sound", play?.sound === id, () => heard("Hold", () => hooks.choose({ id }))));
    return group("Sounds", "voice-sounds", [
      one("None", "x", play === undefined, () => play !== undefined && hooks.remove()),
      one("Import", "import", false, () => hooks.bring("import")),
      one("Make", "add", false, () => hooks.bring("make")),
      ...some(hooks.sounds.scene),
      ...Object.entries(SOUND_GROUPS).flatMap(([name, list]) => [el("small", "", name), ...list.map((own) => one(titled(own), "voice", play !== undefined && play.sound === undefined && hooks.own() === own, () => {
        picked = { key: play === undefined ? undefined : hooks.key, until: performance.now() + CHOSEN_MOST };
        // What was still heard here is let go of first.
        if (trying !== undefined) press(undefined);
        trying = undefined;
        hooks.choose({ own });
      }))]),
      ...(hooks.sounds.library.length === 0 ? [] : [el("small", "", "Library"), ...some(hooks.sounds.library)]),
      // Not one to choose: where the scene's are edited and taken out.
      ...(hooks.sounds.scene.length === 0 ? [] : [button("voice-manage", "Manage sounds", undefined, () => hooks.manage(), "Manage sounds", icon("chev"))]),
    ]);
  };
  if (play === undefined) {
    box.dataset.open = SOUND;
    box.append(emptyLine("This makes no sound yet"), sounds());
    return { element: box, title: undefined, tools: [] };
  }

  // ---- The sound as it is marked now ----
  let loaded = hooks.loaded();
  /** The parts, as they are dragged here. */
  let parts: readonly SoundPart[] = hooks.parts() ?? loaded?.ground.parts ?? [];
  const ground = (): Ground => ({ ...(loaded?.ground ?? { part: { start: 0, end: 1 }, end: 1, peak: () => 0 }), parts });
  const { part: within } = ground();
  const long = within.end - within.start;
  const mark = loaded === undefined ? undefined : hooks.mark;
  const known = play.sound ?? "";

  const slot = SLOTS.find((it) => SLOT_LABELS[it] === at.open);
  const gesture = NAMES.find((it) => it === at.open);
  const part = at.open?.startsWith(PART) === true ? parts.find(({ id }) => partOpen(id) === at.open) : undefined;
  const open = slot ?? gesture ?? part?.id ?? (at.open === SOUND || at.open === BEHAVIOUR || at.open === BLEND || at.open === TUNE ? at.open : undefined);
  if (open !== undefined) box.dataset.open = slot !== undefined ? "moment" : gesture !== undefined ? "gesture" : part !== undefined ? "part" : open;
  /** Into a level, heard, or back up from it. */
  const into = (level: string, by?: typeof toHear) => () => (at.open === level ? at.go(undefined) : by === undefined ? at.go(level) : heard(by, () => at.go(level)));

  const played = (slotted: Pick<Slotted, "spot" | "part">) => partsPlayed(slotted, { parts });
  const nameOf = (slotted: Pick<Slotted, "spot" | "part">) => played(slotted).map((it) => partName(parts, it)).join(" + ") || ROLE_LABELS.all;
  const colourOf = (slotted: Pick<Slotted, "spot" | "part">) => SPOT_COLOURS[played(slotted)[0]?.role ?? "all"];
  const uses = (it: Slot, id: string) => play.slots[it] !== undefined && played(play.slots[it]).some((one) => one.id === id);
  /** The sound's parts changed: kept with it, each moment still playing what it did where that is there (a region that is gone, nothing), or what `given` says, and heard. */
  const marked = (next: readonly SoundPart[], go: string | undefined, by?: typeof toHear, was: readonly SoundPart[] = parts, given: Play["slots"] = {}, undoing = false) => {
    if (mark === undefined) return;
    const pinned: Play["slots"] = Object.fromEntries(SLOTS.flatMap((it) => {
      const slotted = play.slots[it];
      if (slotted === undefined) return [];
      const [now, then] = [was, next].map((list) => partsPlayed(slotted, { parts: list }));
      const its = now![0];
      if (its?.role === "region" && !next.some(({ id }) => id === its.id)) return [];
      return [[it, now!.length === 1 && then![0]?.id !== its!.id && next.some(({ id }) => id === its!.id) ? { ...slotted, part: its!.id } : slotted]];
    }));
    const slots = undoing ? given : { ...pinned, ...given };
    const same = (a: Slotted | undefined, b: Slotted | undefined) => JSON.stringify(a) === JSON.stringify(b);
    if (!undoing) before.set(known, [...(before.get(known) ?? []), { parts: was, key: hooks.key, slots: SLOTS.filter((it) => !same(slots[it], play.slots[it])).map((it) => ({ slot: it, was: play.slots[it], now: slots[it] })) }].slice(-MOST_UNDONE));
    mark(next);
    if (SLOTS.some((it) => !same(slots[it], play.slots[it]))) set({ ...play, slots });
    if (by === undefined) at.go(go);
    else heard(by, () => at.go(go));
  };

  // ---- Pictures, drawn once they are in the page and the sound is read ----
  const pictures: { readonly canvas: HTMLCanvasElement; readonly draw: (on: On) => void }[] = [];
  const picture = (steps: () => readonly VoiceStep[]) => {
    const canvas = el("canvas", "");
    canvas.setAttribute("aria-hidden", "true");
    pictures.push({ canvas, draw: (on) => loaded !== undefined && pieces(on, steps(), ground()) });
    return canvas;
  };
  const pictured = (it: Slot, slotted: Slotted) => picture(() => blockOf(it, slotted, ground(), hooks.period(), play.tune));
  const strips: { readonly strip: HTMLElement; readonly key: string }[] = [];
  const strip = (label: string, items: readonly HTMLElement[]) => {
    const it = group(label, "voice-strip scroll-x", items);
    const key = `${hooks.key} ${at.open} ${label}`;
    it.addEventListener("scroll", () => void swiped.set(key, it.scrollLeft), { passive: true });
    strips.push({ strip: it, key });
    return el("div", "voice-row", el("span", "", label), it);
  };
  const card = (name: string, on: boolean, run: () => void, face: Node, colour = "") => {
    const it = button("voice-card", name, on, run, el("span", "", name), face);
    return colour === "" ? it : coloured(it, colour);
  };
  const chip = (text: string, on: boolean | undefined, run: () => void, colour = "#a9b6ff", label = text) => coloured(button("voice-to", label, on, run, text), colour);
  const chips = (label: string, items: readonly HTMLElement[]) => el("div", "voice-row", el("span", "", label), group(label, "voice-tos", items));

  // ---- How its moments meet ----
  /** Its blend, as it is dragged here. */
  let blend = play.blend;
  const measures = () => (loaded === undefined ? undefined : hooks.measures(loaded));
  const touch = (by = blend, slots = play.slots) => {
    const its = measures();
    return its === undefined ? undefined : whole({ slots, bends: play.bends }, by, its, tapping);
  };
  const setBlend = (next: Blend | undefined, slots = play.slots) => heard(blendGesture(), () => {
    const { blend: _was, ...others } = play;
    set({ ...others, slots, ...(next === undefined ? {} : { blend: next }) });
  });
  const touchPicture = (by: Blend | undefined, slots = play.slots) => {
    const canvas = el("canvas", "");
    canvas.setAttribute("aria-hidden", "true");
    pictures.push({ canvas, draw: (on) => {
      const it = touch(by, slots);
      if (it !== undefined) touched(on, it, on.h, (one) => [it.slots.indexOf(one), it.slots.indexOf(one) + 1].map((k) => (k * on.w) / it.slots.length) as [number, number], (one) => colourOf(slots[one]!), 2.4);
    } });
    return canvas;
  };
  const sayJump = (jump: number) => (jump === 0 ? "even" : `${jump > 0 ? "↑" : "↓"} ${Math.abs(jump)} dB`);
  const joins = open !== BLEND ? [] : (touch()?.joins ?? []).map(({ slot: into }) => {
    const said = el("span", "");
    const it = button("voice-join", "", undefined, () => {}, said);
    let from: { readonly pointer: number; readonly x: number; readonly fade: number; readonly was: Blend | undefined; moved: boolean } | undefined;
    const faded = (v: number): Blend => ({ ...(blend ?? UNBLENDED), joins: { ...blend?.joins, [into]: clamp(Math.round(v * 50) / 50, 0, MOST_FADE) } });
    it.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || from !== undefined) return;
      it.setPointerCapture(event.pointerId);
      from = { pointer: event.pointerId, x: event.clientX, fade: blend === undefined ? 0 : fadeInto(into, blend), was: blend, moved: false };
    });
    it.addEventListener("pointermove", (event) => {
      if (from?.pointer !== event.pointerId || (!from.moved && Math.abs(event.clientX - from.x) < DRAGGED)) return;
      from.moved = true;
      blend = faded(from.fade + (event.clientX - from.x) / 120);
      paint();
      said.textContent = `${fadeInto(into, blend).toFixed(2)} s`;
    });
    it.addEventListener("pointerup", (event) => {
      if (from?.pointer !== event.pointerId) return;
      const { moved } = from;
      from = undefined;
      if (moved) setBlend(blend);
      else start(blendGesture(), performance.now());
    });
    it.addEventListener("pointercancel", (event) => {
      if (from?.pointer !== event.pointerId) return;
      blend = from.was;
      from = undefined;
      paint();
    });
    it.addEventListener("keydown", (event) => {
      const by = event.key === "ArrowRight" ? 0.1 : event.key === "ArrowLeft" ? -0.1 : 0;
      if (event.key === "Enter" || event.key === " ") start(blendGesture(), performance.now());
      if (by === 0) return;
      event.preventDefault();
      setBlend(faded((blend === undefined ? 0 : fadeInto(into, blend)) + by));
      document.querySelector<HTMLElement>(`.voice-join[data-into="${into}"]`)?.focus();
    });
    it.dataset.into = into;
    return { into, it, said };
  });
  /** Where a moment stands on the map, in pixels. */
  const column = (it: Slot, w: number): readonly [number, number] => {
    const cell = (w - 18) / 4;
    const left = SLOTS.indexOf(it) * (cell + 6);
    return [left, left + cell];
  };
  const paintTouch = () => {
    const on = map.isConnected ? sized(canvas) : undefined;
    const it = on === undefined ? undefined : touch();
    if (on === undefined || it === undefined) return;
    const { g, w, h } = on;
    const top = heights(room, h).slots + (room === "high" ? 32 : 28);
    const high = h - top - 2;
    g.save();
    g.translate(0, top);
    touched(on, it, high, (one) => column(one, w), (one) => colourOf(play.slots[one]!), 3);
    // As it was, over it.
    const was = blend === undefined ? undefined : touch(undefined);
    if (was !== undefined) {
      g.strokeStyle = "#fff";
      g.globalAlpha = 0.55;
      for (const one of was.slots) {
        const [[from, to], [x0, x1]] = [was.spans[one]!, column(one, w)];
        g.beginPath();
        for (let x = x0; x <= x1; x += 2) g.lineTo(x, high / 2 - (highOf(was.all[Math.min(was.all.length - 1, Math.round((from + ((to - from) * (x - x0)) / (x1 - x0)) / EVERY))]!) * high) / 2);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    for (const { slot: into, jump } of it.joins) {
      const x = column(into, w)[0] - 3;
      const large = Math.abs(jump) >= JUMP;
      g.fillStyle = large ? "#ffb454" : "#5a6080";
      g.fillRect(x - 1, -6, 2, high + 6);
      const join = joins.find((one) => one.into === into);
      if (join === undefined) continue;
      join.said.textContent = sayJump(jump);
      join.it.classList.toggle("jump", large);
      join.it.setAttribute("aria-label", `Into ${SLOT_LABELS[into]}: ${jump === 0 ? "even" : `${Math.abs(jump)} decibels ${jump > 0 ? "louder" : "quieter"}`}, fades over ${(blend === undefined ? 0 : fadeInto(into, blend)).toFixed(2)} seconds`);
      Object.assign(join.it.style, { left: `${clamp(x, 32, w - 32)}px`, top: `${top - 36}px` });
    }
    g.restore();
  };
  /** Cards of remixes, drawn a little at a time so nothing waits for them. */
  const remixCards = (into: HTMLElement) => {
    const draw = draws.get(hooks.key) ?? 1;
    const more = card("More", false, () => {
      draws.set(hooks.key, draw + 1);
      remixCards(into);
    }, icon("dice"));
    const its = measures();
    if (its === undefined) return void into.replaceChildren(more);
    const id = JSON.stringify([known, draw, parts, play.bends, play.slots.rest]);
    const show = (list: readonly Play["slots"][]) => {
      const now = JSON.stringify(play.slots);
      into.replaceChildren(...list.map((slots) => {
        const it = card(slots.hold!.how, JSON.stringify(slots) === now, () => setBlend(blend ?? FIRST_TOUCHUP, slots), touchPicture(blend ?? FIRST_TOUCHUP, slots));
        it.setAttribute("aria-label", `Remix: ${(["touch", "hold", "go"] as const).map((one) => `${SLOT_LABELS[one]} ${slots[one]!.how} ${nameOf(slots[one]!)}`).join(", ")}`);
        return it;
      }), more);
      paint();
    };
    const drawn = remixed.get(id);
    if (drawn !== undefined) return show(drawn);
    more.disabled = true;
    into.append(...(into.childElementCount === 0 ? [more] : []));
    const random = drawnFrom(draw * 7919);
    const mixed = <T,>(list: readonly T[]) => list.map((it) => [random(), it] as const).sort((a, b) => a[0] - b[0]).map(([, it]) => it);
    const all: Pick<Slotted, "spot" | "part">[] = [...parts.map(({ id: part, role }) => ({ spot: role as Spot, part })), ...(played({ spot: "hit" }).length === 2 ? [{ spot: "hit" as const }] : []), { spot: "all" as const }];
    const pool = (it: Slot, ways: number, each: number) => proposed(it).slice(0, ways).flatMap(({ how }) => mixed(all).slice(0, each).map((what) => ({ how, ...what })));
    const pools = { touch: pool("touch", 3, 2), hold: pool("hold", 8, 1), go: pool("go", 4, 2) };
    const waiting = (["touch", "hold", "go"] as const).flatMap((it) => pools[it].map((slotted) => [it, slotted] as const));
    const next = () => {
      if (!into.isConnected) return;
      for (const until = performance.now() + 8; performance.now() < until && waiting.length > 0;) {
        const [it, slotted] = waiting.pop()!;
        its(it, { slots: { [it]: slotted }, bends: play.bends });
      }
      if (waiting.length > 0) return void setTimeout(next, 0);
      const found = remixes(play, pools, its, random);
      remixed.set(id, found);
      show(found);
    };
    requestAnimationFrame(next);
  };

  // ---- The map: a touch over the sound, joined ----
  const canvas = el("canvas", "");
  canvas.setAttribute("aria-hidden", "true");
  const setSlot = (it: Slot, next: Slotted | undefined) => {
    const { [it]: _was, ...others } = play.slots;
    const run = () => set({ ...play, slots: next === undefined ? others : { ...others, [it]: next } });
    if (next === undefined) run();
    else heard(it, run);
  };
  const moments = new Map(SLOTS.map((it) => {
    const label = SLOT_LABELS[it];
    const its = play.slots[it];
    const b = button("voice-moment", `${label}: ${its === undefined ? "nothing" : `${nameOf(its)}, ${its.how}`}`, slot === it, into(label, its === undefined ? undefined : it), el("small", "", label), el("strong", "", its === undefined ? "+" : nameOf(its)), ...(room === "high" && its !== undefined ? [pictured(it, its)] : []));
    if (part !== undefined && !uses(it, part.id)) b.classList.add("off");
    return [it, coloured(b, its === undefined ? GREY : colourOf(its))] as const;
  }));
  const wave = el("div", "voice-wave");
  const sorted = [...parts].sort((a, b) => a.start + a.end - b.start - b.end);
  const playing = slot === undefined || play.slots[slot] === undefined ? undefined : played(play.slots[slot]).map(({ id }) => id);
  /** The part that is shaped on the wave: the one open, or what the moment open plays, if no other plays it too. */
  const shaped = mark === undefined ? undefined : part ?? (playing?.length !== 1 || SLOTS.some((it) => it !== slot && uses(it, playing[0]!)) ? undefined : parts.find(({ id }) => id === playing[0]));
  /** A new region, by its two ends: played by the moment open, or opened itself. */
  const region = (from: number, to: number, was: readonly SoundPart[] = parts) => {
    const made = newPart(was, from, to, within, "region");
    const next = [...was, made];
    if (slot === undefined) return marked(next, partOpen(made.id), made, was);
    const how = play.slots[slot]?.how ?? cleared.get(`${hooks.key} ${slot}`)?.how ?? proposed(slot)[0]!.how;
    marked(next, at.open, { soon: slot }, was, { [slot]: { how, spot: "region", part: made.id } });
  };
  const labels = sorted.map((it) => {
    const b = button("voice-label", partName(parts, it), it.id === part?.id, into(partOpen(it.id), it), partName(parts, it));
    if (part !== undefined ? part.id !== it.id : playing !== undefined && playing.length > 0 && !playing.includes(it.id)) b.classList.add("off");
    return coloured(b, SPOT_COLOURS[it.role]);
  });
  const edges = shaped === undefined ? [] : (["start", "end"] as const).map((end) => {
    const it = el("div", "voice-edge");
    it.tabIndex = 0;
    it.dataset.end = end;
    it.setAttribute("role", "slider");
    it.setAttribute("aria-label", end === "start" ? "Starts" : "Ends");
    it.addEventListener("keydown", (event) => {
      const by = event.key === "ArrowRight" ? 0.02 : event.key === "ArrowLeft" ? -0.02 : 0;
      if (by === 0) return;
      event.preventDefault();
      marked(withEnd(parts, shaped.id, end, shaped[end] + by, within), at.open);
      document.querySelector<HTMLElement>(`.voice-edge[data-end="${end}"]`)?.focus();
    });
    return it;
  });
  const map = el("div", "voice-map", canvas, group("A touch", "voice-moments", [...moments.values()]), ...(open === BLEND ? [group("Joins", "voice-joins", joins.map(({ it }) => it))] : [group("Parts of the sound", "voice-labels", labels), wave, ...edges]));
  /** The region being marked, by its id. */
  let making: string | undefined;
  /** Where `t` is on the map, in pixels. */
  const across = (t: number, w: number) => ((t - within.start) / long) * w;
  /** The names over their parts, kept clear of each other, and the ends of the one open. */
  const place = () => {
    const w = map.clientWidth;
    if (w === 0) return;
    const { label, top, wave: high } = heights(room, map.clientHeight);
    const wide = labels.map((it) => it.offsetWidth || 40);
    const xs = sorted.map((it, i) => {
      const now = parts.find(({ id }) => id === it.id) ?? it;
      return clamp(across((now.start + now.end) / 2, w), wide[i]! / 2, w - wide[i]! / 2);
    });
    // Too many to stand side by side: as they fall, rather than off the end.
    if (sum(wide) <= w) for (let k = 0; k < 40; k++) for (let i = 1; i < xs.length; i++) {
      const over = (wide[i - 1]! + wide[i]!) / 2 - (xs[i]! - xs[i - 1]!);
      if (over <= 0) continue;
      xs[i - 1] = Math.max(wide[i - 1]! / 2, xs[i - 1]! - over / 2 - 0.1);
      xs[i] = Math.min(w - wide[i]! / 2, xs[i]! + over / 2 + 0.1);
    }
    labels.forEach((it, i) => Object.assign(it.style, { left: `${xs[i]}px`, top: `${label - 1}px` }));
    Object.assign(wave.style, { top: `${top}px`, height: `${high}px` });
    const open = parts.find(({ id }) => id === shaped?.id);
    if (open !== undefined) for (const it of edges) {
      const t = open[it.dataset.end as "start" | "end"];
      Object.assign(it.style, { left: `${across(t, w)}px`, top: `${top}px`, height: `${high}px` });
      it.setAttribute("aria-valuemin", within.start.toFixed(2));
      it.setAttribute("aria-valuemax", within.end.toFixed(2));
      it.setAttribute("aria-valuenow", t.toFixed(2));
      it.setAttribute("aria-valuetext", `${(t - within.start).toFixed(2)} s`);
    }
  };
  /** Which moments sound now, and where in the sound each is. */
  const sounding = (): ReadonlyMap<VoiceStep["slot"], readonly number[]> => {
    const { steps, now } = hooks.trace();
    const out = new Map<VoiceStep["slot"], number[]>();
    for (const step of steps) {
      const t = now - step.at;
      if (t < 0 || t >= Math.max(0.09, step.lasts)) continue;
      const read = Math.min(t, step.lasts) * step.rate;
      out.set(step.slot, [...(out.get(step.slot) ?? []), placeOf(ground(), step.reversed ? step.from + step.lasts * step.rate - read : step.from + read)]);
    }
    return out;
  };
  const paintMap = (lit: ReturnType<typeof sounding>) => {
    if (open === BLEND) return;
    const on = map.isConnected ? sized(canvas) : undefined;
    if (on === undefined || loaded === undefined) return;
    const { g, w, h } = on;
    const now = ground();
    const { slots, label, top, wave: high } = heights(room, h);
    const cell = (w - 18) / 4;
    SLOTS.forEach((it, i) => {
      const slotted = play.slots[it];
      if (slotted === undefined) return;
      const its = played(slotted);
      const ends = its.length === 0 ? [{ id: "", role: "all" as const, start: within.start, end: within.end }] : its;
      const [left, wide] = [i * (cell + 6) + 10, cell - 20];
      ends.forEach((one, k) => {
        const [x0, x1] = [left + (wide * k) / ends.length, left + (wide * (k + 1)) / ends.length - (k < ends.length - 1 ? 2 : 0)];
        const [s0, s1] = [across(one.start, w), across(one.end, w)];
        const [y0, y1] = [slots + 1, label + 1];
        const middle = (y0 + y1) / 2;
        const strong = slot !== undefined ? slot === it : part !== undefined ? one.id === part.id : undefined;
        g.globalAlpha = lit.has(it) ? 0.85 : strong === undefined ? 0.38 : strong ? 0.7 : 0.07;
        g.fillStyle = SPOT_COLOURS[one.role];
        g.beginPath();
        g.moveTo(x0, y0);
        g.bezierCurveTo(x0, middle, s0, middle, s0, y1);
        g.lineTo(s1, y1);
        g.bezierCurveTo(s1, middle, x1, middle, x1, y0);
        g.closePath();
        g.fill();
      });
    });
    const strong = (id: string) => (part !== undefined ? part.id === id : playing === undefined || playing.length === 0 || playing.includes(id));
    for (let x = 0; x < w; x += 3) {
      const t = within.start + (x / w) * long;
      const its = partAt(parts, t);
      const half = Math.max(0.6, loudest(now, t, t + (3 / w) * long) * (high / 2 - 3));
      g.globalAlpha = its === undefined ? 0.4 : strong(its.id) ? 1 : 0.3;
      g.fillStyle = its === undefined ? GREY : SPOT_COLOURS[its.role];
      g.fillRect(x, top + high / 2 - half, 2, 2 * half);
    }
    for (const it of parts) {
      const chosen = it.id === making || it.id === part?.id || playing?.includes(it.id) === true;
      const [left, right] = [across(it.start, w), across(it.end, w)];
      g.fillStyle = g.strokeStyle = SPOT_COLOURS[it.role];
      g.globalAlpha = chosen ? 0.2 : 0.08;
      g.beginPath();
      g.roundRect(left + 0.5, top, Math.max(2, right - left - 1), high, 6);
      g.fill();
      g.globalAlpha = chosen ? 1 : strong(it.id) ? 0.5 : 0.2;
      g.lineWidth = chosen ? 1.6 : 1;
      g.stroke();
    }
    g.globalAlpha = 1;
    g.fillStyle = "#fff";
    for (const places of lit.values()) for (const t of places) g.fillRect(across(t, w) - 1, top, 2, high);
  };
  const paint = () => {
    for (const { canvas: it, draw } of pictures) {
      const on = it.isConnected ? sized(it) : undefined;
      if (on !== undefined) draw(on);
    }
    if (open === BLEND) return paintTouch();
    place();
    paintMap(sounding());
  };

  // A tap on the wave opens the part there, or leaves the one open; a drag on the one shaped slides it, or an end of it; anywhere else it marks a region.
  let drag: { readonly pointer: number; readonly x: number; readonly t: number; readonly end: "start" | "end" | undefined; readonly slides: SoundPart | undefined; readonly was: readonly SoundPart[]; moved: boolean } | undefined;
  const timeAt = (event: PointerEvent) => {
    const { left, width } = map.getBoundingClientRect();
    return clamp(within.start + ((event.clientX - left) / width) * long, within.start, within.end);
  };
  for (const it of [wave, ...edges]) {
    it.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || drag !== undefined || loaded === undefined) return;
      const t = timeAt(event);
      it.setPointerCapture(event.pointerId);
      drag = { pointer: event.pointerId, x: event.clientX, t, end: it.dataset.end as "start" | "end" | undefined, slides: shaped !== undefined && t >= shaped.start && t < shaped.end ? shaped : undefined, was: parts, moved: false };
    });
    it.addEventListener("pointermove", (event) => {
      if (drag?.pointer !== event.pointerId || (!drag.moved && Math.abs(event.clientX - drag.x) < DRAGGED)) return;
      drag.moved = true;
      const t = timeAt(event);
      if (drag.end !== undefined) parts = withEnd(drag.was, shaped!.id, drag.end, t, within);
      else if (drag.slides !== undefined) parts = slidTo(drag.was, shaped!.id, drag.slides.start + t - drag.t, within);
      else if (mark !== undefined && drag.was.length < MOST_PARTS) {
        const made = newPart(drag.was, drag.t, t, within, "region");
        making = made.id;
        parts = [...drag.was, made];
      } else return;
      place();
      paintMap(sounding());
    });
    it.addEventListener("pointerup", (event) => {
      if (drag?.pointer !== event.pointerId) return;
      const { moved, end, t, was } = drag;
      drag = undefined;
      if (moved) {
        const made = making === undefined ? undefined : parts.find(({ id }) => id === making);
        making = undefined;
        if (made !== undefined) region(made.start, made.end, was);
        else if (parts !== was) marked(parts, at.open, slot === undefined ? parts.find(({ id }) => id === shaped!.id) : { soon: slot }, was);
        return;
      }
      if (end !== undefined) return;
      const its = partAt(parts, t);
      if (its !== undefined) into(partOpen(its.id), its)();
      else if (part !== undefined) at.go(undefined);
    });
    it.addEventListener("pointercancel", (event) => {
      if (drag?.pointer !== event.pointerId) return;
      parts = drag.was;
      drag = making = undefined;
      paint();
    });
  }

  // ---- What is chosen from ----
  const chosen = behaviourOf(play);
  const behaviours = () => {
    const kept = { ...(play.sound === undefined ? {} : { sound: play.sound }), ...(play.on === undefined ? {} : { on: play.on }), ...(play.blend === undefined ? {} : { blend: play.blend }), ...(play.tune === undefined ? {} : { tune: play.tune }) };
    return Object.entries(BEHAVIOURS).map(([name, it]) => card(name, name === chosen, () => heard("Across", () => set({ ...kept, ...it })), picture(() => sketch(it, ground(), hooks.period()))));
  };
  const field = (level: string, value: string, face: IconName) => button("voice-field", `${level}: ${value}`, undefined, into(level), icon(face), el("span", "", value), icon("down"));
  const setBend = (name: GestureName, next: readonly Pull[]) => heard(name, () => {
    const { [GESTURE_BENDS[name]]: _was, ...others } = play.bends;
    set({ ...play, bends: next.length === 0 ? others : { ...others, [GESTURE_BENDS[name]]: next } });
  });
  /** A value as a slider under its name: `said` while it moves, `done` once let go. */
  const knob = (name: HTMLElement, label: string, value: number, [min, max, step]: readonly [number, number, number], said: (v: number) => string, done: (v: number) => void, live?: (v: number) => void) => {
    const [amount, told] = [el("input", ""), el("output", "", said(value))];
    Object.assign(amount, { type: "range", min: String(min), max: String(max), step: String(step), value: String(value) });
    amount.setAttribute("aria-label", label);
    amount.addEventListener("input", () => {
      told.textContent = said(+amount.value);
      live?.(+amount.value);
    });
    amount.addEventListener("change", () => done(+amount.value));
    return el("div", "voice-amount", name, amount, told);
  };
  const percent = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}%`;
  const pullsOf = (name: GestureName) => play.bends[GESTURE_BENDS[name]] ?? [];
  const amounts = (name: GestureName, titled: (pull: Pull) => HTMLElement) => pullsOf(name).map((pull, k) =>
    knob(titled(pull), `${name}, ${BENT_LABELS[pull.to]}`, pull.amount, [-1, 1, 0.05], percent, (v) => setBend(name, pullsOf(name).map((it, i) => (i === k ? { ...it, amount: Math.abs(v) < 0.04 ? 0 : v } : it)))));

  /** The first of its moments that plays its tune through. */
  const sings = SLOTS.find((it) => HOWS[play.slots[it]?.how ?? ""]?.tune === "all");
  const tuned = open !== TUNE ? undefined : tuneView({
    key: hooks.key, tune: play.tune ?? FIRST_TUNE, note: hooks.pitch(), high: room === "high",
    set: (tune) => set({ ...play, tune }),
    hear: hooks.note,
    beat: () => (singing === hooks.key ? hooks.beat() : undefined),
    tempo: hooks.tempo,
  });
  if (open === SOUND) box.append(sounds());
  else if (tuned !== undefined) box.append(...tuned.elements, chips("Played by", SLOTS.map((it) => {
    const its = play.slots[it];
    const on = HOWS[its?.how ?? ""]?.tune !== undefined;
    return chip(SLOT_LABELS[it], on, () => {
      const { [it]: _was, ...others } = play.slots;
      set({ ...play, tune: play.tune ?? FIRST_TUNE, slots: on ? others : { ...others, [it]: { ...(its ?? { spot: "hit" as const }), how: it === "touch" ? "Note" : "Tune" } } });
    });
  })));
  else if (open === BEHAVIOUR) box.append(group("Behaviours", "voice-cards", behaviours()));
  else if (open === BLEND) {
    const now = blend === undefined ? AS_IT_IS : touchupOf(blend);
    const more = strip("Remixes", []);
    box.append(map, strip("Touch-ups", [[AS_IT_IS, undefined] as const, ...Object.entries(TOUCHUPS)].map(([name, it]) => card(name, name === now, () => setBlend(it), touchPicture(it)))),
      ...(room !== "high" ? [] : [group("Blend", "voice-amounts", BLENDED.map((which) => {
        const changed = (v: number): Blend => {
          const { joins: own, ...others } = blend ?? UNBLENDED;
          // All its fades at once.
          return { ...others, ...(own === undefined || which === "fade" ? {} : { joins: own }), [which]: v };
        };
        return knob(el("span", "", BLENDED_LABELS[which]), BLENDED_LABELS[which], (blend ?? UNBLENDED)[which], [0, 1, which === "fade" ? 0.02 : 0.05], (v) => (which === "fade" ? `${v.toFixed(2)} s` : `${Math.round(v * 100)}%`), (v) => setBlend(changed(v)), (v) => {
          blend = changed(v);
          paintTouch();
        });
      }))]), more);
    remixCards(more.querySelector<HTMLElement>(".voice-strip")!);
  } else if (slot !== undefined) {
    const now = play.slots[slot];
    const past = cleared.get(`${hooks.key} ${slot}`);
    const how = now?.how ?? past?.how ?? proposed(slot)[0]!.how;
    /** What is chosen, pressed again: the moment plays nothing. */
    const clear = () => {
      cleared.set(`${hooks.key} ${slot}`, now!);
      setSlot(slot, undefined);
    };
    /** What is chosen says that a press takes it away. */
    const choice = (it: HTMLElement, on: boolean) => {
      if (on) it.append(icon("x"));
      return it;
    };
    const choices: Pick<Slotted, "spot" | "part">[] = [
      ...[...parts].sort((a, b) => a.start - b.start).map(({ id, role }) => ({ spot: role as Spot, part: id })),
      ...(played({ spot: "hit" }).length === 2 ? [{ spot: "hit" as const }] : []),
      { spot: "all" as const },
    ];
    const id = (it: Pick<Slotted, "spot" | "part">) => played(it).map((one) => one.id).join();
    const add = button("voice-card add", "New region", undefined, () => {
      const free = roomFor(parts, within);
      region(free.start, free.end);
    }, "+ Region");
    add.disabled = parts.length >= MOST_PARTS;
    box.append(map, strip("Plays", [...(mark === undefined ? [] : [add]), ...choices.map((it) => {
      const on = now !== undefined && id(it) === id(now);
      return choice(card(nameOf(it), on, () => (on ? clear() : setSlot(slot, { how, ...it })), pictured(slot, { how: "Once", ...it }), colourOf(it)), on);
    })]), strip("Does", proposed(slot, now ?? past).map((it) => {
      const on = it.how === now?.how;
      return choice(card(it.how, on, () => (on ? clear() : setSlot(slot, it)), pictured(slot, it)), on);
    })));
  } else if (part !== undefined) {
    const colour = SPOT_COLOURS[part.role];
    box.append(map, chips("Played by", SLOTS.map((it) => {
      const on = uses(it, part.id);
      return chip(SLOT_LABELS[it], on, () => setSlot(it, on ? undefined : { how: play.slots[it]?.how ?? proposed(it)[0]!.how, spot: part.role, part: part.id }), colour);
    })));
    if (mark !== undefined) {
      // Called by its kind, or by any name of one's own.
      const called = (it: Omit<SoundPart, "name"> & { readonly name?: string }) => marked(parts.map((one) => (one.id === part.id ? it : one)), at.open, it);
      const own = coloured(el("input", "voice-name"), colour);
      const now = part.name ?? (part.role === "region" ? partName(parts, part) : "");
      Object.assign(own, { type: "text", value: now, placeholder: "Name", maxLength: 24, autocomplete: "off", enterKeyHint: "done" });
      own.setAttribute("aria-label", "Name");
      own.toggleAttribute("data-on", now !== "");
      own.addEventListener("focus", () => own.select());
      own.addEventListener("keydown", (event) => event.key === "Enter" && own.blur());
      own.addEventListener("change", () => own.value.trim() !== now && called(named(part, own.value)));
      const row = chips("Name", [own, ...ROLES.map((role) => chip(ROLE_LABELS[role], role === part.role && part.name === undefined, () => (role !== part.role || part.name !== undefined) && called(named({ ...part, role }, "")), SPOT_COLOURS[role]))]);
      row.classList.add("naming");
      box.append(row);
    }
    if (mark !== undefined && room === "high") box.append(coloured(group("Edges", "voice-amounts", (["start", "end"] as const).map((end) => {
      const label = end === "start" ? "Starts" : "Ends";
      const moved = (v: number) => withEnd(parts, part.id, end, within.start + v, within);
      const was = parts;
      return knob(el("span", "", label), label, part[end] - within.start, [0, long, 0.01], (v) => `${v.toFixed(2)} s`, (v) => {
        const next = moved(v);
        marked(next, at.open, next.find(({ id }) => id === part.id), was);
      }, (v) => {
        parts = moved(v);
        place();
        paintMap(sounding());
      });
    })), colour));
  } else if (gesture !== undefined) {
    const pulls = pullsOf(gesture);
    box.append(map, strip("Changes", BENT.map((to) => {
      const on = pulls.some((pull) => pull.to === to);
      return chip(BENT_LABELS[to], on, () => setBend(gesture, on ? pulls.filter((pull) => pull.to !== to) : [...pulls.slice(-(MOST_PULLS - 1)), { to, amount: 0.5 }]));
    })), el("div", "voice-amounts", ...amounts(gesture, ({ to }) => el("span", "", BENT_LABELS[to]))));
  } else {
    const all = [...hooks.sounds.scene, ...hooks.sounds.library];
    const name = play.sound === undefined ? titled(hooks.own()) : all.find(({ id }) => id === play.sound)?.name ?? "Missing";
    const add = button("voice-field add", "New region", undefined, () => {
      const free = roomFor(parts, within);
      region(free.start, free.end);
    }, "+ Region");
    add.disabled = parts.length >= MOST_PARTS;
    const tune = button("voice-field add", TUNE, undefined, into(TUNE), icon("sequence"), TUNE);
    box.append(map, el("div", "voice-fields", field(SOUND, name, play.sound === undefined ? "voice" : "sound"), ...(room === "high" ? [] : [field(BEHAVIOUR, chosen ?? "Custom", "sequence")]), tune, ...(mark === undefined ? [] : [add])));
    const bends = (it: GestureName) => pullsOf(it).map(({ to }) => BENT_LABELS[to]);
    if (room === "high") {
      const unused = NAMES.filter((it) => pullsOf(it).length === 0);
      box.append(el("div", "voice-row", el("span", "", "Gestures"), group("Gestures", "voice-amounts", [
        ...NAMES.flatMap((it) => amounts(it, ({ to }) => button("voice-knob", `${it}: ${BENT_LABELS[to]}`, undefined, into(it, it), it, el("small", "", BENT_LABELS[to])))),
        ...(unused.length === 0 ? [] : [el("div", "voice-tos", ...unused.map((it) => chip(`${it} +`, undefined, into(it, it), "", `${it}: nothing`)))]),
      ])), el("div", "voice-row", el("span", "", BEHAVIOUR), group("Behaviours", "voice-cards", behaviours())));
    } else box.append(group("Gestures", "voice-gestures", NAMES.map((it) => {
      const what = bends(it);
      return button(`voice-gesture ${it.toLowerCase()}`, [it, ...what].join(", "), undefined, into(it, it), icon(FACES[it]), el("span", "", it), ...(what.length === 0 ? [] : [el("small", "", what.length > 1 ? `${what[0]} +${what.length - 1}` : what[0]!)]));
    })));
  }

  // ---- What is done to the level itself ----
  const tool = (label: string, face: IconName, run: () => void, can = true) => {
    const it = button("voice-tool", label, undefined, run, icon(face));
    it.title = label;
    it.disabled = !can;
    return it;
  };
  const past = before.get(known) ?? [];
  const jumps = open !== undefined || loaded === undefined ? 0 : [true, false].reduce((most, tap) => Math.max(most, jumpsIn(whole(play, blend, measures()!, tap))), 0);
  const tools = [
    ...(open !== undefined ? [] : [button("voice-blend", jumps === 0 ? BLEND : `${BLEND}: ${jumps} ${jumps === 1 ? "jump" : "jumps"}`, undefined, into(BLEND), BLEND, ...(jumps === 0 ? [] : [el("em", "", String(jumps))]))]),
    ...(open !== BLEND ? [] : [true, false].map((tap) => {
      const it = button("voice-blend", tap ? "A tap" : "A hold", tapping === tap, () => {
        tapping = tap;
        heard(blendGesture(), () => at.go(BLEND));
      }, tap ? "Tap" : "Hold");
      return it;
    })),
    ...(mark === undefined || past.length === 0 || (open !== undefined && part === undefined && slot === undefined) ? [] : [tool("Undo", "undo", () => {
      const { parts: was, key, slots } = past.at(-1)!;
      before.set(known, past.slice(0, -1));
      // What it changed of the moments goes back too, but for one changed again since.
      const back = key !== hooks.key ? [] : slots.filter((it) => JSON.stringify(play.slots[it.slot]) === JSON.stringify(it.now));
      const kept = Object.fromEntries(SLOTS.flatMap((it) => {
        const its = back.some((one) => one.slot === it) ? back.find((one) => one.slot === it)!.was : play.slots[it];
        return its === undefined ? [] : [[it, its]];
      }));
      marked(was, part === undefined || was.some(({ id }) => id === part.id) ? at.open : undefined, undefined, parts, kept, true);
    })]),
    ...(part === undefined || mark === undefined ? [] : [
      tool("Copy", "duplicate", () => {
        const free = within.end - part.end;
        const by = free > 0.1 ? Math.min(free, 0.12) : -Math.min(part.start - within.start, 0.12);
        const copy = { ...named(part, ""), id: newPartId(parts), start: part.start + by, end: part.end + by };
        marked([...parts, copy], partOpen(copy.id), copy);
      }, parts.length < MOST_PARTS),
      tool("Delete", "trash", () => marked(parts.filter(({ id }) => id !== part.id), undefined)),
    ]),
    ...(slot === undefined || HOWS[play.slots[slot]?.how ?? ""]?.tune === undefined ? [] : [button("voice-blend", TUNE, undefined, into(TUNE), TUNE)]),
    ...(open !== TUNE || sings === undefined ? [] : [((on) => {
      const it = tool(on ? "Stop" : "Hear", on ? "pause" : "play", () => {
        singing = on ? undefined : hooks.key;
        if (on) press(undefined);
        trying = undefined;
        at.go(TUNE);
      });
      it.setAttribute("aria-pressed", String(on));
      return it;
    })(singing === hooks.key)]),
    // What it plays, opened whole: its marks, its levels, its trim.
    ...((open !== undefined && open !== SOUND) || play.sound === undefined || !hooks.sounds.scene.concat(hooks.sounds.library).some(({ id }) => id === play.sound) ? [] : [tool("Edit sound", "edit", () => hooks.manage(play.sound))]),
    ...(open === SOUND || open === BEHAVIOUR || open === TUNE || (slot !== undefined && play.slots[slot] === undefined) ? [] : [
      tool("Hear", "play", () => (part !== undefined ? hearPart(part) : slot !== undefined ? alone(slot) : start(open === BLEND ? blendGesture() : GESTURES[gesture ?? "Hold"], performance.now()))),
    ]),
  ];

  // ---- Heard without a finger ----
  const press = (touch: Touch | undefined, only?: Slot) => {
    playedBy = touch === undefined && only === undefined ? undefined : box;
    hooks.press(touch, only);
  };
  function start(it: Gesture, from: number, only?: Slot): void {
    trying = { gesture: it, from, ...(only === undefined ? {} : { alone: only }) };
    if (from <= performance.now()) press(only === "rest" ? undefined : gestureAt(it, 0), only);
  }
  function alone(it: Slot, after = 0): void {
    if (play!.slots[it] !== undefined) start(PART_GESTURES[it], performance.now() + after, it);
  }
  function hearPart(it: Stretch): void {
    if (trying !== undefined) press(undefined);
    trying = undefined;
    hooks.hear(it);
  }
  const go = () => {
    if (trying === undefined) return;
    const { gesture: it, from, alone: only } = trying;
    const t = (performance.now() - from) / 1000;
    if (t < 0) return;
    const touch = gestureAt(it, t);
    if (touch !== undefined) return void (only !== "rest" && press(touch, only));
    press(undefined);
    trying = undefined;
    if (it.then !== undefined) start(it.then, performance.now() + it.then.after * 1000);
  };

  if (singing !== undefined && (open !== TUNE || sings === undefined || singing !== hooks.key)) singing = undefined;
  if (singing !== undefined) start({ lasts: SINGS }, performance.now(), sings);

  let frames = 0;
  let shape = "";
  let lit = false;
  const frame = () => {
    if (!box.isConnected) {
      if (playedBy === box) {
        singing = undefined;
        hooks.press(undefined);
      }
      return;
    }
    // More room or less, or the sound is read: made for what there is now.
    if (drag === undefined && (at.room() !== room || (loaded === undefined && hooks.loaded() !== undefined))) return at.go(at.open);
    if (picked !== undefined && performance.now() > picked.until) picked = undefined;
    if (picked !== undefined && (picked.key ?? hooks.key) === hooks.key && loaded !== undefined && ++frames > CHOSEN) {
      picked = undefined;
      start(GESTURES.Hold, performance.now());
    }
    go();
    loaded = hooks.loaded() ?? loaded;
    const size = `${box.clientWidth} ${map.clientHeight}`;
    if (size !== shape) {
      shape = size;
      paint();
    }
    tuned?.paint();
    const now = sounding();
    if (now.size > 0 || lit) paintMap(now);
    lit = now.size > 0;
    for (const [name, it] of moments) it.classList.toggle("sounds", now.has(name));
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(() => {
    for (const { strip: it, key } of strips) {
      const on = it.querySelector<HTMLElement>('[aria-pressed="true"]');
      it.scrollLeft = swiped.get(key) ?? (on === null || on.offsetLeft + on.offsetWidth < it.clientWidth - 12 ? 0 : on.offsetLeft - 60);
    }
    frame();
  });
  // At once, while the press that chose it may still let the page sound.
  const by = toHear;
  toHear = undefined;
  if (typeof by === "object" && "soon" in by) alone(by.soon, READ_AGAIN);
  else if (typeof by === "object") "lasts" in by ? start(by, performance.now()) : hearPart(by);
  else if (by !== undefined) {
    const only = SLOTS.find((it) => it === by);
    if (only !== undefined) alone(only);
    else start(GESTURES[by as GestureName], performance.now());
  }
  const title = slot !== undefined ? SLOT_LABELS[slot] : part !== undefined ? partName(parts, part) : open;
  return { element: box, title, tools };
}
