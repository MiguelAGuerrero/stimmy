// A voice's view (docs/voices-plan.md), one of a shape's or a voice's own.
// At rest, only what it is (docs/mockups/voice-simple.html):
//
//   two fields   its sound, and its behaviour
//   the parts    a touch as one picture: at rest, touched, held, let go
//   gestures     a tap, a hold, across, up and a flick, each with what it bends
//
// What is chosen from shows for the one pressed alone, a level of the trail
// (`at`), and pressing it is hearing it: a part, and the sequences that suit
// it, on the sound's own wave for the stretch it reads; a gesture, and what it
// bends, by how much; the sounds; the behaviours. Any choice made is heard at
// once by the same touch. A finger plays it on the shape, in the scene over
// this view.
//
// Its loudness, pitch and brightness are values like any other, in its Sound view.

import type { Loaded } from "../audio/played.ts";
import { BEHAVIOURS, behaviourOf, BENT, BENT_LABELS, GESTURE_BENDS, gestureAt, GESTURES, MOST_PULLS, PART_GESTURES, proposed, sketch, SKETCHED, slotAlone, SLOT_LABELS, SLOTS, SPOT_LABELS, stretchOf, type Behaviour, type Gesture, type GestureName, type Play, type Pull, type Slot, type Spot, type Touch, type VoiceStep } from "../sources/voice.ts";
import { partAt, ROLES } from "../sources/parts.ts";
import { el } from "./dom.ts";
import { icon, type IconName } from "./icons.ts";

/** Where the view is: the part of it gone into, by its label, and how to go to another, or back up. */
export interface VoiceAt {
  readonly open: string | undefined;
  readonly go: (part: string | undefined) => void;
}

export interface VoiceViewHooks {
  /** Whose view it is. */
  readonly key: string;
  readonly at: VoiceAt;
  /** What it plays; undefined where there is no voice yet. */
  readonly play: Play | undefined;
  readonly sounds: Readonly<Record<"scene" | "library", readonly { readonly id: string; readonly name: string }[]>>;
  /** A sound was chosen: undefined, a tone. Where there is no voice, one is added. */
  readonly choose: (sound: string | undefined) => void;
  readonly import: () => void;
  /** Take the voice away. */
  readonly remove: () => void;
  readonly set: (play: Play) => void;
  /** The sound it plays, once it is read. */
  readonly loaded: () => Loaded | undefined;
  readonly period: () => number;
  /** Played: where the touch is, or let go; or one part of it alone (at rest, without a touch). */
  readonly press: (touch: Touch | undefined, alone?: Slot) => void;
  readonly trace: () => { readonly steps: readonly VoiceStep[]; readonly now: number };
}

const SPOT_COLOURS: Record<Spot, string> = { windup: "#ffd35a", attack: "#ff8c9a", release: "#6fc3ff", hit: "#c3a6e8", all: "#9ba4dc" };
const SOUND = "Sound";
const BEHAVIOUR = "Behaviour";
/** The seconds of a sketch each part is shown by. */
const SHOWN: Readonly<Record<Slot, readonly [number, number]>> = { rest: [0, 1.6], touch: [SKETCHED.down, 1.1], hold: [SKETCHED.down, SKETCHED.up], go: [SKETCHED.up, SKETCHED.end] };
const FACES: Record<GestureName, IconName> = { Tap: "moment", Hold: "span", Across: "direction", Up: "direction", Flick: "swell" };
const NAMES = Object.keys(GESTURES) as GestureName[];
/** The colour of the part of the sound at `t`; grey where none is marked. */
const colourAt = (t: number, { ground }: Loaded) => { const at = partAt(ground.parts, t); return at === undefined ? "#7c83a3" : SPOT_COLOURS[at.role]; };
/** The first and last phase each stretch of a sound takes in. */
const SPANS: Readonly<Record<Spot, readonly [number, number]>> = { windup: [0, 0], attack: [1, 1], release: [2, 2], hit: [1, 2], all: [0, 2] };

/** What is to be heard by the view made next: a gesture, or a part alone. */
let toHear: GestureName | Slot | undefined;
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
/** Steps as bars: as high as they are loud, as far up as they are high, in the colour of the part they read. */
function bars({ g, w, h }: { g: CanvasRenderingContext2D; w: number; h: number }, steps: readonly VoiceStep[], loaded: Loaded | undefined, x: (t: number) => number): void {
  for (const step of steps) {
    const left = x(step.at);
    const right = Math.max(left + 1.5, x(step.at + (step.grain ? Math.min(0.03, step.lasts) : step.lasts)) - 1);
    if (right < 0 || left > w) continue;
    const high = Math.max(2, Math.min(1, step.strength * (step.grain ? 0.7 : 1)) * h * 0.6);
    const top = (h - high) * (1 - Math.max(0, Math.min(1, (step.semitones + 14) / 42)));
    g.fillStyle = loaded === undefined ? SPOT_COLOURS.attack : colourAt(step.from + 0.002, loaded);
    g.globalAlpha = step.grain ? 0.6 : 0.9;
    if (step.grain || right - left < 4) g.fillRect(left, top, Math.min(2.5, right - left), high);
    else {
      g.beginPath();
      g.moveTo(left, top + high);
      g.lineTo(left, top);
      g.lineTo(right, top + high - 1);
      g.lineTo(right, top + high);
      g.fill();
    }
  }
  g.globalAlpha = 1;
}

export function voiceView(hooks: VoiceViewHooks): HTMLElement {
  const { play, at } = hooks;
  const box = el("div", "voice-view");
  const open = play === undefined ? SOUND : at.open;
  if (open !== undefined) box.dataset.open = open;

  /** Make a change, or go to a part, and hear it: the view is made anew by it. */
  const heard = (by: GestureName | Slot, run: () => void) => {
    toHear = by;
    run();
    toHear = undefined;
  };
  /** Into a part, heard, or back up from it. */
  const into = (part: string, by?: GestureName | Slot) => () => (open === part ? at.go(undefined) : by === undefined ? at.go(part) : heard(by, () => at.go(part)));
  const button = (className: string, label: string, pressed: boolean, run: () => void, ...inside: (Node | string)[]) => {
    const b = el("button", className, ...inside);
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.setAttribute("aria-pressed", String(pressed));
    b.addEventListener("click", run);
    return b;
  };
  const group = (label: string, className: string, items: readonly Node[]) => {
    const it = el("div", className, ...items);
    it.setAttribute("role", "group");
    it.setAttribute("aria-label", label);
    return it;
  };

  // ---- Pictures, drawn once they are in the page and the sound is read ----
  const pictures: { readonly canvas: HTMLCanvasElement; readonly draw: (on: { g: CanvasRenderingContext2D; w: number; h: number }, loaded: Loaded | undefined) => void }[] = [];
  const picture = (draw: (typeof pictures)[number]["draw"]) => {
    const canvas = el("canvas", "");
    canvas.setAttribute("aria-hidden", "true");
    pictures.push({ canvas, draw });
    return canvas;
  };
  /** What a touch plays, between two moments of it. */
  const stepsOf = (it: Behaviour, [from, to]: readonly [number, number] = [0, SKETCHED.end], margin = 0) => picture((on, loaded) => {
    if (loaded === undefined) return;
    const { w } = on;
    bars(on, sketch(it, loaded.ground, hooks.period()).filter((step) => step.at < to), loaded, (t) => margin + ((t - from) / (to - from)) * (w - margin));
  });
  const paint = () => {
    const loaded = hooks.loaded();
    for (const { canvas, draw } of pictures) {
      const on = canvas.isConnected ? sized(canvas) : undefined;
      if (on !== undefined) draw(on, loaded);
    }
  };

  const cards = (label: string, className: string, items: readonly HTMLElement[]) => {
    const it = group(label, `voice-cards scroll-x ${className}`, items);
    const key = `${hooks.key} ${label}`;
    it.addEventListener("scroll", () => void swiped.set(key, it.scrollLeft), { passive: true });
    requestAnimationFrame(() => {
      const on = it.querySelector<HTMLElement>('[aria-pressed="true"]');
      it.scrollLeft = swiped.get(key) ?? (on === null ? 0 : on.offsetLeft - it.offsetLeft - 96);
    });
    return it;
  };
  const card = (name: string, on: boolean, run: () => void, face: Node) => button("voice-card", name, on, run, el("span", "", name), face);

  // ---- What it is ----
  const all = [...hooks.sounds.scene, ...hooks.sounds.library];
  const soundName = play === undefined ? "None" : play.sound === undefined ? "Tone" : all.find(({ id }) => id === play.sound)?.name ?? "Missing";
  const field = (part: string, value: string, face: IconName) => button("voice-field", `${part}: ${value}`, open === part, into(part), icon(face), el("span", "", value), icon("down"));

  const sounds = () => {
    const one = (name: string, face: IconName, on: boolean, run: () => void) => button("voice-field", name, on, run, icon(face), el("span", "", name));
    const some = (list: readonly { readonly id: string; readonly name: string }[]) => list.map(({ id, name }) => one(name, "sound", play?.sound === id, () => heard("Hold", () => hooks.choose(id))));
    return group("Sounds", "voice-sounds", [
      one("None", "x", play === undefined, () => play !== undefined && hooks.remove()),
      one("Tone", "voice", play !== undefined && play.sound === undefined, () => heard("Hold", () => hooks.choose(undefined))),
      one("Import", "import", false, hooks.import),
      ...some(hooks.sounds.scene),
      ...(hooks.sounds.library.length === 0 ? [] : [el("small", "", "Library"), ...some(hooks.sounds.library)]),
    ]);
  };
  if (play === undefined) {
    box.append(sounds());
    return box;
  }
  const chosen = behaviourOf(play);
  box.append(el("div", "voice-fields", field(SOUND, soundName, play.sound === undefined ? "voice" : "sound"), field(BEHAVIOUR, chosen ?? "Custom", "sequence")));

  // ---- A touch, in its parts ----
  const parts = new Map(SLOTS.map((slot) => {
    const label = SLOT_LABELS[slot];
    const plays = play.slots[slot];
    return [slot, button("voice-part", `${label}: ${plays?.how ?? "nothing"}`, open === label, into(label, slot), el("span", "", label), plays === undefined ? icon("add") : stepsOf(slotAlone(play, slot), SHOWN[slot], 4))] as const;
  }));
  box.append(group("Parts of a touch", "voice-parts", [...parts.values()]));

  // ---- What is chosen from ----
  /** The stretch of the sound a part reads, on its wave: a touch for one phase, a drag over more. */
  const stretch = (slot: Slot, { how, spot }: NonNullable<Play["slots"][Slot]>) => {
    let over = SPANS[spot];
    let from: number | undefined;
    const spotOver = () => (Object.keys(SPANS) as Spot[]).find((it) => SPANS[it][0] === over[0] && SPANS[it][1] === over[1])!;
    const wave = button("voice-wave", `Part of the sound: ${SPOT_LABELS[spot]}`, false, () => {}, picture(({ g, w, h }, loaded) => {
      if (loaded === undefined) return;
      const { part, peak } = loaded.ground;
      const long = part.end - part.start;
      for (let x = 0; x < w; x += 3) {
        const t = part.start + (x / w) * long;
        const high = Math.max(1, peak(t) * (h - 6));
        g.fillStyle = colourAt(t, loaded);
        g.fillRect(x, (h - high) / 2, 2, high);
      }
      const [left, right] = (({ start, end }) => [start, end])(stretchOf(spotOver(), loaded.ground)).map((t) => ((t - part.start) / long) * w) as [number, number];
      g.fillStyle = "#0a0b12c8";
      g.fillRect(0, 0, left, h);
      g.fillRect(right, 0, w - right, h);
      g.strokeStyle = "#e8eaf6";
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(left + 1, 1, Math.max(2, right - left - 2), h - 2, 8);
      g.stroke();
    }));
    wave.removeAttribute("aria-pressed");
    /** Which kind of part is under the finger, wherever in the sound it is. */
    const phaseUnder = (event: PointerEvent) => {
      const ground = hooks.loaded()?.ground;
      if (ground === undefined) return undefined;
      const { left, width } = wave.getBoundingClientRect();
      const { part, parts } = ground;
      const at = partAt(parts, part.start + ((event.clientX - left) / width) * (part.end - part.start));
      return at === undefined ? undefined : ROLES.indexOf(at.role);
    };
    const set = (next: Spot) => heard(slot, () => hooks.set({ ...play, slots: { ...play.slots, [slot]: { how, spot: next } } }));
    const cover = (to: number) => {
      over = [Math.min(from!, to), Math.max(from!, to)];
      // A wind-up and its attack go with the rest: there is no stretch of the two alone.
      if (over[0] === 0 && over[1] === 1) over = [0, 2];
      paint();
    };
    wave.addEventListener("pointerdown", (event) => {
      const on = event.button === 0 ? phaseUnder(event) : undefined;
      if (on === undefined) return;
      wave.setPointerCapture(event.pointerId);
      from = on;
      cover(on);
    });
    wave.addEventListener("pointermove", (event) => from !== undefined && cover(phaseUnder(event) ?? from));
    wave.addEventListener("pointerup", () => {
      if (from === undefined) return;
      from = undefined;
      set(spotOver());
    });
    wave.addEventListener("pointercancel", () => {
      from = undefined;
      over = SPANS[spot];
      paint();
    });
    wave.addEventListener("keydown", (event) => {
      const by = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      const order: readonly Spot[] = ["windup", "attack", "release", "hit", "all"];
      const next = order[order.indexOf(spot) + by];
      if (by === 0 || next === undefined) return;
      event.preventDefault();
      set(next);
      document.querySelector<HTMLElement>(".voice-wave")?.focus();
    });
    return wave;
  };
  const sequences = (slot: Slot) => {
    const now = play.slots[slot];
    const set = (next: Play["slots"][Slot]) => {
      const { [slot]: _was, ...others } = play.slots;
      hooks.set({ ...play, slots: next === undefined ? others : { ...others, [slot]: next } });
    };
    const label = SLOT_LABELS[slot];
    box.append(cards(`${label}: sequences`, "", [
      ...proposed(slot, now).map((it) => card(it.how, it.how === now?.how, () => heard(slot, () => set(it)), stepsOf({ slots: { [slot]: it }, bends: {} }, slot === "hold" ? SHOWN.hold : slot === "go" ? SHOWN.go : [slot === "rest" ? 0 : SKETCHED.down, slot === "rest" ? 2.4 : 2]))),
      ...(now === undefined ? [] : [card("None", false, () => set(undefined), icon("x"))]),
    ]));
    if (now !== undefined) box.append(stretch(slot, now));
  };
  const bends = (gesture: GestureName) => {
    const bend = GESTURE_BENDS[gesture];
    const pulls = play.bends[bend] ?? [];
    const set = (next: readonly Pull[]) => heard(gesture, () => {
      const { [bend]: _was, ...others } = play.bends;
      hooks.set({ ...play, bends: next.length === 0 ? others : { ...others, [bend]: next } });
    });
    box.append(group(`${gesture} changes`, "voice-tos", BENT.map((to) => {
      const on = pulls.some((pull) => pull.to === to);
      return button("voice-to", BENT_LABELS[to], on, () => set(on ? pulls.filter((pull) => pull.to !== to) : [...pulls.slice(-(MOST_PULLS - 1)), { to, amount: 0.5 }]), BENT_LABELS[to]);
    })));
    pulls.forEach((pull, k) => {
      const amount = el("input", "");
      Object.assign(amount, { type: "range", min: "-1", max: "1", step: "0.05", value: String(pull.amount) });
      amount.setAttribute("aria-label", `${BENT_LABELS[pull.to]}, how much`);
      amount.addEventListener("change", () => set(pulls.map((it, i) => (i === k ? { ...it, amount: Math.abs(+amount.value) < 0.04 ? 0 : +amount.value } : it))));
      box.append(el("div", "voice-amount", el("span", "", BENT_LABELS[pull.to]), amount));
    });
  };

  const slot = SLOTS.find((it) => SLOT_LABELS[it] === open);
  const gesture = NAMES.find((it) => it === open);
  if (open === SOUND) box.append(sounds());
  else if (open === BEHAVIOUR) {
    const kept = { ...(play.sound === undefined ? {} : { sound: play.sound }), ...(play.on === undefined ? {} : { on: play.on }) };
    box.append(cards("Behaviours", "two", Object.entries(BEHAVIOURS).map(([name, it]) => card(name, name === chosen, () => heard("Across", () => hooks.set({ ...kept, ...it })), stepsOf(it)))));
  } else if (slot !== undefined) sequences(slot);
  else if (gesture !== undefined) bends(gesture);
  else {
    box.append(group("Gestures", "voice-gestures", NAMES.map((name) => {
      const what = (play.bends[GESTURE_BENDS[name]] ?? []).map(({ to }) => BENT_LABELS[to]);
      const b = button(`voice-gesture ${name.toLowerCase()}`, [name, ...what].join(", "), false, into(name, name), icon(FACES[name]), el("span", "", name), ...(what.length === 0 ? [] : [el("small", "", what.length > 1 ? `${what[0]} +${what.length - 1}` : what[0]!)]));
      b.removeAttribute("aria-pressed");
      return b;
    })));
  }

  // ---- Heard without a finger ----
  let trying: { readonly gesture: Gesture; readonly from: number; readonly alone?: Slot } | undefined;
  const press = (touch: Touch | undefined, alone?: Slot) => {
    playedBy = touch === undefined && alone === undefined ? undefined : box;
    hooks.press(touch, alone);
  };
  const start = (gesture: Gesture, from: number, alone?: Slot) => {
    trying = { gesture, from, ...(alone === undefined ? {} : { alone }) };
    if (from <= performance.now()) press(alone === "rest" ? undefined : gestureAt(gesture, 0), alone);
  };
  const go = () => {
    if (trying === undefined) return;
    const { gesture, from, alone } = trying;
    const t = (performance.now() - from) / 1000;
    if (t < 0) return;
    const touch = gestureAt(gesture, t);
    if (touch !== undefined) return void (alone !== "rest" && press(touch, alone));
    press(undefined);
    trying = undefined;
    if (gesture.then !== undefined) start(gesture.then, performance.now() + gesture.then.after * 1000);
  };

  let was: Loaded | undefined;
  let shape = "";
  const frame = () => {
    if (!box.isConnected) {
      if (playedBy === box) hooks.press(undefined);
      return;
    }
    go();
    // Drawn as the sound is read, and as the drawer changes its height.
    const now = hooks.loaded();
    const size = `${box.clientWidth} ${box.clientHeight} ${parts.get("hold")!.clientHeight}`;
    if (now !== was || size !== shape) {
      [was, shape] = [now, size];
      paint();
    }
    const { steps, now: t } = hooks.trace();
    for (const [name, part] of parts) part.classList.toggle("sounds", steps.some((step) => step.slot === name && step.at <= t && t < step.at + Math.max(0.09, Math.min(0.5, step.lasts))));
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // At once, while the press that chose it may still let the page sound.
  const by = toHear;
  toHear = undefined;
  const alone = SLOTS.find((it) => it === by);
  if (alone !== undefined) {
    if (play.slots[alone] !== undefined) start(PART_GESTURES[alone], performance.now(), alone);
  } else if (by !== undefined) start(GESTURES[by as GestureName], performance.now());
  return box;
}
