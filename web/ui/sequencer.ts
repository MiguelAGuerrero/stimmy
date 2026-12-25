// The sequence editor (docs/mockups/sound-parts.html, docs/generators-research.md
// §5): a new sound made from the parts of another, and kept as one of its own.
//
//   the original   the sound, its parts marked on it: build-ups, hits and
//                  tails, anywhere, in any order, over one another
//   the new sound  its pieces, one after another, a row under a row, each in
//                  the colour of the part it is cut from and named for what it
//                  does to it, with a ribbon up to the stretch it reads
//   the panel      what is chosen, and nothing else: the templates (PRESETS) and
//                  the slots of the one in use; a slot, what fills it; a part,
//                  what kind it is; or a piece, what it does (web/sources/moves.ts),
//                  with its lanes a level further in, under Fine tune
//
// Keep bakes it offline (web/audio/sequence.ts) and hands it to the Sounds
// panel with its recipe, so it can be opened again, and the parts, which are
// the sound's own. It follows the synthesizer (ui/synth.ts): the whole screen
// on a phone, at the right on a larger one, a sheet by the sheet contract.

import { bakeSequence, playStep, sourceOf, type Source } from "../audio/sequence.ts";
import { masterOf } from "../audio/master.ts";
import { KNOBS, moveOf, MOVES, PLAIN, surprised, withMove, type KnobName } from "../sources/moves.ts";
import { MOST_PARTS, named, withPart, newPart, newPartId, partAt, partName, ROLE_LABELS, ROLES, ofRole, roomFor, slidTo, WHOLE, wholeOf, withEnd, type SoundPart, type Stretch } from "../sources/parts.ts";
import type { Phase } from "../sources/phases.ts";
import {
  block, checkSequence, FIRST_PRESET, LANE_KINDS, LANES, loopLength, MOST_BEND, MOST_BLOCKS, MOST_CELLS, MOST_RATE, MOST_ROWS, PRESETS, slopeAt, slotsOf, stepsOf, valueAt, VARIES, withBlock, withLane, withSlots,
  type Block, type BlockSpan, type Lane, type LaneName, type Played, type Sequence, type SequenceRecipe, type Step, type Varies,
} from "../sources/sequence.ts";
import type { Part } from "../sources/trim.ts";
import { icon, iconMarkup, type IconName } from "./icons.ts";
import { sheet } from "./shell.ts";
import { draftBox } from "./drafts.ts";
import { backCloses } from "./sheet-back.ts";

/** The sound a sequence is made from. */
export interface SequenceSound {
  readonly id: string;
  readonly name: string;
  readonly buffer: AudioBuffer;
  readonly part: Part;
  readonly parts: readonly SoundPart[];
}

export interface SequencerHooks {
  /** The live audio, readied: call inside a touch. */
  audio(): AudioContext;
  /** The project's beat, in seconds. */
  period(): number;
  /** The sound's parts were changed: they are kept with it. */
  parts(id: string, parts: readonly SoundPart[]): void;
  /** Keep what was made, in place of `replace` if given. Resolves true once kept. */
  keep(sound: { name: string; buffer: AudioBuffer; recipe: SequenceRecipe; played: Played; loop: boolean; replace?: string }): Promise<boolean>;
  /** The editor closed: focus goes back to where it was opened. */
  closed(): void;
}

export interface Sequencer {
  /** Open on a new sequence of `sound`, or on one made before, to change it. */
  open(sound: SequenceSound, from?: { sequence: Sequence; id: string; name: string; loop: boolean }): void;
  close(): void;
  isOpen(): boolean;
}

const COLOURS: Record<Phase | "region", string> = { region: "#7fe0a8", windup: "#ffd35a", attack: "#ff8c9a", release: "#6fc3ff", all: "#b7a6ff" };
/** What of the sound is in no part. */
const UNMARKED = "#7c83a3";
const LANE_LABELS: Record<LaneName, string> = { strength: "Loudness", pitch: "Pitch", place: "Starts at", gap: "Spacing", length: "Length", reverse: "Backwards" };
const VARY_LABELS: Record<Varies, string> = { none: "Smooth", pattern: "Pattern", wave: "Wave", chance: "Random" };
const VARY_PATHS: Record<Varies, string> = {
  none: '<path d="M3 9h28"/>',
  pattern: '<path d="M5 16V6M11 16v-5M17 16V3M23 16V9M29 16V6"/>',
  wave: '<path d="M3 9c3.500-9 6-9 9 0s6 9 9.500 0S27 1 31 8"/>',
  chance: '<path d="M5 12h.01M10 5h.01M15 14h.01M20 7h.01M25 11h.01M30 4h.01" stroke-width="3.500"/>',
};
const TOOLS: readonly { op: string; label: string; icon: IconName }[] = [
  { op: "left", label: "Earlier", icon: "back" },
  { op: "right", label: "Later", icon: "chev" },
  { op: "copy", label: "Copy", icon: "duplicate" },
  { op: "layer", label: "Layer", icon: "under" },
  { op: "surprise", label: "Surprise", icon: "dice" },
  { op: "bin", label: "Delete", icon: "trash" },
];
/** A lane's value, as it is said. */
const said = (name: LaneName, value: number) => (name === "pitch" ? `${value > 0 ? "+" : ""}${Math.round(value)}` : name === "gap" || name === "length" ? `×${value.toFixed(2)}` : `${Math.round(value * 100)}%`);

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
/** The margins of the lane's pane, where its ends are held. */
const EDGE = 34;
/** Bars the wave is summed up in, for drawing. */
const BARS = 600;
/** Steps started this far ahead on the audio clock, looked at this often. */
const AHEAD = 0.15;
const LOOK_EVERY = 25;
const MOST_UNDO = 80;
/** Where the two waves are on the picture, in its pixels: as in web/index.html, `.seq-stage`. */
const WAVE = { top: 60, tall: 52 };
const MADE = { top: 152, tall: 86 };
/** A finger moved this far on the wave is a drag. */
const DRAGGED = 7;
/** Seconds a piece takes to come out of its part, when a preset is chosen, and between one and the next. */
const GROW = 0.45;
const GROW_APART = 0.06;

/** `html`'s one element. */
function made<T extends HTMLElement = HTMLElement>(html: string): T {
  const template = document.createElement("template");
  template.innerHTML = html.trim();
  return template.content.firstElementChild as T;
}
const pressed = (it: HTMLElement, on: boolean) => it.setAttribute("aria-pressed", String(on));

export function createSequencer(hooks: SequencerHooks): Sequencer {
  const root = document.createElement("section");
  root.className = "synth sequencer";
  root.hidden = true;
  root.setAttribute("aria-label", "Sequence");
  root.innerHTML = `
    <div class="synth-top">
      <button type="button" class="back">‹ Back</button>
      <span class="synth-title"></span>
      <button type="button" class="undo icon-button" aria-label="Undo" title="Undo">${iconMarkup("undo")}</button>
      <button type="button" class="redo icon-button" aria-label="Redo" title="Redo">${iconMarkup("redo")}</button>
      <button type="button" class="keep">Keep</button>
    </div>
    <div class="seq-stage">
      <canvas aria-hidden="true"></canvas>
      <div class="seq-head"><b>Original</b><button type="button" class="part-add">+ Part</button><button type="button" class="play-original" aria-label="Play original"></button></div>
      <div class="seq-parts" role="group" aria-label="Parts"></div>
      <i role="slider" tabindex="0" data-edge="start" aria-label="Part starts" hidden></i><i role="slider" tabindex="0" data-edge="end" aria-label="Part ends" hidden></i>
      <div class="seq-pieces" role="group" aria-label="Pieces"></div>
      <div class="seq-head foot"><b>New sound</b><span></span><button type="button" class="loop" aria-label="Loop" title="Loop" aria-pressed="false">${iconMarkup("loop")}</button><button type="button" class="play" aria-label="Play new sound"></button></div>
    </div>
    <div class="synth-body"></div>
    <form class="synth-keep" hidden>
      <label class="keep-name">Name <input class="name" type="text" maxlength="40" autocomplete="off" enterkeyhint="done"></label>
      <label class="keep-check"><input class="keep-loop" type="checkbox"> Loop</label>
      <div class="keep-actions"><button type="button" class="cancel">Cancel</button><button type="submit" class="add">Add to Sounds</button></div>
    </form>`;
  document.body.append(root);
  const $ = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const body = $<HTMLElement>(".synth-body");
  sheet(root, body);

  let sound: SequenceSound | undefined;
  let source: Source | undefined;
  let peaks: number[] = [];
  let parts: readonly SoundPart[] = [];
  let sequence: Sequence = PRESETS[FIRST_PRESET]!;
  /** The preset it began as, by name. */
  let preset = FIRST_PRESET;
  let editing: { id: string; name: string } | undefined;
  /** What is chosen: a piece, by row and place, a part, by id, or a slot, by its kind; one at a time. */
  let at: readonly [row: number, block: number] | undefined;
  let marked: string | undefined;
  let slot: Phase | undefined;
  /** Whether the piece's lanes are open, and which is drawn. */
  let fine = false;
  let tab: LaneName = "strength";
  let looping = false;
  /** When the pieces began to come out of their parts. */
  let grown: number | undefined;
  /** What it plays as it is now, worked out once for each change. */
  let played: Played | undefined;
  const now = (): Played => (played ??= stepsOf(sequence, parts, sound!.part, hooks.period()));
  const chosen = (): Block | undefined => (at === undefined ? undefined : sequence.rows[at[0]]?.[at[1]]);
  const current = (): Block => chosen()!;
  const whole = (): Stretch => wholeOf(sound!.part);
  /** The stretch the chosen piece reads. */
  const read = (): Stretch => (at === undefined ? undefined : now().sources[at[0]]?.[at[1]]) ?? whole();
  const markedPart = () => parts.find(({ id }) => id === marked);
  const pieceName = (b: Block, from: Stretch | undefined) => (moveOf(b) !== PLAIN ? moveOf(b) : from === undefined ? ROLE_LABELS[b.phase] : partName(parts, from));

  // ---- Undo ------------------------------------------------------------------

  interface Before { readonly sequence: Sequence; readonly preset: string; readonly parts: readonly SoundPart[]; readonly at: typeof at; readonly marked: typeof marked; readonly slot: typeof slot }
  let past: Before[] = [];
  let future: Before[] = [];
  /** One left before it was kept (ui/drafts.ts): by the made sound it changes, or the sound it is of. */
  interface Draft { readonly sequence: Sequence; readonly preset: string; readonly loop: boolean }
  const draftOf = () => (editing === undefined ? `of ${sound!.id}` : editing.id);
  const saveDraft = () => {
    if (!root.hidden && sound !== undefined && (past.length > 0 || future.length > 0)) drafts.keep(draftOf(), { sequence, preset, loop: looping });
  };
  const drafts = draftBox<Draft>("stimmy.sequenceDrafts", saveDraft);
  const before = (): Before => ({ sequence, preset, parts, at, marked, slot });
  const keepStep = (step: Before) => {
    past.push(step);
    if (past.length > MOST_UNDO) past.shift();
    future = [];
  };
  const put = (step: Before) => {
    const moved = step.parts !== parts;
    ({ sequence, preset, parts, at, marked, slot } = step);
    fine &&= at !== undefined;
    if (moved) hooks.parts(sound!.id, parts);
    draw();
  };
  const go = (from: Before[], to: Before[]) => {
    const step = from.pop();
    if (step === undefined) return;
    to.push(before());
    put(step);
    if (run !== undefined) hear();
  };
  $<HTMLButtonElement>(".undo").addEventListener("click", () => go(past, future));
  $<HTMLButtonElement>(".redo").addEventListener("click", () => go(future, past));
  /** One change, one step back: drawn, and what was changed heard. */
  const edit = (next: Sequence, where = at) => {
    keepStep(before());
    sequence = next;
    at = where;
    draw();
    hear();
  };
  const editBlock = (change: (b: Block) => Block) => edit(withBlock(sequence, at![0], at![1], change));
  const setParts = (next: readonly SoundPart[], step = before()) => {
    keepStep(step);
    parts = next;
    hooks.parts(sound!.id, parts);
  };
  const choose = (where: typeof at, part?: string, open = false) => {
    at = where;
    marked = part;
    slot = undefined;
    fine = open;
    draw();
  };

  const chooseSlot = (it: Phase) => {
    at = marked = undefined;
    fine = false;
    slot = it;
    draw();
  };
  /** The slot chosen filled with a part, or all of the sound; with nothing, the parts of its kind in turn. */
  const fillSlot = (id: string | undefined) => {
    const { [slot!]: _was, ...others } = sequence.slots ?? {};
    const slots = id === undefined ? others : { ...others, [slot!]: id };
    edit(withSlots(sequence, Object.keys(slots).length > 0 ? slots : undefined));
  };
  /** What the blocks of a slot read, each stretch once: those that follow the slot, not one of their own. */
  const inSlot = (it: Phase): Stretch[] => {
    const { sources } = now();
    const found = sequence.rows.flatMap((row, r) => row.flatMap((b, k) => (b.phase === it && b.part === undefined && sources[r]![k] !== undefined ? [sources[r]![k]!] : [])));
    return found.filter((one, i) => found.findIndex(({ id }) => id === one.id) === i);
  };

  // ---- Playing ---------------------------------------------------------------

  /** What is heard: the new sound, a piece of it, or a stretch of the original. */
  type Heard = "new" | "piece" | "original";
  let run: { heard: Heard; ctx: AudioContext; out: GainNode; steps: readonly Step[]; played: Played; from: number; to: number; start: number; next: number; timer: number } | undefined;
  const halt = () => {
    if (run === undefined) return;
    const { ctx, out, timer } = run;
    window.clearInterval(timer);
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.006);
    window.setTimeout(() => out.disconnect(), 100);
    run = undefined;
    showPlay();
  };
  const pump = () => {
    if (run === undefined) return;
    const time = run.ctx.currentTime;
    for (;;) {
      const step = run.steps[run.next];
      if (step === undefined) {
        if (looping && run.heard === "new" && run.steps.length > 0) {
          const again: number = run.start + loopLength(run.played, hooks.period());
          if (again > time + AHEAD) return;
          // Round again, as it is now: the tempo may have changed.
          played = undefined;
          const it = now();
          run = { ...run, start: again, next: 0, played: it, steps: it.steps, to: it.end };
          continue;
        }
        if (time > run.start + run.to + 0.1) halt();
        return;
      }
      if (run.start + step.at > time + AHEAD) return;
      playStep(run.ctx, run.out, source!, step, Math.max(time + 0.002, run.start + step.at));
      run.next++;
    }
  };
  /** Play `steps` of `it`, from `from` to `to`. Call inside a touch: iOS starts audio only there. */
  const play = (heard: Heard, it: Played, steps = it.steps, from = 0, to = it.end) => {
    halt();
    const ctx = hooks.audio();
    const out = ctx.createGain();
    out.connect(masterOf(ctx));
    run = { heard, ctx, out, steps, played: it, from, to, start: ctx.currentTime + 0.05 - from, next: 0, timer: window.setInterval(pump, LOOK_EVERY) };
    pump();
    showPlay();
    animate();
  };
  const playNew = () => {
    played = undefined;
    play("new", now());
  };
  /** A stretch of the original, as it is. */
  const playStretch = (it: Stretch) => play("original", stepsOf({ rows: [[{ ...block("all"), part: WHOLE }]] }, [], it, hooks.period()));
  /** The chosen piece, alone. */
  const playPiece = () => {
    const it = now();
    const steps = it.steps.filter((step) => step.row === at![0] && step.block === at![1]);
    const span = it.blocks.find((one) => one.row === at![0] && one.block === at![1])!;
    play("piece", it, steps, span.start, Math.max(span.end, ...steps.map((step) => step.at + step.lasts)));
  };
  /** After an edit: a loop goes on with it; else the piece chosen, or all of it. */
  const hear = () => {
    if (run?.heard === "new" && looping) {
      const into = run.ctx.currentTime + AHEAD - run.start;
      const it = now();
      const next = it.steps.findIndex((step) => step.at > into);
      run = { ...run, played: it, steps: it.steps, to: it.end, next: next < 0 ? it.steps.length : next };
    } else if (chosen() !== undefined) playPiece();
    else playNew();
  };
  const playButton = $<HTMLButtonElement>(".play");
  const originalButton = $<HTMLButtonElement>(".play-original");
  const showPlay = () => {
    for (const [button, on, name] of [[playButton, run !== undefined && run.heard !== "original", "Play new sound"], [originalButton, run?.heard === "original", "Play original"]] as const) {
      button.replaceChildren(icon(on ? "stop" : "play"));
      button.setAttribute("aria-label", on ? "Stop" : name);
      pressed(button, on);
    }
  };
  playButton.addEventListener("click", () => (run === undefined || run.heard === "original" ? playNew() : halt()));
  originalButton.addEventListener("click", () => (run?.heard === "original" ? halt() : playStretch(whole())));
  const loopButton = $<HTMLButtonElement>(".loop");
  loopButton.addEventListener("click", () => {
    looping = !looping;
    pressed(loopButton, looping);
    if (looping && run?.heard !== "new") playNew();
  });
  document.addEventListener("visibilitychange", () => document.hidden && halt());

  // ---- The picture -------------------------------------------------------------

  /** A canvas ready to draw on, as sharp as the screen, cleared. */
  const sized = (canvas: HTMLCanvasElement): { g: CanvasRenderingContext2D; w: number; h: number } => {
    const { clientWidth: w, clientHeight: h } = canvas;
    const k = Math.min(3, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) [canvas.width, canvas.height] = [Math.round(w * k), Math.round(h * k)];
    const g = canvas.getContext("2d")!;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, w, h);
    return { g, w, h };
  };
  /** The loudest of the sound from `a` to `b`, in the file's seconds, 0 to 1. */
  const loudest = (a: number, b: number) => {
    const long = sound!.buffer.duration;
    let top = 0;
    for (let i = Math.max(0, Math.floor((a / long) * BARS)); i <= Math.min(BARS - 1, (b / long) * BARS); i++) top = Math.max(top, peaks[i]!);
    return top;
  };
  const sumUp = (buffer: AudioBuffer) => {
    const out = new Array<number>(BARS).fill(0);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < data.length; i++) {
        const bar = Math.min(BARS - 1, Math.floor((i / data.length) * BARS));
        out[bar] = Math.max(out[bar]!, Math.abs(data[i]!));
      }
    }
    const top = Math.max(...out) || 1;
    return out.map((v) => v / top);
  };
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  /** The colour of the sound at `t`, read as `of`: its kind's, or, read whole, that of the part there. */
  const colourAt = (t: number, of?: Stretch) => {
    const role = of === undefined || of.role === "all" ? partAt(parts, t)?.role : of.role;
    return role === undefined ? UNMARKED : COLOURS[role];
  };
  interface Frame { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly from: number; readonly to: number }
  /** Steps in a frame, each the piece of wave it reads, as high as its pitch. `head` is where it is playing, if it is. */
  const drawSteps = (g: CanvasRenderingContext2D, steps: readonly Step[], sources: Played["sources"], frame: Frame, head?: number) => {
    const each = frame.w / (frame.to - frame.from);
    const small = frame.h < 40;
    const wide = small ? 2 : 2.5;
    const low = Math.min(0, ...steps.map((step) => step.semitones));
    const high = Math.max(0, ...steps.map((step) => step.semitones));
    const room = high > low ? 0.42 : 0;
    const bar = frame.h * (1 - room);
    const alpha = g.globalAlpha;
    for (const step of steps) {
      const a = frame.x + (step.at - frame.from) * each;
      const b = Math.max(a + 1.5, a + step.lasts * each);
      const y = frame.y + frame.h - bar / 2 - (high > low ? (step.semitones - low) / (high - low) : 0) * frame.h * room;
      g.globalAlpha = alpha * (step.grain ? 0.3 : head === undefined || (head >= step.at && head < step.at + step.lasts) ? 1 : 0.55);
      const of = sources[step.row]?.[step.block];
      for (let px = a; px < b - 0.4; px += wide) {
        const u = (px - a) / (b - a);
        const reads = step.from + (step.reversed ? 1 - u : u) * step.lasts * step.rate;
        const half = Math.max(0.6, loudest(reads, reads + (wide / each) * step.rate) * step.strength * (bar / 2 - 1));
        g.fillStyle = colourAt(reads, of);
        g.fillRect(px, y - half, wide * 0.6, 2 * half);
      }
    }
    g.globalAlpha = alpha;
  };
  /** A whole sequence, small. */
  const drawSmall = (canvas: HTMLCanvasElement, of: Sequence) => {
    const { g, w, h } = sized(canvas);
    if (w === 0) return;
    const it = stepsOf(of, parts, sound!.part, hooks.period());
    const tall = h / of.rows.length;
    of.rows.forEach((_, row) => drawSteps(g, it.steps.filter((step) => step.row === row), it.sources, { x: 0, y: row * tall, w, h: tall - 1, from: 0, to: it.end }));
  };
  const placeOf = (span: BlockSpan, it: Played, w: number) => {
    const rows = sequence.rows.length;
    const x = (span.start / it.end) * w;
    return { x, w: Math.max(2, ((span.end - span.start) / it.end) * w - 2), y: MADE.top + (span.row * MADE.tall) / rows, h: MADE.tall / rows - (rows > 1 ? 3 : 0) };
  };
  /** The pieces that play something, each where it is. */
  const pieces = (it: Played, w: number) => it.blocks.flatMap((span) => {
    const from = it.sources[span.row]?.[span.block];
    return from === undefined || span.end - span.start < 0.01 ? [] : [{ span, from, block: sequence.rows[span.row]![span.block]!, ...placeOf(span, it, w) }];
  });
  const stageCanvas = $<HTMLCanvasElement>(".seq-stage > canvas");
  const xOf = (t: number, w: number) => ((t - sound!.part.start) / (sound!.part.end - sound!.part.start)) * w;

  const drawOriginal = (g: CanvasRenderingContext2D, w: number, on: Stretch | undefined) => {
    const { start, end } = sound!.part;
    const each = (end - start) / w;
    for (let x = 0; x < w; x += 3) {
      const t = start + x * each;
      const inside = on !== undefined && t >= on.start && t < on.end;
      const half = Math.max(0.6, loudest(t, t + 3 * each) * (WAVE.tall / 2 - 2));
      g.globalAlpha = on !== undefined && !inside ? 0.28 : 0.95;
      g.fillStyle = colourAt(t, inside ? on : undefined);
      g.fillRect(x, WAVE.top + WAVE.tall / 2 - half, 2, 2 * half);
    }
    for (const it of parts) {
      const picked = on?.id === it.id;
      const a = xOf(it.start, w);
      g.fillStyle = g.strokeStyle = COLOURS[it.role];
      g.beginPath();
      g.roundRect(a + 0.5, WAVE.top - 1, Math.max(2, xOf(it.end, w) - a - 1), WAVE.tall + 2, 5);
      g.globalAlpha = picked ? 0.2 : on === undefined ? 0.1 : 0.04;
      g.fill();
      g.globalAlpha = picked ? 1 : on === undefined ? 0.55 : 0.25;
      g.lineWidth = picked ? 1.5 : 1;
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  /** Both waves, and a ribbon from each piece up to the stretch it reads. True while the pieces still come out of theirs. */
  const drawStage = (): boolean => {
    const { g, w } = sized(stageCanvas);
    const it = run?.heard === "new" ? run.played : now();
    const time = run === undefined ? undefined : run.ctx.currentTime - (run.ctx.outputLatency || 0) - run.start;
    const head = run !== undefined && run.heard !== "original" && time! >= run.from ? time : undefined;
    const on = chosen() !== undefined ? read() : slot !== undefined ? inSlot(slot)[0] : markedPart();
    drawOriginal(g, w, on);
    let growing = false;
    pieces(it, w).forEach(({ span, from, ...to }, i) => {
      const steps = it.steps.filter((step) => step.row === span.row && step.block === span.block);
      if (steps.length === 0) return;
      const picked = at !== undefined ? at[0] === span.row && at[1] === span.block : slot !== undefined ? sequence.rows[span.row]![span.block]!.phase === slot : marked !== undefined && from.id === marked;
      const dimmed = (at !== undefined || marked !== undefined || slot !== undefined) && !picked;
      const u = grown === undefined || calm.matches ? 1 : clamp((performance.now() / 1000 - grown - i * GROW_APART) / GROW, 0, 1);
      if (u < 1) growing = true;
      const e = 1 - (1 - u) ** 3;
      const mix = (a: number, b: number) => a + (b - a) * e;
      const s0 = xOf(Math.min(...steps.map((step) => step.from)), w);
      const s1 = Math.max(s0 + 3, Math.min(w, xOf(Math.max(...steps.map((step) => step.from + step.lasts * step.rate)), w)));
      const [a, b, y, h] = [mix(s0, to.x), mix(s1, to.x + to.w), mix(WAVE.top, to.y), mix(WAVE.tall, to.h)];
      const top = WAVE.top + WAVE.tall + 3;
      const foot = span.row === 0 ? y - 3 : MADE.top - 3;
      if (foot > top) {
        const mid = (top + foot) / 2;
        g.beginPath();
        g.moveTo(s0, top);
        g.bezierCurveTo(s0, mid, a, mid, a, foot);
        g.lineTo(b, foot);
        g.bezierCurveTo(b, mid, s1, mid, s1, top);
        g.closePath();
        g.fillStyle = COLOURS[from.role];
        const lit = head !== undefined && steps.some((step) => head >= step.at && head < step.at + step.lasts);
        g.globalAlpha = (dimmed ? 0.05 : picked || lit ? 0.6 : 0.22) * e;
        g.fill();
      }
      g.globalAlpha = dimmed ? 0.35 : 1;
      g.fillStyle = "#ffffff0d";
      g.beginPath();
      g.roundRect(a, y, b - a, h, 7);
      g.fill();
      if (picked && at !== undefined) {
        g.strokeStyle = "#fff";
        g.lineWidth = 2;
        g.stroke();
      }
      g.save();
      g.beginPath();
      g.rect(a, y, b - a + 1, h);
      g.clip();
      const name = 18 * e;
      drawSteps(g, steps, it.sources, { x: a, y: y + name, w: b - a, h: h - name - 3, from: span.start, to: span.end }, head);
      g.restore();
    });
    g.globalAlpha = 1;
    g.fillStyle = "#fff";
    if (head !== undefined && head <= it.end) g.fillRect((head / it.end) * w - 1, MADE.top, 2, MADE.tall);
    // Where in the original it is reading.
    if (time !== undefined) for (const step of run!.steps) {
      if (time < step.at || time >= step.at + step.lasts) continue;
      const into = (time - step.at) * step.rate;
      g.fillRect(xOf(step.reversed ? step.from + step.lasts * step.rate - into : step.from + into, w) - 1, WAVE.top, 2, WAVE.tall);
    }
    return growing;
  };

  const yOf = (name: LaneName, value: number, h: number, edge = 10) => h - edge - ((value - LANE_KINDS[name].min) / (LANE_KINDS[name].max - LANE_KINDS[name].min)) * (h - 2 * edge);
  const valueOf = (name: LaneName, y: number, h: number) => {
    const { min, max } = LANE_KINDS[name];
    return clamp(min + ((h - 10 - y) / (h - 20)) * (max - min), min, max);
  };
  /** A lane's steps as bars, from `x` over `w`. */
  const drawLane = (g: CanvasRenderingContext2D, name: LaneName, x: number, w: number, h: number, edge: number, lit?: number) => {
    const b = current();
    const { min, max } = LANE_KINDS[name];
    const zero = yOf(name, clamp(0, min, max), h, edge);
    const each = w / b.steps;
    const gap = each > 8 ? 1.5 : each > 4 ? 0.6 : 0;
    const { varies, cells } = b.lanes[name];
    g.fillStyle = COLOURS[read().role];
    for (let i = 0; i < b.steps; i++) {
      const y = yOf(name, valueAt(b, name, i), h, edge);
      g.globalAlpha = i === lit ? 1 : varies === "pattern" && i >= cells.length ? 0.38 : 0.62;
      g.fillRect(x + i * each + gap, Math.min(y, zero) - 1, Math.max(1, each - 2 * gap), Math.abs(zero - y) + 2);
    }
    g.globalAlpha = 1;
  };
  const drawPane = () => {
    const canvas = body.querySelector<HTMLCanvasElement>(".seq-pane canvas");
    if (canvas === null || chosen() === undefined) return;
    const its = current().lanes[tab];
    const { min, max } = LANE_KINDS[tab];
    const { g, w, h } = sized(canvas);
    const wide = w - 2 * EDGE;
    g.fillStyle = "#ffffff18";
    g.fillRect(EDGE, yOf(tab, clamp(0, min, max), h) - 0.5, wide, 1);
    if (min >= 0 && max > 1) g.fillRect(EDGE, yOf(tab, 1, h), wide, 1);
    const head = run === undefined || run.heard === "original" ? undefined : run.ctx.currentTime - (run.ctx.outputLatency || 0) - run.start;
    const lit = head === undefined ? undefined : [...run!.steps].reverse().find((step) => step.row === at![0] && step.block === at![1] && head >= step.at && head < step.at + Math.max(0.05, step.lasts))?.index;
    drawLane(g, tab, EDGE, wide, h, 10, lit);
    g.strokeStyle = "#ffffffb0";
    g.lineWidth = 1.5;
    g.beginPath();
    for (let i = 0; i <= 40; i++) g.lineTo(EDGE + (wide * i) / 40, yOf(tab, slopeAt(its, i / 40), h));
    g.stroke();
    g.fillStyle = "#fff";
    for (const [x, value] of [[EDGE / 2, its.from], [w - EDGE / 2, its.to]] as const) {
      g.beginPath();
      g.arc(x, yOf(tab, value, h), 8, 0, 7);
      g.fill();
    }
  };
  let frame = 0;
  const animate = () => {
    if (frame !== 0) return;
    const tick = () => {
      frame = 0;
      if (root.hidden || sound === undefined) return;
      const growing = drawStage();
      if (!growing) grown = undefined;
      $(".seq-pieces").toggleAttribute("data-growing", growing);
      if (fine) drawPane();
      if (growing || run !== undefined) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };

  // ---- On the picture: parts and pieces ------------------------------------------

  const ruler = document.createElement("canvas").getContext("2d")!;
  const widthOf = (text: string) => {
    ruler.font = `600 13px ${getComputedStyle(root).fontFamily}`;
    return ruler.measureText(text).width;
  };
  const edges = [...root.querySelectorAll<HTMLElement>("[data-edge]")];
  /** A part touched: what the chosen piece plays, or else chosen itself, and heard. */
  const touchPart = (it: SoundPart) => {
    if (chosen() !== undefined) return editBlock((b) => ({ ...b, part: it.id }));
    if (slot !== undefined) return fillSlot(it.id);
    if (marked === it.id) return choose(undefined);
    choose(undefined, it.id);
    playStretch(it);
  };
  /** The names over the wave, the ends of the part chosen, and the pieces. */
  const showStage = () => {
    const w = $<HTMLElement>(".seq-stage").clientWidth;
    const b = chosen();
    const on = b !== undefined ? [read().id] : slot !== undefined ? inSlot(slot).map(({ id }) => id) : marked === undefined ? [] : [marked];
    const taking = b !== undefined || slot !== undefined;
    // Each name over its part, moved along where two would meet, and short where they do not all fit.
    const names = parts.map((it) => ({ it, name: partName(parts, it), x: (xOf(it.start, w) + xOf(it.end, w)) / 2, half: 0 })).sort((a, z) => a.x - z.x);
    const measure = () => names.reduce((sum, one) => sum + 2 * (one.half = widthOf(one.name) / 2 + 7), 0);
    if (measure() > w) {
      for (const one of names) one.name = one.name.replace(/^(\w)[\w-]*/, "$1");
      measure();
    }
    let edge = 0;
    for (const one of names) edge = (one.x = Math.max(edge + one.half, one.x)) + one.half;
    edge = w;
    for (const one of [...names].reverse()) edge = (one.x = Math.min(edge - one.half, one.x)) - one.half;
    const holder = $<HTMLElement>(".seq-parts");
    const focused = holder.contains(document.activeElement);
    holder.replaceChildren(...names.map(({ it, name, x }) => {
      const button = made<HTMLButtonElement>(`<button type="button" style="left:${x}px;--k:${COLOURS[it.role]}">${name}</button>`);
      button.setAttribute("aria-label", `${taking ? "Use" : "Part"}: ${partName(parts, it)}`);
      pressed(button, on.includes(it.id));
      button.addEventListener("click", () => touchPart(it));
      return button;
    }));
    holder.toggleAttribute("data-on", on.length > 0);
    if (focused) holder.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
    showEdges();
    originalButton.hidden = taking;
    const addPart = $<HTMLButtonElement>(".part-add");
    addPart.hidden = taking;
    addPart.disabled = parts.length >= MOST_PARTS;
    const row = $<HTMLElement>(".seq-pieces");
    const held = row.contains(document.activeElement);
    row.replaceChildren(...pieces(now(), w).map(({ span, from, block: its, x, y, w: wide, h }) => {
      const name = pieceName(its, from);
      const button = made<HTMLButtonElement>(`<button type="button" style="left:${x}px;top:${y}px;width:${wide}px;height:${h}px;--k:${COLOURS[from.role]}">${widthOf(name) + 12 < wide ? name : ""}</button>`);
      button.setAttribute("aria-label", `Piece ${span.block + 1}${sequence.rows.length > 1 ? `, row ${span.row + 1}` : ""}: ${partName(parts, from)}, ${moveOf(its)}`);
      const mine = at?.[0] === span.row && at[1] === span.block;
      pressed(button, mine);
      button.addEventListener("click", () => {
        choose(mine ? undefined : [span.row, span.block]);
        if (!mine) hearChosen();
      });
      return button;
    }));
    if (held) row.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  };
  /** A piece just chosen is heard, unless the new sound is going round. */
  const hearChosen = () => {
    if (!(run?.heard === "new" && looping)) playPiece();
  };
  const showEdges = () => {
    const it = markedPart();
    const w = $<HTMLElement>(".seq-stage").clientWidth;
    for (const handle of edges) {
      handle.hidden = it === undefined;
      if (it === undefined) continue;
      const value = it[handle.dataset.edge as "start" | "end"];
      handle.style.left = `${clamp(xOf(value, w), 2, w - 2)}px`;
      slider(handle, sound!.part.start, sound!.part.end, value, `${(value - sound!.part.start).toFixed(2)} s`);
    }
  };
  $<HTMLButtonElement>(".part-add").addEventListener("click", () => {
    const { start, end } = roomFor(parts, sound!.part);
    const it = newPart(parts, start, end, sound!.part);
    setParts([...parts, it]);
    choose(undefined, it.id);
    playStretch(it);
  });

  // On the wave: a tap takes the part there; a drag marks a new one, or slides the one chosen.
  let drag: { pointer: number; t: number; x: number; from: Before; slides?: SoundPart; id?: string; went?: boolean } | undefined;
  const timeAt = (x: number) => {
    const box = stageCanvas.getBoundingClientRect();
    return sound!.part.start + clamp((x - box.left) / box.width, 0, 1) * (sound!.part.end - sound!.part.start);
  };
  const dragged = () => {
    played = undefined;
    showStage();
    animate();
  };
  stageCanvas.addEventListener("pointerdown", (event) => {
    if (drag !== undefined || sound === undefined || event.button !== 0) return;
    const y = event.clientY - stageCanvas.getBoundingClientRect().top;
    // Beside both waves: nothing is chosen.
    if (y < WAVE.top - 6 || y > WAVE.top + WAVE.tall + 8) {
      if (at !== undefined || marked !== undefined || slot !== undefined) choose(undefined);
      return;
    }
    stageCanvas.setPointerCapture(event.pointerId);
    const t = timeAt(event.clientX);
    const it = markedPart();
    drag = { pointer: event.pointerId, t, x: event.clientX, from: before(), ...(it !== undefined && t >= it.start && t < it.end ? { slides: it } : {}) };
  });
  stageCanvas.addEventListener("pointermove", (event) => {
    if (drag?.pointer !== event.pointerId || (drag.went !== true && Math.abs(event.clientX - drag.x) < DRAGGED)) return;
    const t = timeAt(event.clientX);
    if (drag.slides !== undefined) parts = slidTo(parts, drag.slides.id, drag.slides.start + t - drag.t, sound!.part);
    else if (drag.id === undefined) {
      if (parts.length >= MOST_PARTS) return;
      const it = newPart(parts, drag.t, t, sound!.part);
      drag.id = it.id;
      parts = [...parts, it];
      if (chosen() !== undefined) sequence = withBlock(sequence, at![0], at![1], (b) => ({ ...b, part: it.id }));
      else if (slot !== undefined) sequence = withSlots(sequence, { ...sequence.slots, [slot]: it.id });
      else marked = it.id;
    } else {
      const { id } = drag;
      const { start, end } = newPart(parts, drag.t, t, sound!.part);
      parts = withPart(parts, id, { start, end });
    }
    drag.went = true;
    dragged();
  });
  stageCanvas.addEventListener("pointerup", (event) => {
    if (drag?.pointer !== event.pointerId) return;
    const { from, went, t } = drag;
    drag = undefined;
    if (went === true) {
      setParts(parts, from);
      draw();
      const it = markedPart();
      if (it === undefined) hear();
      else playStretch(it);
      return;
    }
    const it = partAt(parts, t);
    if (it !== undefined) touchPart(it);
    else if (at !== undefined || marked !== undefined || slot !== undefined) choose(undefined);
  });
  stageCanvas.addEventListener("pointercancel", (event) => {
    if (drag?.pointer !== event.pointerId) return;
    ({ parts, sequence, marked, slot } = drag.from);
    drag = undefined;
    draw();
  });
  const arrow = (event: KeyboardEvent): number => ({ ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 })[event.key] ?? 0;
  for (const handle of edges) {
    const end = handle.dataset.edge as "start" | "end";
    let from: Before | undefined;
    let off = 0;
    handle.addEventListener("pointerdown", (event) => {
      const it = markedPart();
      if (it === undefined || from !== undefined) return;
      handle.setPointerCapture(event.pointerId);
      from = before();
      // By as much as the finger moves, so it does not jump.
      off = it[end] - timeAt(event.clientX);
    });
    handle.addEventListener("pointermove", (event) => {
      if (from === undefined || marked === undefined) return;
      parts = withEnd(parts, marked, end, timeAt(event.clientX) + off, sound!.part);
      dragged();
    });
    const letGo = () => {
      if (from === undefined) return;
      const step = from;
      from = undefined;
      const [was, is] = [step.parts.find(({ id }) => id === marked), markedPart()];
      if (is === undefined || was === undefined || was[end] === is[end]) return;
      setParts(parts, step);
      draw();
      playStretch(is);
    };
    handle.addEventListener("pointerup", letGo);
    handle.addEventListener("pointercancel", letGo);
    handle.addEventListener("keydown", (event) => {
      const by = arrow(event);
      const it = markedPart();
      if (by === 0 || it === undefined) return;
      event.preventDefault();
      const next = withEnd(parts, it.id, end, it[end] + by * 0.01, sound!.part);
      if (next.find(({ id }) => id === it.id)![end] === it[end]) return;
      setParts(next);
      draw();
    });
  }

  // ---- The panel -----------------------------------------------------------------

  /** What each picture in the panel is drawn by, once it is on the page. */
  let pictures: (() => void)[] = [];
  const card = (name: string, on: boolean, paint: (canvas: HTMLCanvasElement) => void, press: () => void, colour?: string) => {
    const button = made<HTMLButtonElement>(`<button type="button" class="seq-card"><span>${name}</span><canvas aria-hidden="true"></canvas></button>`);
    if (colour !== undefined) button.style.color = colour;
    pressed(button, on);
    button.addEventListener("click", press);
    pictures.push(() => paint(button.querySelector("canvas")!));
    return button;
  };
  const grid = (cards: readonly HTMLElement[], more = "") => {
    const it = made(`<div class="seq-grid ${more}"></div>`);
    it.append(...cards);
    return it;
  };
  const toolRow = (tools: readonly { op: string; label: string; icon: IconName; can: boolean; press: () => void }[]) => {
    const it = made(`<div class="seq-tools" role="toolbar"></div>`);
    it.append(...tools.map((tool) => {
      const button = made<HTMLButtonElement>(`<button type="button" data-op="${tool.op}">${iconMarkup(tool.icon)}<span>${tool.label}</span></button>`);
      button.disabled = !tool.can;
      button.addEventListener("click", tool.press);
      return button;
    }));
    return it;
  };
  const crumbs = (back: string, title: string, kind: Phase | "region" | undefined, goBack: () => void, ...more: HTMLElement[]) => {
    const it = made(`<div class="seq-crumbs"><button type="button" class="up">‹ ${back}</button><b>${kind === undefined ? title : `<i style="color:${COLOURS[kind]}">${title}</i>`}</b></div>`);
    it.querySelector("button")!.addEventListener("click", goBack);
    it.append(...more);
    return it;
  };
  const small = (name: IconName, label: string, can: boolean, press: () => void) => {
    const button = made<HTMLButtonElement>(`<button type="button" class="small" aria-label="${label}" title="${label}">${iconMarkup(name)}</button>`);
    button.disabled = !can;
    button.addEventListener("click", press);
    return button;
  };

  /** What is in a slot, as it is said: a part, or those that take turns. */
  const slotSaid = (it: Phase) => {
    const all = inSlot(it);
    return all.length === 0 ? "" : all.length === 1 ? partName(parts, all[0]!) : "In turn";
  };
  const slotRow = () => {
    const row = made(`<div class="seq-slots" role="group" aria-label="Slots"></div>`);
    row.append(...slotsOf(sequence).map((it) => {
      const from = inSlot(it)[0];
      const button = card(it === "all" ? "Sound" : ROLE_LABELS[it], false, (canvas) => {
        if (from !== undefined) drawStretch(canvas, from);
      }, () => chooseSlot(it));
      button.removeAttribute("aria-pressed");
      // Said only where it is not what the slot's own name says.
      const inIt = slotSaid(it);
      if (inIt !== ROLE_LABELS[it]) button.append(made(`<small style="color:${from === undefined ? "inherit" : COLOURS[from.role]}">${inIt}</small>`));
      if (from !== undefined && inIt === ROLE_LABELS[it]) button.style.color = COLOURS[from.role];
      button.setAttribute("aria-label", `Slot ${ROLE_LABELS[it]}: ${inIt}`);
      return button;
    }));
    return row;
  };
  const slotPanel = (it: Phase) => {
    const filled = sequence.slots?.[it];
    const on = inSlot(it);
    const several = it !== "all" && ofRole(parts, it).length > 1;
    const free = several && (filled === undefined || (filled !== WHOLE && !parts.some(({ id }) => id === filled)));
    return [
      crumbs("Templates", it === "all" ? "Slot" : `${ROLE_LABELS[it]} slot`, undefined, () => choose(undefined), small("play", "Play new sound", true, playNew)),
      grid([
        ...(several ? [card("In turn", free, (canvas) => {
          const { g, w, h } = sized(canvas);
          const alike = ofRole(parts, it);
          g.fillStyle = COLOURS[it];
          alike.forEach((_, i) => g.fillRect((w * i) / alike.length, h / 4, w / alike.length - 3, h / 2));
        }, () => fillSlot(undefined))] : []),
        ...clipCards(free ? undefined : on[0]?.id, fillSlot),
      ]),
    ];
  };
  const presetPanel = () => [
    made(`<div class="seq-crumbs"><b>${templateSaid() || "Pieces"}</b></div>`),
    slotRow(),
    made(`<h4>Templates</h4>`),
    grid(Object.entries(PRESETS).map(([name, its]) => card(name, sequence.rows === its.rows, (canvas) => drawSmall(canvas, withSlots(its, sequence.slots)), () => {
      halt();
      grown = performance.now() / 1000;
      keepStep(before());
      preset = name;
      // Its slots stay filled as they were.
      sequence = withSlots(its, sequence.slots);
      draw();
      hear();
    }))),
  ];
  /** A stretch of the original, small, in one colour or in its parts'. */
  const drawStretch = (canvas: HTMLCanvasElement, it: Stretch) => {
    const { g, w, h } = sized(canvas);
    const each = (it.end - it.start) / Math.max(1, w);
    for (let x = 0; x < w; x += 2.5) {
      const t = it.start + x * each;
      const half = Math.max(0.6, loudest(t, t + 2.5 * each) * (h / 2 - 1));
      g.fillStyle = colourAt(t, it);
      g.fillRect(x, h / 2 - half, 1.6, 2 * half);
    }
  };
  /** What may be played, each to press: every part, as they come in the sound, and all of it. */
  const clipCards = (on: string | undefined, take: (id: string) => void) => [
    ...[...parts].sort((a, z) => a.start - z.start).map((it) => card(partName(parts, it), it.id === on, (canvas) => drawStretch(canvas, it), () => take(it.id), COLOURS[it.role])),
    card(ROLE_LABELS.all, on === WHOLE, (canvas) => drawStretch(canvas, whole()), () => take(WHOLE), COLOURS.all),
  ];
  const partPanel = (it: SoundPart) => [
    crumbs("Templates", partName(parts, it), it.role, () => choose(undefined), small("play", "Play this part", true, () => playStretch(it))),
    grid(ROLES.map((role) => card(ROLE_LABELS[role], role === it.role && it.name === undefined, (canvas) => drawStretch(canvas, { ...it, role }), () => {
      if (role !== it.role || it.name !== undefined) setParts(parts.map((one) => (one.id === it.id ? named({ ...one, role }, "") : one)));
      draw();
      playStretch(it);
    }, COLOURS[role]))),
    toolRow([
      { op: "copy-part", label: "Copy", icon: "duplicate", can: parts.length < MOST_PARTS, press: () => {
        // A little along, so both can be seen; back where it was if it is to be heard two ways.
        const copy = { ...it, id: newPartId(parts) };
        const long = it.end - it.start;
        const along = it.end + long * 0.25 <= sound!.part.end ? long * 0.25 : -Math.min(long * 0.25, it.start - sound!.part.start);
        setParts(slidTo([...parts, copy], copy.id, it.start + along, sound!.part));
        choose(undefined, copy.id);
      } },
      { op: "bin-part", label: "Delete", icon: "trash", can: true, press: () => {
        halt();
        setParts(parts.filter(({ id }) => id !== it.id));
        choose(undefined);
      } },
    ]),
  ];

  const knobRow = (id: KnobName) => {
    const { label, list, min, max, step, get, set, say } = KNOBS[id];
    const value = get(current());
    const row = made(`<label class="seq-knob"><span>${label}</span><input type="range" data-knob="${id}" min="${list === undefined ? min : 0}" max="${list === undefined ? max : list.length - 1}" step="${step}"><output></output></label>`);
    const input = row.querySelector("input")!;
    const told = row.querySelector("output")!;
    input.value = String(list === undefined ? value : list.reduce((best, one, i) => (Math.abs(one - value) < Math.abs(list[best]! - value) ? i : best), 0));
    const show = (now: number) => input.setAttribute("aria-valuetext", (told.value = say(now)));
    show(value);
    let from: Before | undefined;
    input.addEventListener("input", () => {
      from ??= before();
      const next = list === undefined ? +input.value : list[+input.value]!;
      sequence = withBlock(sequence, at![0], at![1], (b) => set(b, next));
      show(next);
      dragged();
    });
    input.addEventListener("change", () => {
      if (from !== undefined) keepStep(from);
      from = undefined;
      draw();
      hear();
    });
    return row;
  };
  const tool = (op: string) => {
    const [r, k] = at!;
    const row = sequence.rows[r]!;
    const inRow = (blocks: readonly Block[], next: number | undefined) => edit({ ...sequence, rows: sequence.rows.map((it, i) => (i === r ? blocks : it)) }, next === undefined ? undefined : [r, next]);
    if (op === "copy") inRow([...row.slice(0, k + 1), current(), ...row.slice(k + 1)], k + 1);
    else if (op === "layer") edit({ ...sequence, rows: [...sequence.rows, [withMove(block("attack"), "Rhythm")]] }, [sequence.rows.length, 0]);
    else if (op === "surprise") editBlock((b) => surprised(b, Math.random));
    else if (op === "left" || op === "right") {
      const to = k + (op === "left" ? -1 : 1);
      const blocks = [...row];
      [blocks[k], blocks[to]] = [blocks[to]!, blocks[k]!];
      inRow(blocks, to);
    } else if (row.length > 1) inRow(row.filter((_, i) => i !== k), undefined);
    else edit({ ...sequence, rows: sequence.rows.filter((_, i) => i !== r) }, undefined);
  };
  const piecePanel = (b: Block) => {
    const [r, k] = at!;
    const row = sequence.rows[r]!;
    const from = read();
    const move = moveOf(b);
    const all = pieces(now(), 1).map(({ span }) => [span.row, span.block] as const);
    const here = all.findIndex((one) => one[0] === r && one[1] === k);
    const beside = (by: 1 | -1) => all[here + by];
    const stepTo = (by: 1 | -1) => {
      choose(beside(by));
      hearChosen();
    };
    const head = crumbs("Templates", partName(parts, from), from.role, () => choose(undefined),
      small("back", "Piece before", beside(-1) !== undefined, () => stepTo(-1)), small("chev", "Piece after", beside(1) !== undefined, () => stepTo(1)), small("play", "Play this piece", true, playPiece));
    if (move !== PLAIN) head.querySelector("b")!.append(` · ${move}`);
    const can: Record<string, boolean> = { left: k > 0, right: k < row.length - 1, copy: row.length < MOST_BLOCKS, layer: sequence.rows.length < MOST_ROWS, surprise: true, bin: sequence.rows.length > 1 || row.length > 1 };
    const more = made(`<button type="button" class="seq-more">Fine tune${iconMarkup("chev")}</button>`);
    more.addEventListener("click", () => choose(at, undefined, true));
    const clips = made(`<div class="scroll-x seq-clips" role="group" aria-label="Plays"></div>`);
    // Its slot's, as the template has it, or one of its own.
    const own = b.part !== undefined && (b.part === WHOLE || parts.some(({ id }) => id === b.part));
    clips.append(card(b.phase === "all" ? "Slot" : `${ROLE_LABELS[b.phase]} slot`, !own, (canvas) => drawStretch(canvas, inSlot(b.phase)[0] ?? from), () => editBlock(({ part: _own, ...its }) => its)));
    clips.append(...clipCards(own ? from.id : undefined, (id) => editBlock((its) => ({ ...its, part: id }))));
    return [
      head,
      made(`<h4>Plays</h4>`),
      clips,
      made(`<h4>Does</h4>`),
      grid(Object.keys(MOVES).map((name) => card(name, name === move, (canvas) => drawSmall(canvas, { rows: [[{ ...withMove(b, name), part: from.id }]] }), () => editBlock((its) => withMove(its, name)))), "four"),
      ...MOVES[move]!.knobs.map(knobRow),
      toolRow(TOOLS.map((it) => ({ ...it, can: can[it.op]!, press: () => tool(it.op) }))),
      more,
    ];
  };

  /** The template it began as, and whether its pieces have been changed since. */
  const templateSaid = () => (preset === "" ? "" : sequence.rows === PRESETS[preset]!.rows ? preset : `${preset}, changed`);
  /** Everything that shows the sequence, brought up to date. */
  const draw = () => {
    if (sound === undefined) return;
    played = undefined;
    if (at !== undefined && chosen() === undefined) at = undefined;
    fine &&= at !== undefined;
    if (slot !== undefined && !slotsOf(sequence).includes(slot)) slot = undefined;
    const b = chosen();
    root.style.setProperty("--c", b === undefined ? "var(--accent)" : COLOURS[read().role]);
    $<HTMLButtonElement>(".undo").disabled = past.length === 0;
    $<HTMLButtonElement>(".redo").disabled = future.length === 0;
    $<HTMLElement>(".seq-head.foot span").textContent = templateSaid();
    showStage();
    const part = markedPart();
    // The same view drawn again stays where it was scrolled, and what had focus keeps it.
    const view = b !== undefined ? (fine ? "fine" : "piece") : slot !== undefined ? "slot" : part !== undefined ? "part" : "presets";
    const top = body.dataset.view === view ? body.scrollTop : 0;
    const active = body.contains(document.activeElement) ? [...body.querySelectorAll("button, input, [tabindex]")].indexOf(document.activeElement!) : -1;
    const same = body.dataset.view === view;
    body.dataset.view = view;
    pictures = [];
    body.replaceChildren(...(b !== undefined ? (fine ? finePanel(b) : piecePanel(b)) : slot !== undefined ? slotPanel(slot) : part !== undefined ? partPanel(part) : presetPanel()));
    if (fine) showFine();
    for (const paint of pictures) paint();
    body.scrollTop = top;
    if (active >= 0) (same ? body.querySelectorAll<HTMLElement>("button, input, [tabindex]")[active] : body.querySelector<HTMLElement>("button"))?.focus({ preventScroll: true });
    animate();
  };
  const slider = (it: HTMLElement, min: number, max: number, value: number, text: string) => {
    it.setAttribute("aria-valuemin", String(min));
    it.setAttribute("aria-valuemax", String(max));
    it.setAttribute("aria-valuenow", value.toFixed(2));
    it.setAttribute("aria-valuetext", text);
  };


  // ---- Fine tune: the lanes drawn by hand --------------------------------------------

  // The pane is one, kept from one drawing to the next, so a drag on it goes on.
  const pane = made(`<div class="seq-pane"><canvas aria-hidden="true"></canvas><i role="slider" tabindex="0" data-end="from" aria-label="Start"></i><i role="slider" tabindex="0" data-end="to" aria-label="End"></i><output hidden></output></div>`);
  const told = pane.querySelector("output")!;
  let drawing: { pointer: number; what: "from" | "to" | "cells" | "slope"; before: Before } | undefined;
  /** As it is set by a finger: whole semitones, hundredths, and at rest when close to it. */
  const near = (value: number) => {
    const { min, max, rest, whole } = LANE_KINDS[tab];
    return whole === true ? Math.round(value) : Math.abs(value - rest) < (max - min) * 0.025 ? rest : +value.toFixed(2);
  };
  const drawAt = (event: PointerEvent) => {
    const box = pane.getBoundingClientRect();
    const { min, max, span } = LANE_KINDS[tab];
    const value = near(valueOf(tab, event.clientY - box.top, box.height));
    const b = current();
    const its = b.lanes[tab];
    let change: Partial<Lane>;
    if (drawing!.what === "from" || drawing!.what === "to") change = { [drawing!.what]: value };
    else if (drawing!.what === "cells") {
      const step = clamp(Math.floor(((event.clientX - box.left - EDGE) / (box.width - 2 * EDGE)) * b.steps), 0, b.steps - 1);
      const under = slopeAt(its, b.steps > 1 ? step / (b.steps - 1) : 0);
      const cells = [...its.cells];
      cells[step % cells.length] = span === undefined ? clamp(value / Math.max(0.05, under), 0, max) : near(value - under);
      change = { cells };
    } else if (Math.abs(its.to - its.from) < (max - min) * 0.04) change = { from: value, to: value };
    else change = { bend: clamp(Math.log2(Math.log(clamp((value - its.from) / (its.to - its.from), 0.03, 0.97)) / Math.log(0.5)) / 2, -MOST_BEND, MOST_BEND) };
    sequence = withBlock(sequence, at![0], at![1], (it) => withLane(it, tab, change));
    played = undefined;
    told.hidden = false;
    told.value = said(tab, value);
    showStage();
    for (const paint of pictures) paint();
    animate();
  };
  pane.addEventListener("pointerdown", (event) => {
    if (drawing !== undefined) return;
    const box = pane.getBoundingClientRect();
    const x = event.clientX - box.left;
    pane.setPointerCapture(event.pointerId);
    drawing = { pointer: event.pointerId, what: x < EDGE ? "from" : x > box.width - EDGE ? "to" : current().lanes[tab].varies === "pattern" ? "cells" : "slope", before: before() };
    drawAt(event);
  });
  pane.addEventListener("pointermove", (event) => {
    if (drawing?.pointer === event.pointerId) drawAt(event);
  });
  const putDown = (event: PointerEvent) => {
    if (drawing?.pointer !== event.pointerId) return;
    keepStep(drawing.before);
    drawing = undefined;
    told.hidden = true;
    draw();
    hear();
  };
  pane.addEventListener("pointerup", putDown);
  pane.addEventListener("pointercancel", putDown);
  pane.addEventListener("keydown", (event) => {
    const end = (event.target as HTMLElement).dataset.end as "from" | "to" | undefined;
    const by = arrow(event);
    if (end === undefined || by === 0) return;
    event.preventDefault();
    const { min, max, whole } = LANE_KINDS[tab];
    editBlock((b) => withLane(b, tab, { [end]: near(clamp(b.lanes[tab][end] + by * (whole === true ? 1 : (max - min) / 20), min, max)) }));
  });

  const varyBox = made(`<div class="seq-vary"></div>`);
  /** What a variation has to set: a pattern its length, a wave its speeds and depth, chance its depth. */
  const drawVary = () => {
    const box = varyBox;
    const its = current().lanes[tab];
    const showing = `${at!.join()} ${tab} ${its.varies}`;
    const slides: readonly (readonly [string, number, number, (it: Lane) => number, (value: number, it: Lane) => Partial<Lane>])[] =
      its.varies === "wave" ? [["From", MOST_RATE, 0.5, (it) => it.rate[0], (v, it) => ({ rate: [v, it.rate[1]] })], ["To", MOST_RATE, 0.5, (it) => it.rate[1], (v, it) => ({ rate: [it.rate[0], v] })], ["Depth", 1, 0.05, (it) => it.depth, (depth) => ({ depth })]]
      : its.varies === "chance" ? [["Depth", 1, 0.05, (it) => it.depth, (depth) => ({ depth })]] : [];
    if (box.dataset.showing !== showing) {
      box.dataset.showing = showing;
      if (its.varies === "pattern") {
        box.innerHTML = `<div class="stepper"><button type="button" aria-label="Shorter pattern">−</button><span></span><button type="button" aria-label="Longer pattern">+</button></div>`;
        const [less, more] = box.querySelectorAll("button") as unknown as [HTMLButtonElement, HTMLButtonElement];
        const cells = (change: (cells: readonly number[]) => readonly number[]) => editBlock((b) => withLane(b, tab, { cells: change(b.lanes[tab].cells) }));
        less.addEventListener("click", () => cells((it) => it.slice(0, -1)));
        more.addEventListener("click", () => cells((it) => [...it, LANE_KINDS[tab].span === undefined ? 1 : 0]));
      } else {
        box.innerHTML = slides.map(([name, max, step]) => `<label>${name}<input type="range" min="0" max="${max}" step="${step}"></label>`).join("");
        box.querySelectorAll("input").forEach((input, i) => {
          let from: Before | undefined;
          input.addEventListener("input", () => {
            from ??= before();
            sequence = withBlock(sequence, at![0], at![1], (b) => withLane(b, tab, slides[i]![4](+input.value, b.lanes[tab])));
            dragged();
          });
          input.addEventListener("change", () => {
            if (from !== undefined) keepStep(from);
            from = undefined;
            draw();
            hear();
          });
        });
      }
    }
    if (its.varies === "pattern") {
      box.querySelector("span")!.textContent = `Every ${its.cells.length}`;
      const [less, more] = box.querySelectorAll("button");
      less!.disabled = its.cells.length < 2;
      more!.disabled = its.cells.length >= MOST_CELLS;
    } else box.querySelectorAll("input").forEach((input, i) => (input.value = String(slides[i]![3](its))));
  };

  const finePanel = (b: Block) => [
    crumbs(pieceName(b, read()), "Fine tune", undefined, () => choose(at), small("play", "Play this piece", true, playPiece)),
    grid(LANES.map((name) => card(LANE_LABELS[name], name === tab, (canvas) => {
      const { g, w, h } = sized(canvas);
      drawLane(g, name, 0, w, h, 2);
    }, () => {
      tab = name;
      draw();
    })), "small"),
    pane,
    (() => {
      const row = made(`<div class="seq-tools varies" role="group" aria-label="Variation"></div>`);
      row.append(...VARIES.map((varies) => {
        const button = made<HTMLButtonElement>(`<button type="button"><svg viewBox="0 0 34 18" aria-hidden="true">${VARY_PATHS[varies]}</svg><span>${VARY_LABELS[varies]}</span></button>`);
        pressed(button, b.lanes[tab].varies === varies);
        button.addEventListener("click", () => editBlock((its) => withLane(its, tab, { varies })));
        return button;
      }));
      return row;
    })(),
    varyBox,
  ];
  const showFine = () => {
    const its = current().lanes[tab];
    pane.querySelectorAll<HTMLElement>("[data-end]").forEach((end) => {
      const value = its[end.dataset.end as "from" | "to"];
      slider(end, LANE_KINDS[tab].min, LANE_KINDS[tab].max, value, said(tab, value));
    });
    drawVary();
  };

  // ---- Keeping, opening and closing ------------------------------------------------

  const form = $<HTMLFormElement>(".synth-keep");
  const nameInput = $<HTMLInputElement>(".name");
  const loopInput = $<HTMLInputElement>(".keep-loop");
  const add = $<HTMLButtonElement>(".add");
  /** What a new one is called: after its preset, if it is one still. */
  const suggested = () => `${sound!.name} ${preset !== "" && sequence.rows === PRESETS[preset]!.rows ? preset.toLowerCase() : "sequence"}`.slice(0, 40);
  $<HTMLButtonElement>(".keep").addEventListener("click", () => {
    halt();
    nameInput.value = editing?.name ?? suggested();
    loopInput.checked = looping;
    form.hidden = false;
    nameInput.focus();
    nameInput.select();
  });
  $<HTMLButtonElement>(".cancel").addEventListener("click", () => {
    form.hidden = true;
    $<HTMLButtonElement>(".keep").focus();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void (async () => {
      add.disabled = true;
      add.textContent = "Baking…";
      try {
        const it = sound!;
        const loop = loopInput.checked;
        played = undefined;
        const result = now();
        const buffer = await bakeSequence(it.buffer, result.steps, loop ? loopLength(result, hooks.period()) : result.end, loop);
        const kept = await hooks.keep({ name: nameInput.value.trim() || "sequence", buffer, recipe: { sequence, from: it.id, parts }, played: result, loop, ...(editing === undefined ? {} : { replace: editing.id }) });
        if (kept) {
          drafts.forget(draftOf());
          past = [];
          future = [];
          close();
        }
      } finally {
        add.disabled = false;
        add.textContent = "Add to Sounds";
      }
    })();
  });

  const close = () => {
    if (root.hidden) return;
    saveDraft();
    halt();
    form.hidden = true;
    root.hidden = true;
    delete document.body.dataset.synthOpen;
    // Its audio is large: let go.
    sound = undefined;
    source = undefined;
    hooks.closed();
    back.closed();
  };
  const back = backCloses(close);
  $<HTMLButtonElement>(".back").addEventListener("click", close);
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!form.hidden) form.hidden = true;
    else close();
  });
  new ResizeObserver(() => {
    if (root.hidden || sound === undefined) return;
    showStage();
    for (const paint of pictures) paint();
    animate();
  }).observe(root);

  return {
    open(next, from) {
      sound = next;
      source = sourceOf(next.buffer);
      peaks = sumUp(next.buffer);
      parts = next.parts;
      // One made before is that preset still, if it says the same.
      const given = from === undefined ? undefined : JSON.stringify(from.sequence.rows);
      preset = from === undefined ? FIRST_PRESET : (Object.keys(PRESETS).find((name) => JSON.stringify(PRESETS[name]!.rows) === given) ?? "");
      sequence = preset === "" ? from!.sequence : withSlots(PRESETS[preset]!, from?.sequence.slots);
      editing = from === undefined ? undefined : { id: from.id, name: from.name };
      looping = from?.loop ?? false;
      pressed(loopButton, looping);
      at = undefined;
      marked = undefined;
      slot = undefined;
      fine = false;
      grown = undefined;
      past = [];
      future = [];
      // Left before it was kept, it is as it was left, what it began as a step back.
      const draft = drafts.of(draftOf());
      if (draft !== undefined) {
        past.push(before());
        preset = Object.hasOwn(PRESETS, draft.preset) ? draft.preset : "";
        sequence = checkSequence(draft.sequence);
        // The preset's own rows, unless it was changed.
        if (preset !== "" && JSON.stringify(draft.sequence.rows) === JSON.stringify(PRESETS[preset]!.rows)) sequence = withSlots(PRESETS[preset]!, sequence.slots);
        looping = draft.loop === true;
        pressed(loopButton, looping);
      }
      $<HTMLElement>(".synth-title").replaceChildren(Object.assign(document.createElement("b"), { textContent: from?.name ?? next.name }));
      form.hidden = true;
      root.hidden = false;
      document.body.dataset.synthOpen = "";
      showPlay();
      draw();
      playButton.focus({ preventScroll: true });
      back.opened();
    },
    close,
    isOpen: () => !root.hidden,
  };
}
