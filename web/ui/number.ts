// One control for every number the editor sets (docs/mockups/inspector-drill.html):
// the value as a field you can type into, on a slider between its min and max.
//
//   head    what it is (the caller's), then the field
//   track   the min end, the rail, the max end
//
// The ends are fields when the number has a range of its own (a property's):
// changing one changes the range. Otherwise they are fixed, from what the
// number means, and a typed value may go past them; the thumb waits at the end.
//
// The rail is the property's bar too: the caller may lay segments on it (what
// each link adds now) and a tick for the value now (`setNow`).
//
// Dragging:
//   - a touch on the rail moves the thumb there, then it follows the finger;
//   - sliding the finger down, away from the rail, makes it finer: a quarter
//     of the speed past one row, a tenth past two (as iOS's scrubbing does);
//   - while it is held, the value is set at most once a frame, and `dragging()`
//     is true, so the page can leave the panel as it is until it is let go of;
//   - a double tap on the thumb puts it back to `home`, if there is one.
// Arrows move it by a hundredth of the track, with Shift a tenth; Home and End go to the ends.
// A place (`open`) has no ends: dragged past the track's it goes on, and let go of, the track moves along to it, as long as before (`placeScale`).
// A count (`whole`) takes whole numbers only: the thumb goes from one to the next.

import { CURVES, type Curve } from "../../src/core/index.ts";
import { el } from "./dom.ts";

/** Where a slider's ends are, and whether its track is logarithmic (a time). */
export interface Scale {
  readonly min: number;
  readonly max: number;
  readonly log?: boolean;
  /** A count: it takes whole numbers only, dragged or typed. */
  readonly whole?: boolean;
  /** Its ends are only where the track is now, of a number that has none (a place): how far it reaches either side of its middle. */
  readonly open?: number;
  /** Its top was worked out from the value, which has none of its own: it holds still between edits (`steady`). */
  readonly loose?: boolean;
  /** Where a loose track stops growing: past here a number is only typed. */
  readonly most?: number;
}

/** The track each number with no top of its own was last on, by its key. */
const TRACKS = new Map<string, { readonly scale: Scale; /** How much it grows by. */ readonly by: number }>();
/**
 * The track the number `key` was on, while `value` still sits well on it: a
 * drag let go of leaves the thumb where it was put, and the next goes as far
 * for as much. Past nineteen twentieths of it there is as much again to go as it first had: a track made again from
 * the value each time doubles with every drag, and a few of them come to thousands. Typed past its end, or too small to
 * tell from its start, it is made again round the value.
 */
export function steady(key: string | undefined, value: number, scale: Scale): Scale {
  if (key === undefined || scale.loose !== true) return scale;
  const most = Math.max(scale.most ?? Infinity, Math.abs(value));
  const kept = TRACKS.get(key);
  const both = bothWays(scale);
  if (kept !== undefined && bothWays(kept.scale) === both && (both || kept.scale.min === scale.min) && kept.scale.log === scale.log && kept.scale.whole === scale.whole) {
    const { scale: was, by } = kept;
    const at = both ? Math.abs(value) : value;
    const from = both ? 0 : was.min;
    const f = (at - from) / (was.max - from);
    if ((f < 0.95 || was.max >= most) && (f > 0.02 || at === from) && f <= 1) return was;
    if (f >= 0.95 && f <= 1.0001) return keepTrack(key, sized(was, Math.min(most, was.max + Math.max(by, 0.1 * was.max))), by);
  }
  const to = sized(scale, Math.min(most, scale.max));
  return keepTrack(key, to, both ? to.max : to.max - to.min);
}
const keepTrack = (key: string, scale: Scale, by: number): Scale => {
  TRACKS.set(key, { scale, by });
  return scale;
};
/** Whether a track goes as far either side of 0, as an amount's does. */
const bothWays = ({ min, max }: Scale): boolean => min < 0 && min === -max;
const sized = (scale: Scale, max: number): Scale => ({ ...scale, max, ...(bothWays(scale) ? { min: -max } : {}) });

/** The track of an amount, either way of 0: `span` far to begin with, and never past `most`. */
export const amountScale = (span: number, most?: number): Scale => ({ min: -span, max: span, loose: true, ...(most === undefined ? {} : { most }) });

/** `scale` for a count when `whole`: whole numbers only. */
export const counted = (scale: Scale, whole: boolean | undefined): Scale => (whole === true ? { ...scale, whole } : scale);

/**
 * A track for a place, which may be anywhere: as far as `room` either side of 0, or, for a `value` near its ends or past
 * them, moved along to it. It is never longer: a drag goes as far wherever the place is, where a track that grew with
 * the value made each one go twice as far as the last.
 */
export function placeScale(value: number, room = PLACE_ROOM): Scale {
  const middle = Number.isFinite(value) && Math.abs(value) > 0.8 * room ? Math.round(value / room) * room : 0;
  return { min: middle - room, max: middle + room, open: room };
}
/** About half the frame a scene is seen in: across it in one drag. */
const PLACE_ROOM = 200;

/** How far along the track `value` is, 0 to 1, held to the ends. */
export function toFraction(value: number, scale: Scale): number {
  const { min, max } = scale;
  if (!(max > min)) return 0;
  const f = useLog(scale) ? Math.log(Math.max(value, min) / min) / Math.log(max / min) : (value - min) / (max - min);
  return Math.min(Math.max(f, 0), 1);
}

/** The value `fraction` of the way along the track; past its ends, on one that is `open`. */
export function fromFraction(fraction: number, scale: Scale): number {
  const f = scale.open !== undefined ? fraction : Math.min(Math.max(fraction, 0), 1);
  const { min, max } = scale;
  return useLog(scale) ? min * Math.pow(max / min, f) : min + f * (max - min);
}

/** A log track needs both ends above 0. */
const useLog = (scale: Scale) => scale.log === true && scale.min > 0 && scale.max > scale.min;

/** How much a finger's sideways move counts, by how far below the rail it is, in px: 1, then 1/4, then 1/10. */
export function fineFactor(below: number): number {
  return below > 88 ? 0.1 : below > 44 ? 0.25 : 1;
}

/** Decimals worth showing for a value on this track: about a thousandth of it, at most 4. */
export function decimalsFor(scale: Scale, value?: number): number {
  if (scale.whole === true) return 0;
  const span = useLog(scale) && value !== undefined ? Math.max(Math.abs(value), scale.min) : scale.max - scale.min;
  if (!(span > 0)) return 2;
  return Math.min(Math.max(Math.ceil(-Math.log10(span / 1000)), 0), 4);
}

/** A value rounded to what the track can show, so a drag gives 80.5, not 80.49731, and a count a whole number. */
export function rounded(value: number, scale: Scale): number {
  const d = decimalsFor(scale, value);
  return +value.toFixed(d);
}

/**
 * Ends for a number that has none of its own: from `min` (or 0) to `max`, or
 * else to twice the value (at least 1), so the value starts in the middle.
 */
export function fallbackScale(value: number, min?: number, max?: number, log = false): Scale {
  const lo = min ?? 0;
  const hi = max ?? Math.max(lo + 1, 2 * Math.abs(value), lo * 10);
  return { min: lo, max: hi, ...(log && lo > 0 ? { log } : {}), ...(max === undefined ? { loose: true } : {}) };
}

/** Whether a finger or the mouse is holding any number's thumb now. */
let held = 0;
const after: (() => void)[] = [];
export function dragging(): boolean {
  return held > 0;
}
/** Do `then` once nothing is being dragged: now, or when the drag ends. */
export function whenSettled(then: () => void): void {
  if (held === 0) then();
  else if (!after.includes(then)) after.push(then);
}
/** Hold the panels as a thumb does, for a drag of another kind (a link's tag, web/ui/link-rows.ts); call what it returns to let go. */
export function grab(): () => void {
  held++;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    released();
  };
}
function released(): void {
  held = Math.max(held - 1, 0);
  if (held > 0) return;
  for (const then of after.splice(0)) then();
}

export interface NumberOptions {
  /** What it is, for a screen reader and the field's label ("disc size"). */
  readonly label: string;
  readonly value: number;
  readonly scale: Scale;
  /** The ends change the range: given, they are fields, and this sets one. A refusal says why. */
  readonly setEnd?: (end: "min" | "max", value: number) => string | undefined;
  /**
   * The value was dragged (`final` false, at most once a frame) or let go of,
   * or typed (`final` true). A refusal says why, and the field shows the value it had.
   */
  readonly set: (value: number, final: boolean) => string | undefined;
  /** Where a double tap on the thumb puts it. */
  readonly home?: number;
  /** A mark at 0, when the track crosses it (a position). */
  readonly zero?: boolean;
  /** A ± button by the field: a phone's number keys may have no minus. */
  readonly sign?: boolean;
  /** What goes before the field in the head: an icon and a name. */
  readonly head?: readonly (Node | string)[];
  /** It is one of these, by number, rather than an amount: they are shown to pick from, in place of the slider. */
  readonly choices?: readonly string[];
  /** A key for the field, so a rebuild can give it focus again. */
  readonly key?: string;
  /** The track it is on with others that measure the same thing (a width and a height), so the same number is as far along each: `scale` is all of theirs, and `value` the largest of them. */
  readonly track?: SharedTrack;
}

/** One track for several numbers: its key, and the largest of them. */
export interface SharedTrack {
  readonly key: string;
  readonly value: number;
}

export interface NumberControl {
  readonly element: HTMLElement;
  /** The rail, for segments the caller lays on it. */
  readonly rail: HTMLElement;
  /** Where `value` is along the track, 0 to 1. */
  fraction(value: number): number;
  /** Show the value now (a tick on the rail), or undefined for none. */
  setNow(value: number | undefined): void;
  /** Show `value` as its value, set from elsewhere (a reset), without setting it. */
  setValue?(value: number): void;
}

/** Text with a number's own pattern, so a phone gives its number keys and a minus can be typed. */
function numberField(label: string, value: string, key?: string, scale?: Scale): HTMLInputElement {
  const input = el("input", "num-field");
  Object.assign(input, { type: "text", inputMode: scale?.whole === true && scale.min >= 0 ? "numeric" : "decimal", autocomplete: "off", spellcheck: false, value });
  input.setAttribute("aria-label", label);
  if (key !== undefined) input.dataset.key = key;
  return input;
}

/** The track's numbers, short. */
function short(value: number, scale: Scale): string {
  return String(+value.toFixed(decimalsFor(scale)));
}

/** Parse what was typed: a number, with a comma for a point allowed. */
function parse(text: string): number {
  const t = text.trim().replace(",", ".").replace("−", "-");
  return t === "" ? NaN : Number(t);
}

/** What was typed, as `scale` keeps it: as it is, or for a count the nearest whole number. */
const typedOn = (typed: number, scale: Scale) => (scale.whole === true ? Math.round(typed) : typed);

/** How far along the track an arrow key moves: a hundredth, a tenth with Shift, and on a count at least one. */
export const arrowStep = (shift: boolean, scale: Scale): number => Math.max(shift ? 0.1 : 0.01, scale.whole === true ? 1 / Math.max(scale.max - scale.min, 1) : 0);

/** A choice's picture, for one that is a curve: drawn from the curve itself. */
function curvePicture(name: string): SVGSVGElement | undefined {
  const at = name === "straight" ? () => 0 : name === "round" ? (t: number) => Math.sqrt(1 - (2 * t - 1) ** 2) / 2 : undefined;
  const graph = Object.hasOwn(CURVES, name) ? CURVES[name as Curve] : undefined;
  if (at === undefined && graph === undefined) return undefined;
  let d = "";
  for (let k = 0; k <= 36; k++) d += `${k === 0 ? "M" : "L"}${4 + k} ${(graph === undefined ? 23 - 36 * at!(k / 36) : 24 - 15 * graph(k / 36)).toFixed(1)}`;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 44 28");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", d);
  svg.append(path);
  return svg;
}

/** A choice's name in plain words: "easeInOut" is "ease in out". */
export const inWords = (name: string) => name.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`);

/** A number that is one of a few things: a button each. */
function choiceControl(options: NumberOptions, choices: readonly string[]): NumberControl {
  const why = el("p", "num-why");
  why.setAttribute("role", "status");
  const buttons = choices.map((name, i) => {
    const button = el("button", "", curvePicture(name) ?? inWords(name));
    button.type = "button";
    button.title = button.ariaLabel = inWords(name);
    button.dataset.key = `${options.key ?? options.label}:${i}`;
    button.addEventListener("click", () => {
      const refused = options.set(i, true);
      why.textContent = refused ?? "";
      if (refused === undefined) show(i);
    });
    return button;
  });
  const show = (value: number) => buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === Math.round(value))));
  show(options.value);
  // Many are told apart by their words, which need the room.
  const row = el("div", `num-choices${choices.length > 12 ? " many" : ""}`, ...buttons);
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", options.label);
  const now = (value: number | undefined) => buttons.forEach((button, i) => button.classList.toggle("now", value !== undefined && i === Math.round(value)));
  return { element: el("div", "num", el("div", "num-head", ...(options.head ?? []), el("span", "num-gap")), row, why), rail: el("div", ""), fraction: () => 0, setNow: now, setValue: show };
}

/** How far − and + go: by one, or for a number of few units by one of its decimals. */
export function nudgeOf(scale: Scale): number {
  const span = scale.max - scale.min;
  return scale.whole === true || span >= 20 ? 1 : span >= 5 ? 0.1 : 0.01;
}
/** `value` one nudge on, `way` -1 or 1, on its track unless that goes on. */
export function nudged(value: number, way: number, scale: Scale): number {
  const next = +(value + way * nudgeOf(scale)).toFixed(4);
  // One typed past an end comes back, and goes no further.
  return scale.open !== undefined ? next : way > 0 ? Math.max(value, Math.min(next, scale.max)) : Math.min(value, Math.max(next, scale.min));
}
function nudgeButton(way: number, label: string): HTMLButtonElement {
  const button = el("button", "num-nudge", way < 0 ? "\u2212" : "+");
  button.type = "button";
  button.setAttribute("aria-label", `${label} ${way < 0 ? "down" : "up"}`);
  return button;
}
/** `step` for a tap, or over and over while held; `done` once it is let go of, so an edit is made once. */
function nudging(button: HTMLButtonElement, step: () => void, done: () => void): void {
  let heldAt = -Infinity;
  button.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    let release: (() => void) | undefined;
    let timer = window.setTimeout(function again() {
      release ??= grab();
      step();
      timer = window.setTimeout(again, 70);
    }, 380);
    const ended = new AbortController();
    const end = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      ended.abort();
      window.clearTimeout(timer);
      if (release === undefined) return;
      heldAt = e.timeStamp;
      done();
      release();
    };
    for (const type of ["pointerup", "pointercancel"] as const) window.addEventListener(type, end, { signal: ended.signal });
  });
  button.addEventListener("contextmenu", (event) => event.preventDefault());
  button.addEventListener("click", (event) => {
    if (event.timeStamp - heldAt < 60) return;
    step();
    done();
  });
}

/** One number: a field on a slider. */
export function numberControl(options: NumberOptions): NumberControl {
  if (options.choices !== undefined) return choiceControl(options, options.choices);
  let value = options.value;
  let scale = steady(options.track?.key ?? options.key, options.track?.value ?? value, options.scale);
  const root = el("div", "num");
  const why = el("p", "num-why");
  why.setAttribute("role", "status");
  const field = numberField(options.label, String(rounded(value, scale)), options.key, scale);
  const head = el("div", "num-head", ...(options.head ?? []), el("span", "num-gap"));
  const nudges = [-1, 1].map((way) => nudgeButton(way, options.label));
  head.append(nudges[0]!, field, nudges[1]!);
  const refuse = (text: string) => {
    why.textContent = text;
    field.setAttribute("aria-invalid", "true");
  };
  const clear = () => {
    why.textContent = "";
    field.removeAttribute("aria-invalid");
  };
  const commit = (next: number, final: boolean): boolean => {
    const refused = options.set(next, final);
    if (refused !== undefined) {
      refuse(refused);
      field.value = String(rounded(value, scale));
      place();
      return false;
    }
    clear();
    value = next;
    if (final) clearOfEnds();
    if (document.activeElement !== field) field.value = String(rounded(value, scale));
    place();
    if (final) HELD.get(root)?.settled?.();
    return true;
  };
  if (options.sign === true) {
    const sign = el("button", "num-sign", "±");
    sign.type = "button";
    sign.setAttribute("aria-label", `flip the sign of ${options.label}`);
    sign.addEventListener("click", () => commit(-value, true));
    head.append(sign);
  }
  field.addEventListener("change", () => {
    const typed = parse(field.value);
    if (!Number.isFinite(typed)) {
      refuse("not a number");
      field.value = String(rounded(value, scale));
      return;
    }
    commit(typedOn(typed, scale), true);
    // A count typed as 7.6 is 8.
    if (scale.whole === true) field.value = String(rounded(value, scale));
  });

  // The track.
  const rail = el("div", "num-rail");
  const fill = el("i", "num-fill");
  const zero = el("i", "num-zero");
  const now = el("i", "num-now");
  now.hidden = true;
  const thumb = el("span", "num-thumb");
  thumb.setAttribute("role", "slider");
  thumb.setAttribute("aria-label", options.label);
  thumb.tabIndex = 0;
  rail.append(fill, zero, now, thumb);
  const end = (which: "min" | "max") => {
    const at = scale[which];
    if (options.setEnd === undefined) return el("span", "num-end fixed", short(at, scale));
    const input = numberField(`${options.label} ${which}`, short(at, scale), options.key === undefined ? undefined : `${options.key}:${which}`, scale);
    input.classList.add("num-end");
    input.addEventListener("change", () => {
      const typed = typedOn(parse(input.value), scale);
      const refused = Number.isFinite(typed) ? options.setEnd!(which, typed) : "not a number";
      if (refused !== undefined) {
        refuse(`${which}: ${refused}`);
        input.value = short(scale[which], scale);
        return;
      }
      clear();
      input.value = short(typed, scale);
      scale = { ...scale, [which]: typed };
      place();
    });
    return input;
  };
  const ends = [end("min"), end("max")] as const;
  const track = el("div", "num-track", ends[0], rail, ends[1]);
  root.append(head, track, why);

  const fraction = (v: number) => toFraction(v, scale);
  /** A place let go of has room to go on either way: its track moves along to it. */
  function clearOfEnds(): void {
    if (scale.open === undefined) return;
    scale = placeScale(value, scale.open);
    ends[0].textContent = short(scale.min, scale);
    ends[1].textContent = short(scale.max, scale);
  }
  function place(): void {
    const f = fraction(value);
    thumb.style.left = `${100 * f}%`;
    // The fill runs from 0 where the track crosses it (a position), or from the end nearer it on a place's; else from the min.
    const base = scale.open !== undefined || (options.zero === true && scale.min < 0 && scale.max > 0) ? fraction(0) : 0;
    fill.style.left = `${100 * Math.min(base, f)}%`;
    fill.style.width = `${100 * Math.abs(f - base)}%`;
    zero.hidden = !(options.zero === true && scale.min < 0 && scale.max > 0);
    if (!zero.hidden) zero.style.left = `${100 * fraction(0)}%`;
    thumb.setAttribute("aria-valuemin", String(scale.min));
    thumb.setAttribute("aria-valuemax", String(scale.max));
    thumb.setAttribute("aria-valuenow", String(rounded(value, scale)));
    HELD.get(root)?.moved?.();
  }
  place();

  // Dragging, a frame at a time.
  let pending: number | undefined;
  let frame = 0;
  const flush = () => {
    frame = 0;
    if (pending === undefined) return;
    const next = pending;
    pending = undefined;
    commit(next, false);
  };
  const drag = (next: number) => {
    value = next;
    field.value = String(rounded(next, scale));
    place();
    pending = next;
    if (frame === 0) frame = requestAnimationFrame(flush);
  };
  let live: number | undefined;
  nudges.forEach((button, i) => nudging(button, () => {
    const next = nudged(value, i === 0 ? -1 : 1, scale);
    if (next !== value) drag(next);
  }, () => {
    if (frame !== 0) cancelAnimationFrame(frame);
    frame = 0;
    pending = undefined;
    commit(value, true);
  }));
  let lastTap = 0;
  rail.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const box = rail.getBoundingClientRect();
    const onThumb = event.target === thumb;
    // A double tap on the thumb goes home.
    if (onThumb && options.home !== undefined && event.timeStamp - lastTap < 320) {
      lastTap = 0;
      commit(options.home, true);
      return;
    }
    if (onThumb) lastTap = event.timeStamp;
    rail.setPointerCapture(event.pointerId);
    held++;
    thumb.classList.add("drag");
    let f = onThumb ? fraction(value) : (event.clientX - box.left) / box.width;
    let x = event.clientX;
    const start = value;
    if (!onThumb) drag(rounded(fromFraction(f, scale), scale));
    const move = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      const below = Math.max(e.clientY - (box.top + box.height / 2), 0);
      f += ((e.clientX - x) / box.width) * fineFactor(below);
      if (scale.open === undefined) f = Math.min(Math.max(f, 0), 1);
      x = e.clientX;
      thumb.classList.toggle("fine", fineFactor(below) < 1);
      drag(rounded(fromFraction(f, scale), scale));
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      rail.removeEventListener("pointermove", move);
      rail.removeEventListener("pointerup", up);
      rail.removeEventListener("pointercancel", up);
      thumb.classList.remove("drag", "fine");
      if (frame !== 0) cancelAnimationFrame(frame);
      frame = 0;
      pending = undefined;
      // The last value, set for good; nothing set if it never moved.
      if (value !== start) commit(value, true);
      released();
    };
    rail.addEventListener("pointermove", move);
    rail.addEventListener("pointerup", up);
    rail.addEventListener("pointercancel", up);
  });
  const control: Held = {
    get scale() {
      return scale;
    },
    get value() {
      return value;
    },
    get now() {
      return live;
    },
    home: options.home,
    drag: (next) => drag(rounded(scale.open !== undefined ? next : Math.min(Math.max(next, scale.min), scale.max), scale)),
    drop: () => {
      if (frame !== 0) cancelAnimationFrame(frame);
      frame = 0;
      pending = undefined;
      commit(value, true);
    },
  };
  HELD.set(root, control);
  thumb.addEventListener("keydown", (event) => {
    const step = arrowStep(event.shiftKey, scale);
    const f = fraction(value);
    const to = event.key === "ArrowRight" || event.key === "ArrowUp" ? f + step
      : event.key === "ArrowLeft" || event.key === "ArrowDown" ? f - step
      : event.key === "Home" ? 0 : event.key === "End" ? 1 : undefined;
    if (to === undefined) return;
    event.preventDefault();
    commit(rounded(fromFraction(to, scale), scale), true);
  });

  return {
    element: root,
    rail,
    fraction,
    setValue(v) {
      value = v;
      clearOfEnds();
      field.value = String(rounded(v, scale));
      place();
    },
    setNow(v) {
      live = v;
      if (v === undefined) {
        now.hidden = true;
        return;
      }
      now.hidden = false;
      now.style.left = `${100 * fraction(v)}%`;
    },
  };
}

export interface PairOptions {
  readonly label: string;
  /** The two values: at 0, and at 1. */
  readonly from: number;
  readonly at: number;
  readonly scale: Scale;
  readonly head?: readonly (Node | string)[];
  readonly set: (from: number, at: number, final: boolean) => string | undefined;
}

/** A number's control held from elsewhere (a dial, a pad): moved as its slider is, a frame at a time, then let go. */
export interface Held {
  readonly scale: Scale;
  readonly value: number;
  /** What it comes to now, while something moves it. */
  readonly now: number | undefined;
  /** Where it is put back to, if anywhere. */
  readonly home: number | undefined;
  drag(next: number): void;
  drop(): void;
  /** Told as its slider moves it, and once it is set for good or put back: for what pictures it. */
  moved?: () => void;
  settled?: () => void;
}
const HELD = new WeakMap<HTMLElement, Held>();
/** The number in `row`, to move as its slider would. */
export function heldIn(row: HTMLElement): Held | undefined {
  const num = row.matches(".num") ? row : row.querySelector<HTMLElement>(".num");
  return num === null ? undefined : HELD.get(num);
}

/** Two numbers on one range (a mapping's ends): a field each, and a thumb each on one rail. */
export function pairControl(options: PairOptions): NumberControl {
  const scale = options.scale;
  const values = { from: options.from, at: options.at };
  const root = el("div", "num pair-num");
  const why = el("p", "num-why");
  const fields = {
    from: numberField(`${options.label} at 0`, String(rounded(values.from, scale)), undefined, scale),
    at: numberField(`${options.label} at 1`, String(rounded(values.at, scale)), undefined, scale),
  };
  root.append(el("div", "num-head", ...(options.head ?? []), el("span", "num-gap"), fields.from, el("span", "num-arrow", "→"), fields.at));
  const rail = el("div", "num-rail");
  const fill = el("i", "num-fill");
  const now = el("i", "num-now");
  now.hidden = true;
  const thumbs = { from: el("span", "num-thumb"), at: el("span", "num-thumb at") };
  for (const which of ["from", "at"] as const) {
    thumbs[which].setAttribute("role", "slider");
    thumbs[which].setAttribute("aria-label", `${options.label} ${which === "from" ? "at 0" : "at 1"}`);
    thumbs[which].tabIndex = 0;
  }
  rail.append(fill, now, thumbs.from, thumbs.at);
  root.append(el("div", "num-track", el("span", "num-end fixed", short(scale.min, scale)), rail, el("span", "num-end fixed", short(scale.max, scale))), why);
  const fraction = (v: number) => toFraction(v, scale);
  const place = () => {
    const [a, b] = [fraction(values.from), fraction(values.at)];
    thumbs.from.style.left = `${100 * a}%`;
    thumbs.at.style.left = `${100 * b}%`;
    fill.style.left = `${100 * Math.min(a, b)}%`;
    fill.style.width = `${100 * Math.abs(b - a)}%`;
  };
  place();
  const commit = (final: boolean): boolean => {
    const refused = options.set(values.from, values.at, final);
    why.textContent = refused ?? "";
    return refused === undefined;
  };
  for (const which of ["from", "at"] as const) {
    fields[which].addEventListener("change", () => {
      const typed = parse(fields[which].value);
      if (!Number.isFinite(typed)) {
        fields[which].value = String(rounded(values[which], scale));
        why.textContent = "not a number";
        return;
      }
      values[which] = typedOn(typed, scale);
      fields[which].value = String(rounded(values[which], scale));
      place();
      commit(true);
    });
    thumbs[which].addEventListener("keydown", (event) => {
      const step = arrowStep(event.shiftKey, scale);
      const f = fraction(values[which]);
      const to = event.key === "ArrowRight" || event.key === "ArrowUp" ? f + step : event.key === "ArrowLeft" || event.key === "ArrowDown" ? f - step : undefined;
      if (to === undefined) return;
      event.preventDefault();
      values[which] = rounded(fromFraction(to, scale), scale);
      fields[which].value = String(values[which]);
      place();
      commit(true);
    });
  }
  let pending = false;
  let frame = 0;
  rail.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const box = rail.getBoundingClientRect();
    const at = (event.clientX - box.left) / box.width;
    // The thumb nearer the finger moves; where they sit together, the one it was on.
    const which = event.target === thumbs.at ? "at" : event.target === thumbs.from ? "from" : Math.abs(at - fraction(values.at)) < Math.abs(at - fraction(values.from)) ? "at" : "from";
    rail.setPointerCapture(event.pointerId);
    held++;
    thumbs[which].classList.add("drag");
    let f = event.target === thumbs[which] ? fraction(values[which]) : at;
    let x = event.clientX;
    const set = () => {
      values[which] = rounded(fromFraction(f, scale), scale);
      fields[which].value = String(values[which]);
      place();
      pending = true;
      if (frame === 0) frame = requestAnimationFrame(() => {
        frame = 0;
        if (pending) commit(false);
        pending = false;
      });
    };
    set();
    const move = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      const below = Math.max(e.clientY - (box.top + box.height / 2), 0);
      f = Math.min(Math.max(f + ((e.clientX - x) / box.width) * fineFactor(below), 0), 1);
      x = e.clientX;
      set();
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      rail.removeEventListener("pointermove", move);
      rail.removeEventListener("pointerup", up);
      rail.removeEventListener("pointercancel", up);
      thumbs[which].classList.remove("drag");
      if (frame !== 0) cancelAnimationFrame(frame);
      frame = 0;
      pending = false;
      commit(true);
      released();
    };
    rail.addEventListener("pointermove", move);
    rail.addEventListener("pointerup", up);
    rail.addEventListener("pointercancel", up);
  });
  return {
    element: root,
    rail,
    fraction,
    setNow(v) {
      now.hidden = v === undefined;
      if (v !== undefined) now.style.left = `${100 * fraction(v)}%`;
    },
  };
}
