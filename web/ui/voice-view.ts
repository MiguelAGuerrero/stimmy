// A voice's view (docs/voices-plan.md), one of a shape's or a voice's own:
//
//   sound        what it plays, one of them: none, a tone, a sound of the
//                scene's or the library's; Import; and a bin
//   behaviours   what a touch plays, as cards drawn from the steps they make
//   the pad      held and slid over, it is played here as the shape is, in
//                Play and in the scene over this view; it shows the steps as
//                they sound, and where the touch is
//   slots        what each part of a touch plays: how, and on which stretch
//   bends        what the rest of the touch does to them
//   the tries    always in view: a tap, a hold, a drag and a flick made for
//                the person, and each part of a touch by itself. A behaviour
//                chosen is heard at once, by the last of them.
//
// Its loudness, pitch and brightness are values like any other, in its Sound view.

import type { Loaded } from "../audio/played.ts";
import { BEHAVIOURS, BEND_LABELS, BENDS, behaviourOf, BENT, BENT_LABELS, gestureAt, GESTURES, HOWS, MOST_PULLS, PART_GESTURES, sketch, SKETCHED, slotAlone, SLOT_LABELS, SLOTS, SPOT_LABELS, SPOTS, type Behaviour, type Bend, type Bent, type Gesture, type Play, type Pull, type Slot, type Spot, type Touch, type VoiceStep } from "../sources/voice.ts";
import { phaseAt } from "../sources/phases.ts";
import { el } from "./dom.ts";
import { icon, type IconName } from "./icons.ts";

export interface VoiceViewHooks {
  /** Whose view it is. */
  readonly key: string;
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
  /** Played: where the finger is, or let go; or one part of it alone (at rest, without a touch). */
  readonly press: (touch: Touch | undefined, alone?: Slot) => void;
  readonly trace: () => { readonly steps: readonly VoiceStep[]; readonly now: number };
}

const SPOT_COLOURS: Record<Spot, string> = { windup: "#ffd35a", attack: "#ff8c9a", release: "#6fc3ff", hit: "#c3a6e8", all: "#9ba4dc" };
/** Seconds the pad shows. */
const SHOWN = 3;
/** What the view is on that is not the voice's data: the slot worked on, by nothing else than where the person left it. */
let slotNow: Slot = "touch";
/** The gesture last tried, the one a chosen behaviour is heard by; and whether what is being chosen is to be heard. */
let triedLast: keyof typeof GESTURES = "Across";
let toHear = false;
/** The view whose touch the voice is under, so that one taken off the page lets go of its own alone. */
let playedBy: HTMLElement | undefined;
const TRY_ICONS: Record<keyof typeof GESTURES, IconName> = { Tap: "moment", Hold: "span", Across: "direction", Up: "direction", Flick: "swell" };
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
    g.fillStyle = SPOT_COLOURS[loaded === undefined ? "attack" : phaseAt(step.from + 0.002, loaded.ground.phases)];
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
  const { play } = hooks;
  const box = el("div", "voice-view");
  const loaded = hooks.loaded();
  const row = (label: string, className: string, items: readonly HTMLElement[]) => {
    const it = el("div", `voice-row scroll-x ${className}`, ...items);
    it.setAttribute("role", "group");
    it.setAttribute("aria-label", label);
    const key = `${hooks.key} ${label}`;
    it.addEventListener("scroll", () => void swiped.set(key, it.scrollLeft), { passive: true });
    requestAnimationFrame(() => {
      const on = it.querySelector<HTMLElement>('[aria-pressed="true"]');
      it.scrollLeft = swiped.get(key) ?? (on === null ? 0 : on.offsetLeft - it.offsetLeft - 40);
    });
    return it;
  };
  const chip = (label: string, on: boolean, run: () => void, face?: IconName) => {
    const b = el("button", "focus-chip", ...(face === undefined ? [] : [icon(face)]), label);
    b.type = "button";
    b.setAttribute("aria-pressed", String(on));
    b.addEventListener("click", run);
    return b;
  };

  /** Make an edit, and hear what it made: the view is made anew by it. */
  const heard = (run: () => void) => {
    toHear = true;
    run();
    toHear = false;
  };

  // ---- What it plays ----
  const missing = play?.sound !== undefined && ![...hooks.sounds.scene, ...hooks.sounds.library].some(({ id }) => id === play.sound);
  const TONE = "tone";
  const sound = el("select", "");
  sound.setAttribute("aria-label", "Sound");
  const now = play === undefined ? "" : play.sound === undefined ? TONE : `:${play.sound}`;
  const option = (name: string, value: string) => new Option(name, value, false, value === now);
  const options = (label: string, all: readonly { readonly id: string; readonly name: string }[]) => {
    const group = el("optgroup", "", ...all.map(({ id, name }) => option(name, `:${id}`)));
    group.label = label;
    return all.length === 0 ? [] : [group];
  };
  sound.append(option("None", ""), option("Tone", TONE), ...(missing ? [option("Missing", now)] : []), ...options("Scene", hooks.sounds.scene), ...options("Library", hooks.sounds.library));
  sound.addEventListener("change", () => {
    if (sound.value === "") return hooks.remove();
    heard(() => hooks.choose(sound.value === TONE ? undefined : sound.value.slice(1)));
  });
  const does = (label: string, face: IconName, run: () => void) => {
    const b = el("button", "voice-more", icon(face));
    b.type = "button";
    b.title = b.ariaLabel = label;
    b.addEventListener("click", run);
    return b;
  };
  box.append(el("div", "voice-sound", icon(play === undefined || play.sound === undefined ? "voice" : "sound"), sound, does("Import a sound", "import", hooks.import), ...(play === undefined ? [] : [does("Remove the voice", "trash", hooks.remove)])));
  if (play === undefined) return box;

  // ---- Pictures, drawn once they are in the page and the sound is read ----
  const pictures: { canvas: HTMLCanvasElement; steps: () => readonly VoiceStep[] }[] = [];
  const picture = (steps: () => readonly VoiceStep[]) => {
    const canvas = el("canvas", "");
    canvas.setAttribute("aria-hidden", "true");
    pictures.push({ canvas, steps });
    return canvas;
  };
  const card = (label: string, on: boolean, steps: () => readonly VoiceStep[], run: () => void) => {
    const b = el("button", "voice-card", el("span", "", label), picture(steps));
    b.type = "button";
    b.setAttribute("aria-pressed", String(on));
    b.addEventListener("click", run);
    return b;
  };
  const sketched = (it: Behaviour) => {
    const now = hooks.loaded();
    return now === undefined ? [] : sketch(it, now.ground, hooks.period());
  };
  const kept = { ...(play.sound === undefined ? {} : { sound: play.sound }), ...(play.on === undefined ? {} : { on: play.on }) };
  const chosen = behaviourOf(play);
  box.append(row("Behaviour", "voice-cards", Object.entries(BEHAVIOURS).map(([name, it]) => card(name, name === chosen, () => sketched(it), () => {
    heard(() => hooks.set({ ...kept, ...it }));
  }))));

  // ---- The pad ----
  const pad = el("button", "voice-pad", icon("hand"), el("canvas", ""));
  pad.type = "button";
  pad.setAttribute("aria-label", "Play it");
  const screen = pad.querySelector("canvas")!;
  let finger: { id: number; x: number; y: number; at: number; speed: number } | undefined;
  /** What is tried now: since when, and which part of the voice alone, if it is one. */
  let trying: { readonly button: HTMLElement; readonly gesture: Gesture; readonly from: number; readonly alone?: Slot } | undefined;
  /** Where the touch is, by a finger or a gesture. */
  let touched: Touch | undefined;
  const press = (touch: Touch | undefined, alone?: Slot) => {
    touched = touch;
    playedBy = touch === undefined && alone === undefined ? undefined : box;
    hooks.press(touch, alone);
  };
  const place = (event: PointerEvent, speed: number): Touch => {
    const at = pad.getBoundingClientRect();
    const share = (v: number, from: number, size: number) => Math.max(-1, Math.min(1, ((v - from) / size) * 2 - 1));
    return { strength: 1, across: share(event.clientX, at.left, at.width), up: -share(event.clientY, at.top, at.height), speed };
  };
  pad.addEventListener("pointerdown", (event) => {
    if (finger !== undefined || event.button !== 0) return;
    pad.setPointerCapture(event.pointerId);
    stopTry();
    finger = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, speed: 0 };
    press(place(event, 0));
  });
  pad.addEventListener("pointermove", (event) => {
    if (finger?.id !== event.pointerId) return;
    const dt = Math.max(4, event.timeStamp - finger.at);
    finger.speed = Math.min(1, Math.hypot(event.clientX - finger.x, event.clientY - finger.y) / dt / 0.6);
    [finger.x, finger.y, finger.at] = [event.clientX, event.clientY, event.timeStamp];
    press(place(event, finger.speed));
  });
  const up = (event: PointerEvent) => {
    if (finger?.id !== event.pointerId) return;
    finger = undefined;
    press(undefined);
  };
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) pad.addEventListener(type, up);
  pad.addEventListener("contextmenu", (event) => event.preventDefault());
  for (const [type, down] of [["keydown", true], ["keyup", false]] as const) {
    pad.addEventListener(type, (event) => {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      if (event.repeat) return;
      stopTry();
      press(down ? { strength: 1, across: 0, up: 0, speed: 0 } : undefined);
    });
  }
  box.append(pad);

  // ---- Each part of a touch ----
  if (play.slots[slotNow] === undefined) slotNow = SLOTS.find((slot) => slot !== "rest" && play.slots[slot] !== undefined) ?? "touch";
  const slots = el("div", "voice-slots");
  const drawSlots = () => {
    const slot = slotNow;
    const now = play.slots[slot];
    const setSlot = (next: Play["slots"][Slot]) => {
      const { [slot]: _was, ...others } = play.slots;
      hooks.set({ ...play, slots: next === undefined ? others : { ...others, [slot]: next } });
    };
    slots.replaceChildren(
      row("Part of the touch", "voice-cards parts", SLOTS.map((which) => card(SLOT_LABELS[which], which === slot, () => sketched(slotAlone(play, which)), () => {
        slotNow = which;
        drawSlots();
        paint();
      }))),
      row(`${SLOT_LABELS[slot]}: how it plays`, "", [
        chip("None", now === undefined, () => setSlot(undefined)),
        ...Object.keys(HOWS).map((how) => chip(how, now?.how === how, () => setSlot({ how, spot: now?.spot ?? (slot === "hold" ? "release" : "hit") }))),
      ]),
      row(`${SLOT_LABELS[slot]}: which part of the sound`, "voice-spots", SPOTS.map((spot) => {
        const b = chip(SPOT_LABELS[spot], now?.spot === spot, () => now !== undefined && setSlot({ ...now, spot }));
        b.style.setProperty("--k", SPOT_COLOURS[spot]);
        b.disabled = now === undefined;
        return b;
      })),
    );
  };
  drawSlots();
  box.append(slots);

  // ---- What bends it ----
  const setPulls = (bend: Bend, pulls: readonly Pull[]) => {
    const { [bend]: _was, ...others } = play.bends;
    hooks.set({ ...play, bends: pulls.length === 0 ? others : { ...others, [bend]: pulls } });
  };
  box.append(el("div", "voice-bends", ...BENDS.flatMap((bend) => {
    const pulls = play.bends[bend] ?? [];
    return (pulls.length === 0 ? [undefined] : pulls).map((pull, k) => {
      const name = BEND_LABELS[bend];
      const to = el("select", "");
      to.setAttribute("aria-label", `${name} changes`);
      to.append(new Option("None", "", false, pull === undefined), ...BENT.map((it) => new Option(BENT_LABELS[it], it, false, pull?.to === it)));
      to.addEventListener("change", () => {
        const next = { to: to.value as Bent, amount: pull?.amount ?? 0.5 };
        setPulls(bend, to.value === "" ? pulls.filter((_, i) => i !== k) : pull === undefined ? [next] : pulls.map((it, i) => (i === k ? next : it)));
      });
      const amount = el("input", "");
      Object.assign(amount, { type: "range", min: "-1", max: "1", step: "0.05", value: String(pull?.amount ?? 0), disabled: pull === undefined });
      amount.setAttribute("aria-label", `${name}, how much`);
      amount.addEventListener("change", () => pull !== undefined && setPulls(bend, pulls.map((it, i) => (i === k ? { ...it, amount: Math.abs(+amount.value) < 0.04 ? 0 : +amount.value } : it))));
      const more = el("button", "voice-more", icon("add"));
      more.type = "button";
      more.setAttribute("aria-label", `${name} changes one more thing`);
      more.disabled = pull === undefined || k < pulls.length - 1 || pulls.length >= MOST_PULLS;
      more.addEventListener("click", () => setPulls(bend, [...pulls, { to: BENT.find((it) => !pulls.some((p) => p.to === it))!, amount: 0.5 }]));
      return el("div", `voice-bend${pull === undefined ? " off" : ""}`, el("span", "", k === 0 ? name : ""), to, amount, more);
    });
  })));

  // ---- Heard without a finger ----
  const stopTry = () => {
    if (trying === undefined) return;
    trying.button.setAttribute("aria-pressed", "false");
    trying = undefined;
    press(undefined);
  };
  const tries = new Map<string, HTMLButtonElement>();
  const start = (button: HTMLElement, gesture: Gesture, alone?: Slot) => {
    stopTry();
    trying = { button, gesture, from: performance.now(), ...(alone === undefined ? {} : { alone }) };
    button.setAttribute("aria-pressed", "true");
    press(alone === "rest" ? undefined : gestureAt(gesture, 0), alone);
  };
  const tryIt = (label: string, name: string, face: IconName, gesture: Gesture, alone?: Slot) => {
    const b = el("button", `voice-try ${alone === undefined ? label.toLowerCase() : "part"}`, icon(face), el("span", "", label));
    b.type = "button";
    b.setAttribute("aria-label", name);
    b.setAttribute("aria-pressed", "false");
    b.disabled = alone !== undefined && play.slots[alone] === undefined;
    b.addEventListener("click", () => {
      if (trying?.button === b) return stopTry();
      if (alone === undefined) triedLast = label as keyof typeof GESTURES;
      start(b, gesture, alone);
    });
    tries.set(name, b);
    return b;
  };
  const bar = el("div", "voice-tries",
    ...(Object.keys(GESTURES) as (keyof typeof GESTURES)[]).map((name) => tryIt(name, `Try ${name}`, TRY_ICONS[name], GESTURES[name])),
    el("i", ""),
    ...SLOTS.map((slot) => tryIt(SLOT_LABELS[slot], `Play ${SLOT_LABELS[slot]} alone`, "play", PART_GESTURES[slot], slot)),
  );
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Try the voice");
  box.append(bar);

  // ---- Drawing ----
  const paint = () => {
    for (const { canvas, steps } of pictures.filter((it) => it.canvas.isConnected)) {
      const at = sized(canvas);
      if (at !== undefined) bars(at, steps(), hooks.loaded(), (t) => (t / SKETCHED.end) * at.w);
    }
  };
  let was = loaded;
  let first = true;
  const frame = () => {
    if (!box.isConnected) {
      if (playedBy === box) hooks.press(undefined);
      return;
    }
    if (trying !== undefined) {
      const { gesture, from, alone } = trying;
      const touch = gestureAt(gesture, (performance.now() - from) / 1000);
      if (touch === undefined) stopTry();
      else if (alone !== "rest") press(touch, alone);
    }
    const now = hooks.loaded();
    if (first || now !== was) {
      [first, was] = [false, now];
      paint();
    }
    const at = sized(screen);
    if (at !== undefined) {
      const { steps, now: t } = hooks.trace();
      const sounding = steps.filter((step) => step.at <= t && step.at + step.lasts > t - SHOWN);
      pad.classList.toggle("played", sounding.length > 0 || touched !== undefined);
      bars(at, sounding, now, (s) => at.w - ((t - s) / SHOWN) * at.w);
      if (touched !== undefined) {
        at.g.strokeStyle = "#e8eaf6";
        at.g.lineWidth = 2;
        at.g.beginPath();
        at.g.arc(8 + ((touched.across + 1) / 2) * (at.w - 16), 8 + ((1 - touched.up) / 2) * (at.h - 16), 6, 0, 2 * Math.PI);
        at.g.stroke();
      }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // At once, while the press that chose it may still let the page sound.
  if (toHear) {
    toHear = false;
    start(tries.get(`Try ${triedLast}`)!, GESTURES[triedLast]);
  }
  return box;
}
