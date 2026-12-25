// A voice's tune, written by touch (web/sources/tune.ts): a bar at a time, the
// notes of a scale up, time across. A touch on nothing puts a note there, and
// drawn on it is as long; one on a note takes it off, or, dragged, moves it, by
// its end longer or shorter. Each is heard as it is put. Under it the bars, the
// scale, how fine the notes are, how fast the scene goes, and which moments of
// a touch play the tune.
//
// A part of a voice's view (voice-view.ts), which makes it anew after each
// change: which bar is shown, how high and how fine, is kept here by voice.

import { SCALES, type Scale } from "../sources/phrase.ts";
import { firstRow, MOST_BEATS, NEW_STRENGTH, noteAt, rowsOf, withBeats, withNote, type Tune, type TuneNote } from "../sources/tune.ts";
import { BEATS_PER_BAR } from "../sources/tempo.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";
import { tempoControl, type TempoHooks } from "./tempo-control.ts";

export interface TuneViewHooks {
  readonly key: string;
  readonly tune: Tune;
  /** The voice's own note, as a MIDI number: a row is called by what it sounds. */
  readonly note: number;
  /** How much room there is: more, and there are more rows, and how hard each note is under them. */
  readonly high: boolean;
  readonly set: (tune: Tune) => void;
  /** Hear a note, in semitones from the voice's own. */
  readonly hear: (semitones: number) => void;
  /** The beat being heard, while the tune is; undefined while it is not. */
  readonly beat: () => number | undefined;
  readonly tempo: TempoHooks;
}
export interface TuneView {
  readonly elements: readonly HTMLElement[];
  /** Draw it as it is now: once a frame. */
  paint(): void;
}

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const noteName = (midi: number) => `${NAMES[((Math.round(midi) % 12) + 12) % 12]}${Math.floor(Math.round(midi) / 12) - 1}`;
/** How fine notes are put, in beats. */
const FINE = [[1, "1", "A beat"], [1 / 2, "½", "Half a beat"], [1 / 4, "¼", "A quarter of a beat"]] as const;
/** Pixels: a row at its least, the names of the notes, the strengths under them, a bar at its least, and what a finger goes before it drags. */
const [ROW, SIDE, STRONG, BAR, DRAGGED] = [24, 34, 44, 250, 6];
const NOTE_COLOUR = "#a9b6ff";
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Where each voice's view was left: its first bar, its lowest row, how fine. */
const left = new Map<string, { bar: number; low?: number; fine: number; /** Heard, the bar shown goes with it, until one is chosen or written in. */ follows?: boolean }>();

export function tuneView(hooks: TuneViewHooks): TuneView {
  const { key, high, note: own } = hooks;
  let { tune } = hooks;
  const at = left.get(key) ?? { bar: 0, fine: 0.5 };
  left.set(key, at);
  const bars = () => Math.ceil(tune.beats / BEATS_PER_BAR);
  at.bar = Math.min(at.bar, bars() - 1);

  const button = (className: string, label: string, pressed: boolean | undefined, run: () => void, ...inside: (Node | string)[]) => {
    const it = el("button", className, ...inside);
    it.type = "button";
    it.setAttribute("aria-label", label);
    if (pressed !== undefined) it.setAttribute("aria-pressed", String(pressed));
    it.addEventListener("click", run);
    return it;
  };
  const row = (label: string, className: string, ...items: readonly Node[]) => {
    const group = el("div", className, ...items);
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", label);
    return el("div", "voice-row", el("span", "", label), group);
  };

  const canvas = el("canvas", "tune-grid");
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "application");
  const describe = () => canvas.setAttribute("aria-label", `Tune: ${tune.notes.length} notes in ${tune.beats} beats`);
  describe();

  // ---- Where things are ----
  const size = () => ({ w: canvas.clientWidth, h: canvas.clientHeight });
  const strong = () => (high ? STRONG : 0);
  let rows = rowsOf(tune);
  const count = () => clamp(Math.floor((size().h - strong()) / ROW), 1, rows.length);
  const low = () => clamp(at.low ?? firstRow(rows, tune, count()), 0, rows.length - count());
  /** Beats shown: a bar, or as many as there is room for. */
  const shown = () => clamp(Math.floor((size().w - SIDE) / BAR), 1, bars()) * BEATS_PER_BAR;
  const from = () => clamp(at.bar * BEATS_PER_BAR, 0, Math.max(0, bars() * BEATS_PER_BAR - shown()));
  const x = (beat: number) => SIDE + ((beat - from()) / shown()) * (size().w - SIDE);
  const tall = () => (size().h - strong()) / count();
  const y = (r: number) => size().h - strong() - (r - low() + 1) * tall();
  const beatOf = (px: number) => from() + ((px - SIDE) / (size().w - SIDE)) * shown();
  const rowOf = (py: number) => clamp(low() + Math.floor((size().h - strong() - py) / tall()), low(), low() + count() - 1);
  const snapped = (beat: number) => Math.round(beat / at.fine) * at.fine;

  const show = (bar: number) => {
    at.bar = bar;
    numbers.forEach((it, i) => it.setAttribute("aria-pressed", String(i === bar)));
  };

  // ---- Drawn ----
  let painted = "";
  const paint = () => {
    tempo.show();
    const { w, h } = size();
    if (w === 0 || h === 0 || !canvas.isConnected) return;
    const raw = hooks.beat();
    const beat = raw === undefined ? undefined : ((raw % tune.beats) + tune.beats) % tune.beats;
    if (beat === undefined) delete at.follows;
    else if (at.follows ??= true) {
      const bar = Math.floor(beat / BEATS_PER_BAR);
      if (beat < from() || beat >= from() + shown()) show(bar);
    }
    const now = JSON.stringify([w, h, tune, at, beat === undefined ? -1 : Math.round(beat * 50)]);
    if (now === painted) return;
    painted = now;
    const k = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
    const g = canvas.getContext("2d")!;
    g.setTransform(k, 0, 0, k, 0, 0);
    const [n, each] = [count(), tall()];
    g.textBaseline = "middle";
    g.font = "600 11px system-ui, sans-serif";
    for (let r = low(); r < low() + n; r++) {
      const home = ((rows[r]! % 12) + 12) % 12 === 0;
      g.fillStyle = home ? "#1c2038" : (r - low()) % 2 === 0 ? "#141726" : "#11131f";
      g.fillRect(SIDE, y(r), w - SIDE, each - 1);
      g.fillStyle = home ? "#c9d2ff" : "#7c83a3";
      g.fillText(noteName(own + rows[r]!), 2, y(r) + each / 2);
    }
    for (let b = from(); b <= from() + shown() + 1e-6; b += at.fine) {
      const whole = Math.abs(b - Math.round(b)) < 1e-6;
      g.fillStyle = whole ? (Math.round(b) % BEATS_PER_BAR === 0 ? "#6470a8" : "#363c5c") : "#20243a";
      g.fillRect(x(b) - 0.5, 0, 1, h - strong());
    }
    // Past its end there is nothing to write on.
    if (tune.beats < from() + shown()) {
      g.fillStyle = "#0b0c14cc";
      g.fillRect(x(tune.beats), 0, w - x(tune.beats), h);
    }
    for (const note of tune.notes) {
      if (note.at + note.lasts <= from() || note.at >= from() + shown()) continue;
      const r = rows.indexOf(note.note);
      const [x0, x1] = [Math.max(SIDE, x(note.at)) + 1, Math.min(w, x(note.at + note.lasts)) - 1.5];
      const sounds = beat !== undefined && beat >= note.at && beat < note.at + note.lasts;
      g.fillStyle = sounds ? "#fff" : NOTE_COLOUR;
      if (strong() > 0) {
        g.globalAlpha = 0.9;
        const up = note.strength * (strong() - 8);
        g.fillRect(x0, h - up, Math.min(10, x1 - x0), up);
        g.globalAlpha = 1;
      }
      if (r < low() || r >= low() + n) {
        // Out of sight: told of at the edge it is past.
        g.globalAlpha = 0.6;
        g.fillRect(x0, r < low() ? h - strong() - 3 : 0, x1 - x0, 2);
        g.globalAlpha = 1;
        continue;
      }
      g.globalAlpha = 0.45 + 0.55 * note.strength;
      g.beginPath();
      g.roundRect(x0, y(r) + 2, Math.max(3, x1 - x0), each - 5, 5);
      g.fill();
      g.globalAlpha = 1;
      if (x1 - x0 > 26) {
        g.fillStyle = "#0b0c1477";
        g.fillRect(x1 - 6, y(r) + each / 2 - 6, 2, 11);
      }
    }
    if (beat !== undefined && beat >= from() && beat < from() + shown()) {
      g.fillStyle = "#fff";
      g.fillRect(x(beat) - 1, 0, 2, h);
    }
  };

  // ---- Touched ----
  const done = (next: Tune) => {
    tune = next;
    describe();
    hooks.set(next);
  };
  interface Drag {
    readonly pointer: number;
    readonly x: number;
    readonly y: number;
    readonly was: Tune;
    /** The note taken hold of, its place among them, and where: its strength, its end, or it. */
    readonly k?: number;
    readonly note: TuneNote;
    readonly by: "new" | "end" | "all" | "strength";
    moved: boolean;
    said: number;
  }
  let drag: Drag | undefined;
  const place = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return { px: event.clientX - box.left, py: event.clientY - box.top };
  };
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag !== undefined) return;
    const { px, py } = place(event);
    const beat = beatOf(Math.max(SIDE, px));
    if (beat >= tune.beats) return;
    if (at.follows) at.follows = false;
    canvas.setPointerCapture(event.pointerId);
    const start = { pointer: event.pointerId, x: px, y: py, was: tune, moved: false };
    if (py > size().h - strong()) {
      // How hard: of the note whose time it is.
      const k = tune.notes.findIndex((one) => beat >= one.at && beat < one.at + one.lasts);
      if (k === -1) return;
      drag = { ...start, k, note: tune.notes[k]!, by: "strength", said: tune.notes[k]!.note };
      return moveTo(px, py);
    }
    const semitones = rows[rowOf(py)]!;
    const k = noteAt(tune, beat, semitones);
    if (px < SIDE) return hooks.hear(semitones);
    if (k !== undefined) {
      const note = tune.notes[k]!;
      const end = x(note.at + note.lasts) - px;
      drag = { ...start, k, note, by: end < Math.min(22, (x(note.at + note.lasts) - x(note.at)) / 2) ? "end" : "all", said: semitones };
      return;
    }
    const note = { at: Math.floor(beat / at.fine + 1e-9) * at.fine, note: semitones, lasts: at.fine, strength: NEW_STRENGTH };
    drag = { ...start, note, by: "new", said: semitones };
    tune = withNote(tune, undefined, note);
    hooks.hear(semitones);
    paint();
  });
  function moveTo(px: number, py: number): void {
    if (drag === undefined) return;
    const { note, was, k, by } = drag;
    if (!drag.moved && by !== "strength" && Math.hypot(px - drag.x, py - drag.y) < DRAGGED) return;
    drag.moved = true;
    const on = beatOf(px) - beatOf(drag.x);
    const semitones = by === "end" || by === "strength" ? note.note : rows[rowOf(py)]!;
    const next: TuneNote = by === "strength" ? { ...note, strength: clamp((size().h - py) / (strong() - 8), 0.05, 1) }
      : by === "all" ? { ...note, note: semitones, at: clamp(snapped(note.at + on), 0, was.beats - Math.min(note.lasts, was.beats)) }
      : { ...note, note: semitones, lasts: Math.max(at.fine, by === "new" ? Math.ceil((beatOf(px) - note.at) / at.fine) * at.fine : snapped(note.lasts + on)) };
    tune = withNote(was, k, next);
    if (semitones !== drag.said) hooks.hear(drag.said = semitones);
    paint();
  }
  canvas.addEventListener("pointermove", (event) => {
    if (drag?.pointer !== event.pointerId) return;
    const { px, py } = place(event);
    moveTo(px, py);
  });
  canvas.addEventListener("pointerup", (event) => {
    if (drag?.pointer !== event.pointerId) return;
    const { moved, by, k, was } = drag;
    drag = undefined;
    // Pressed and no more, a note goes.
    done(!moved && by !== "new" ? withNote(was, k, undefined) : tune);
  });
  canvas.addEventListener("pointercancel", (event) => {
    if (drag?.pointer !== event.pointerId) return;
    tune = drag.was;
    drag = undefined;
    paint();
  });

  // ---- What is under it ----
  const tempo = tempoControl(hooks.tempo);
  const goTo = (bar: number) => {
    at.follows = false;
    show(bar);
    paint();
  };
  const numbers: readonly HTMLElement[] = Array.from({ length: bars() }, (_, i) => button("voice-to", `Bar ${i + 1}`, i === at.bar, () => goTo(i), String(i + 1)));
  const fines = FINE.map(([fine, label, said]) => button("voice-to", said, fine === at.fine, () => {
    at.fine = fine;
    fines.forEach((it, i) => it.setAttribute("aria-pressed", String(FINE[i]![0] === fine)));
    paint();
  }, label));
  const more = button("voice-to", "Add a bar", undefined, () => {
    at.bar = bars();
    done({ ...tune, beats: Math.min(MOST_BEATS, (bars() + 1) * BEATS_PER_BAR) });
  }, "+");
  more.disabled = tune.beats + BEATS_PER_BAR > MOST_BEATS;
  const fewer = button("voice-to", "Remove the last bar", undefined, () => done(withBeats(tune, (bars() - 1) * BEATS_PER_BAR)), "−");
  fewer.disabled = bars() === 1;
  const lift = (by: number) => () => {
    at.low = clamp(low() + by, 0, rows.length - count());
    paint();
  };
  const up = button("tune-lift", "Higher notes", undefined, lift(3), icon("chev"));
  const down = button("tune-lift", "Lower notes", undefined, lift(-3), icon("chev"));
  const grid = el("div", "tune", canvas, el("div", "tune-lifts", up, down));
  const scale = tune.scale ?? "Pentatonic";
  const scales = Object.keys(SCALES) as Scale[];
  return {
    elements: [
      grid,
      row("Tempo", "voice-tos tune-tempo", tempo.element),
      row("Bars", "voice-strip scroll-x", ...numbers, fewer, more),
      row("Scale", "voice-tos", ...scales.map((name) => button("voice-to", name, name === scale, () => {
        rows = rowsOf({ ...tune, scale: name });
        delete at.low;
        done({ ...tune, scale: name });
      }, name))),
      row("Steps", "voice-tos", ...fines),
    ],
    paint,
  };
}
