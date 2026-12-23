// The sequence editor (docs/generators-research.md §5, mockup
// docs/mockups/sequences.html): a sound's phases played back in steps, and
// kept as a sound of its own.
//
//   the wave    the sound, in its phases' colours, an edge to drag between each
//   the lane    what the sequence plays: each step the piece of wave it reads,
//               as high as its pitch; a block touched is the one edited
//   presets     sequences to start from, data like any other
//   the block   its phase, its steps and beats, and six lanes: a slope drawn
//               by its ends and its middle, and what varies it
//
// Keep bakes it offline (web/audio/sequence.ts) and hands it to the Sounds
// panel with its recipe, so it can be opened again, and the phases, which are
// the sound's own. It follows the synthesizer (ui/synth.ts): the whole screen
// on a phone, at the right on a larger one, a sheet by the sheet contract.

import { bakeSequence, playStep, sourceOf, type Source } from "../audio/sequence.ts";
import { masterOf } from "../audio/master.ts";
import { moveEdge, phaseAt, PHASES, type Phase, type Phases } from "../sources/phases.ts";
import {
  BEAT_CHOICES, block, diced, FIRST_PRESET, isAtRest, LANE_KINDS, LANES, loopLength, MOST_BEND, MOST_BLOCKS, MOST_CELLS, MOST_RATE, MOST_ROWS, PRESETS, slopeAt, STEP_CHOICES, stepsOf, valueAt, VARIES, withBlock, withLane,
  type Block, type Lane, type LaneName, type Played, type Sequence, type SequenceRecipe, type Varies,
} from "../sources/sequence.ts";
import type { Part } from "../sources/trim.ts";
import { icon, iconMarkup, type IconName } from "./icons.ts";
import { sheet } from "./shell.ts";

/** The sound a sequence is made from. */
export interface SequenceSound {
  readonly id: string;
  readonly name: string;
  readonly buffer: AudioBuffer;
  readonly part: Part;
  readonly phases: Phases;
}

export interface SequencerHooks {
  /** The live audio, readied: call inside a touch. */
  audio(): AudioContext;
  /** The project's beat, in seconds. */
  period(): number;
  /** The sound's phases were moved: they are kept with it. */
  phases(id: string, phases: Phases): void;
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

const PHASE_LABELS: Record<Phase, string> = { windup: "Wind-up", attack: "Attack", release: "Release", all: "All" };
const PHASE_COLOURS: Record<Phase, string> = { windup: "#ffd35a", attack: "#ff8c9a", release: "#6fc3ff", all: "#9ba4dc" };
const VARY_LABELS: Record<Varies, string> = { none: "None", pattern: "Pattern", wave: "Wave", chance: "Chance" };
const VARY_PATHS: Record<Varies, string> = {
  none: '<path d="M3 9h28"/>',
  pattern: '<path d="M5 16V6M11 16v-5M17 16V3M23 16V9M29 16V6"/>',
  wave: '<path d="M3 9c3.500-9 6-9 9 0s6 9 9.500 0S27 1 31 8"/>',
  chance: '<path d="M5 12h.01M10 5h.01M15 14h.01M20 7h.01M25 11h.01M30 4h.01" stroke-width="3.500"/>',
};
const OPS: readonly { op: string; label: string; icon: IconName }[] = [
  { op: "after", label: "Add a block after", icon: "after" },
  { op: "under", label: "Add a row", icon: "under" },
  { op: "left", label: "Move earlier", icon: "back" },
  { op: "right", label: "Move later", icon: "chev" },
  { op: "dice", label: "Dice", icon: "dice" },
  { op: "bin", label: "Delete block", icon: "trash" },
];
/** A lane's value, as it is said. */
const said = (name: LaneName, value: number) => (name === "pitch" ? `${value > 0 ? "+" : ""}${Math.round(value)}` : name === "gap" || name === "length" ? `×${value.toFixed(2)}` : `${Math.round(value * 100)}%`);
const beatsSaid = (beats: number) => (beats === 0 ? "Full length" : `${({ 0.25: "¼", 0.5: "½", 1.5: "1½" } as Record<number, string>)[beats] ?? beats} beat${beats > 1 ? "s" : ""}`);

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
/** The margins of the lane's pane, where its ends are held. */
const EDGE = 34;
/** Bars the wave is summed up in, for drawing. */
const BARS = 600;
/** Steps started this far ahead on the audio clock, looked at this often. */
const AHEAD = 0.15;
const LOOK_EVERY = 25;
const MOST_UNDO = 80;

export function createSequencer(hooks: SequencerHooks): Sequencer {
  const root = document.createElement("section");
  root.className = "synth sequencer";
  root.hidden = true;
  root.setAttribute("aria-label", "Sequence");
  const ops = OPS.map(({ op, label, icon: name }) => `<button type="button" data-op="${op}" aria-label="${label}" title="${label}">${iconMarkup(name)}</button>`).join("");
  const stepper = (key: string, less: string, more: string) => `<div class="stepper" data-key="${key}"><button type="button" aria-label="${less}">−</button><span></span><button type="button" aria-label="${more}">+</button></div>`;
  root.innerHTML = `
    <div class="synth-top">
      <button type="button" class="back">‹ Sounds</button>
      <span class="synth-title"></span>
      <button type="button" class="undo icon-button" aria-label="Undo" title="Undo">${iconMarkup("undo")}</button>
      <button type="button" class="redo icon-button" aria-label="Redo" title="Redo">${iconMarkup("redo")}</button>
      <button type="button" class="keep">Keep</button>
    </div>
    <div class="seq-scene">
      <div class="seq-wave"><canvas aria-hidden="true"></canvas>
        <i role="slider" tabindex="0" data-edge="attack" aria-label="Attack starts"></i><i role="slider" tabindex="0" data-edge="release" aria-label="Release starts"></i></div>
      <div class="seq-line"><button type="button" class="play" aria-label="Play">${iconMarkup("play")}</button>
        <div class="seq-lane"><canvas aria-hidden="true"></canvas><div class="seq-blocks"></div></div>
        <button type="button" class="loop" aria-label="Loop" title="Loop" aria-pressed="false">${iconMarkup("loop")}</button></div>
    </div>
    <div class="synth-body">
      <div class="scroll-x seq-presets"></div>
      <div class="seq-ops" role="toolbar" aria-label="Block">${ops}</div>
      <div class="seg seq-phases" role="radiogroup" aria-label="Phase"></div>
      <div class="seq-pair">${stepper("steps", "Fewer steps", "More steps")}${stepper("beats", "Shorter", "Longer")}</div>
      <div class="scroll-x"><div class="seg small seq-tabs" role="radiogroup" aria-label="Lane"></div></div>
      <div class="seq-pane"><canvas aria-hidden="true"></canvas><i role="slider" tabindex="0" data-end="from" aria-label="Start"></i><i role="slider" tabindex="0" data-end="to" aria-label="End"></i><output hidden></output></div>
      <div class="seg small seq-varies" role="radiogroup" aria-label="Variation"></div>
      <div class="seq-vary"></div>
    </div>
    <form class="synth-keep" hidden>
      <label class="keep-name">Name <input class="name" type="text" maxlength="40" autocomplete="off" enterkeyhint="done"></label>
      <label class="keep-check"><input class="keep-loop" type="checkbox"> Loop</label>
      <div class="keep-actions"><button type="button" class="cancel">Cancel</button><button type="submit" class="add">Add to Sounds</button></div>
    </form>`;
  document.body.append(root);
  const $ = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  sheet(root, $<HTMLElement>(".synth-body"));

  let sound: SequenceSound | undefined;
  let source: Source | undefined;
  let peaks: number[] = [];
  let phases: Phases = { attack: 0, release: 0 };
  let sequence: Sequence = PRESETS[FIRST_PRESET]!;
  let editing: { id: string; name: string } | undefined;
  let at: readonly [row: number, block: number] = [0, 0];
  let tab: LaneName = "pitch";
  let looping = false;
  /** What it plays as it is now, worked out once for each change. */
  let played: Played | undefined;
  const now = (): Played => (played ??= stepsOf(sequence, phases, sound!.part, hooks.period()));
  const current = (): Block => sequence.rows[at[0]]![at[1]]!;

  // ---- Undo ------------------------------------------------------------------

  interface Before { readonly sequence: Sequence; readonly at: readonly [number, number]; readonly phases: Phases }
  let past: Before[] = [];
  let future: Before[] = [];
  const before = (): Before => ({ sequence, at, phases });
  const keepStep = (step: Before) => {
    past.push(step);
    if (past.length > MOST_UNDO) past.shift();
    future = [];
  };
  const setPhases = (next: Phases) => {
    if (next === phases) return;
    phases = next;
    hooks.phases(sound!.id, next);
  };
  const go = (from: Before[], to: Before[]) => {
    const step = from.pop();
    if (step === undefined) return;
    to.push(before());
    ({ sequence, at } = step);
    setPhases(step.phases);
    draw();
    if (run !== undefined) hear();
  };
  $<HTMLButtonElement>(".undo").addEventListener("click", () => go(past, future));
  $<HTMLButtonElement>(".redo").addEventListener("click", () => go(future, past));
  /** One change, one step back: drawn, and heard from the block it was made in. */
  const edit = (next: Sequence, where = at) => {
    keepStep(before());
    sequence = next;
    at = where;
    draw();
    hear();
  };
  const editBlock = (change: (b: Block) => Block) => edit(withBlock(sequence, at[0], at[1], change));

  // ---- Playing ---------------------------------------------------------------

  let run: { ctx: AudioContext; out: GainNode; played: Played; start: number; next: number; timer: number } | undefined;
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
      const step = run.played.steps[run.next];
      if (step === undefined) {
        if (looping && run.played.steps.length > 0) {
          const again: number = run.start + loopLength(run.played, hooks.period());
          if (again > time + AHEAD) return;
          // Round again, as it is now: the tempo may have changed.
          played = undefined;
          run = { ...run, start: again, next: 0, played: now() };
          continue;
        }
        if (time > run.start + run.played.end + 0.1) halt();
        return;
      }
      if (run.start + step.at > time + AHEAD) return;
      playStep(run.ctx, run.out, source!, step, Math.max(time + 0.002, run.start + step.at));
      run.next++;
    }
  };
  /** Play from `from` seconds in. Call inside a touch: iOS starts audio only there. */
  const play = (from = 0) => {
    halt();
    const ctx = hooks.audio();
    const out = ctx.createGain();
    out.connect(masterOf(ctx));
    played = undefined;
    const it = now();
    const next = it.steps.findIndex((step) => step.at >= from - 1e-6);
    run = { ctx, out, played: it, start: ctx.currentTime + 0.05 - from, next: next < 0 ? it.steps.length : next, timer: window.setInterval(pump, LOOK_EVERY) };
    pump();
    showPlay();
  };
  /** After an edit: a loop goes on with it, anything else is heard from the block edited. */
  const hear = () => {
    if (run !== undefined && looping) {
      const into = run.ctx.currentTime + AHEAD - run.start;
      const it = now();
      const next = it.steps.findIndex((step) => step.at > into);
      run = { ...run, played: it, next: next < 0 ? it.steps.length : next };
      return;
    }
    play(now().blocks.find((span) => span.row === at[0] && span.block === at[1])?.start ?? 0);
  };
  const playButton = $<HTMLButtonElement>(".play");
  const showPlay = () => {
    playButton.replaceChildren(icon(run === undefined ? "play" : "stop"));
    playButton.setAttribute("aria-label", run === undefined ? "Play" : "Stop");
    playButton.setAttribute("aria-pressed", String(run !== undefined));
  };
  playButton.addEventListener("click", () => (run === undefined ? play() : halt()));
  const loopButton = $<HTMLButtonElement>(".loop");
  loopButton.addEventListener("click", () => {
    looping = !looping;
    loopButton.setAttribute("aria-pressed", String(looping));
    if (looping && run === undefined) play();
  });
  document.addEventListener("visibilitychange", () => document.hidden && halt());

  // ---- Pictures --------------------------------------------------------------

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
  /** A sequence over time, each step the piece of wave it reads, as high as its pitch, a row under a row. `head` is where it is playing, if it is. */
  const drawSteps = (g: CanvasRenderingContext2D, w: number, h: number, it: Played, head?: number) => {
    const x = (t: number) => (t / it.end) * w;
    const rows = 1 + Math.max(...it.blocks.map((span) => span.row));
    const tall = h / rows;
    const small = h < 50;
    for (let row = 0; row < rows; row++) {
      const steps = it.steps.filter((step) => step.row === row);
      const low = Math.min(0, ...steps.map((step) => step.semitones));
      const high = Math.max(0, ...steps.map((step) => step.semitones));
      const room = high > low ? 0.42 : 0;
      const bar = tall * (1 - room);
      for (const step of steps) {
        const a = x(step.at);
        const b = Math.max(a + 1.5, x(step.at + step.lasts));
        const y = (row + 1) * tall - bar / 2 - (high > low ? (step.semitones - low) / (high - low) : 0) * tall * room;
        const on = head === undefined || (head >= step.at && head < step.at + step.lasts);
        g.globalAlpha = step.grain ? 0.3 : on ? 1 : 0.55;
        for (let px = a; px < b - 0.4; px += 2.5) {
          const u = (px - a) / (b - a);
          const reads = step.from + (step.reversed ? 1 - u : u) * step.lasts * step.rate;
          const half = Math.max(0.6, loudest(reads, reads + (2.5 / w) * it.end * step.rate) * step.strength * (bar / 2 - (small ? 1 : 4)));
          g.fillStyle = PHASE_COLOURS[phaseAt(reads, phases)];
          g.fillRect(px, y - half, small ? 1.2 : 1.6, 2 * half);
        }
      }
    }
    g.globalAlpha = 1;
  };
  const waveCanvas = $<HTMLCanvasElement>(".seq-wave canvas");
  const laneCanvas = $<HTMLCanvasElement>(".seq-lane canvas");
  const paneCanvas = $<HTMLCanvasElement>(".seq-pane canvas");
  const headNow = () => (run === undefined ? undefined : run.ctx.currentTime - (run.ctx.outputLatency || 0) - run.start);

  const drawWave = (it: Played, head: number | undefined) => {
    const { g, w, h } = sized(waveCanvas);
    const { start, end } = sound!.part;
    const x = (t: number) => ((t - start) / (end - start)) * w;
    g.globalAlpha = 0.8;
    for (let px = 0; px < w; px += 3) {
      const t = start + (px / w) * (end - start);
      const half = Math.max(0.6, loudest(t, t + (3 / w) * (end - start)) * (h / 2 - 5));
      g.fillStyle = PHASE_COLOURS[phaseAt(t, phases)];
      g.fillRect(px, h / 2 - half, 2, 2 * half);
    }
    g.globalAlpha = 1;
    g.fillStyle = "#fff";
    for (const edge of ["attack", "release"] as const) {
      const px = clamp(x(phases[edge]), 1, w - 1);
      g.fillRect(px - 0.75, 0, 1.5, h);
      g.beginPath();
      g.arc(clamp(px, 6, w - 6), h - 7, 5, 0, 7);
      g.fill();
    }
    if (head !== undefined) {
      g.globalAlpha = 0.8;
      for (const step of it.steps) {
        if (head < step.at || head >= step.at + step.lasts) continue;
        const into = (head - step.at) * step.rate;
        g.fillRect(x(step.reversed ? step.from + step.lasts * step.rate - into : step.from + into) - 0.75, 0, 1.5, h);
      }
      g.globalAlpha = 1;
    }
  };
  const drawLane = (it: Played, head: number | undefined) => {
    const { g, w, h } = sized(laneCanvas);
    g.fillStyle = "#ffffff14";
    for (let beat = 0; beat < it.end; beat += hooks.period()) g.fillRect((beat / it.end) * w, 0, 1, h);
    drawSteps(g, w, h, it, head);
    if (head !== undefined && head >= 0 && head <= it.end) {
      g.fillStyle = "#fff";
      g.fillRect((head / it.end) * w - 1, 0, 2, h);
    }
  };
  const yOf = (name: LaneName, value: number, h: number) => h - 10 - ((value - LANE_KINDS[name].min) / (LANE_KINDS[name].max - LANE_KINDS[name].min)) * (h - 20);
  const valueOf = (name: LaneName, y: number, h: number) => {
    const { min, max } = LANE_KINDS[name];
    return clamp(min + ((h - 10 - y) / (h - 20)) * (max - min), min, max);
  };
  const drawPane = (it: Played, head: number | undefined) => {
    const b = current();
    const its = b.lanes[tab];
    const { min, max } = LANE_KINDS[tab];
    const { g, w, h } = sized(paneCanvas);
    const wide = w - 2 * EDGE;
    const zero = yOf(tab, clamp(0, min, max), h);
    g.fillStyle = "#ffffff18";
    g.fillRect(EDGE, zero - 0.5, wide, 1);
    if (min >= 0 && max > 1) g.fillRect(EDGE, yOf(tab, 1, h), wide, 1);
    const each = wide / b.steps;
    const gap = each > 8 ? 1.5 : each > 4 ? 0.6 : 0;
    const lit = head === undefined ? undefined : [...it.steps].reverse().find((step) => step.row === at[0] && step.block === at[1] && head >= step.at && head < step.at + Math.max(0.05, step.lasts))?.index;
    g.fillStyle = PHASE_COLOURS[b.phase];
    for (let i = 0; i < b.steps; i++) {
      const y = yOf(tab, valueAt(b, tab, i), h);
      g.globalAlpha = i === lit ? 1 : its.varies === "pattern" && i >= its.cells.length ? 0.38 : 0.62;
      g.fillRect(EDGE + i * each + gap, Math.min(y, zero) - 1, Math.max(1, each - 2 * gap), Math.abs(zero - y) + 2);
    }
    g.globalAlpha = 1;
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
  /** The three pictures that move: drawn after a change, and each frame while it plays. */
  const picture = () => {
    if (root.hidden || sound === undefined) return;
    const it = run?.played ?? now();
    const head = headNow();
    drawWave(it, head);
    drawLane(it, head);
    drawPane(it, head);
  };
  let frame = 0;
  const animate = () => {
    if (frame !== 0) return;
    const tick = () => {
      picture();
      frame = run === undefined ? 0 : requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };

  // ---- The controls ----------------------------------------------------------

  /** A row of choices, kept as buttons from one drawing to the next, so focus stays. */
  const choices = <T extends string>(row: HTMLElement, values: readonly T[], face: (value: T) => string, label: (value: T) => string, pick: (value: T) => void) => {
    const buttons = values.map((value) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "radio");
      button.setAttribute("aria-label", label(value));
      button.innerHTML = face(value);
      button.addEventListener("click", () => pick(value));
      return button;
    });
    row.replaceChildren(...buttons);
    return {
      buttons,
      show: (on: T) => buttons.forEach((button, i) => button.setAttribute("aria-checked", String(values[i] === on))),
    };
  };
  const phaseRow = choices(root.querySelector<HTMLElement>(".seq-phases")!, PHASES, (phase) => PHASE_LABELS[phase], (phase) => PHASE_LABELS[phase], (phase) => editBlock((b) => ({ ...b, phase })));
  phaseRow.buttons.forEach((button, i) => button.style.setProperty("--k", PHASE_COLOURS[PHASES[i]!]));
  const tabRow = choices(root.querySelector<HTMLElement>(".seq-tabs")!, LANES, (name) => LANE_KINDS[name].label, (name) => LANE_KINDS[name].label, (name) => {
    tab = name;
    draw();
  });
  const varyRow = choices(root.querySelector<HTMLElement>(".seq-varies")!, VARIES, (kind) => `<svg viewBox="0 0 34 18" aria-hidden="true">${VARY_PATHS[kind]}</svg>`, (kind) => VARY_LABELS[kind], (varies) => editBlock((b) => withLane(b, tab, { varies })));

  const presetRow = $<HTMLElement>(".seq-presets");
  const presetCards = Object.entries(PRESETS).map(([name, preset]) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "seq-card";
    card.append(name);
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    card.append(canvas);
    card.addEventListener("click", () => {
      halt();
      edit(preset, [0, 0]);
    });
    return { card, canvas, preset };
  });
  presetRow.replaceChildren(...presetCards.map(({ card }) => card));
  const drawCards = () => {
    for (const { card, canvas, preset } of presetCards) {
      card.setAttribute("aria-pressed", String(preset === sequence));
      const { g, w, h } = sized(canvas);
      if (w > 0) drawSteps(g, w, h, stepsOf(preset, phases, sound!.part, hooks.period()));
    }
  };

  root.querySelectorAll<HTMLButtonElement>("[data-op]").forEach((button) => button.addEventListener("click", () => {
    const [r, k] = at;
    const row = sequence.rows[r]!;
    const inRow = (blocks: readonly Block[], next: number) => edit({ rows: sequence.rows.map((it, i) => (i === r ? blocks : it)) }, [r, next]);
    if (button.dataset.op === "after") inRow([...row.slice(0, k + 1), block("release", 8, 2), ...row.slice(k + 1)], k + 1);
    else if (button.dataset.op === "under") edit({ rows: [...sequence.rows, [block("attack", 8, 4)]] }, [sequence.rows.length, 0]);
    else if (button.dataset.op === "dice") editBlock((b) => diced(b, Math.random));
    else if (button.dataset.op === "left" || button.dataset.op === "right") {
      const to = k + (button.dataset.op === "left" ? -1 : 1);
      const blocks = [...row];
      [blocks[k], blocks[to]] = [blocks[to]!, blocks[k]!];
      inRow(blocks, to);
    } else if (row.length > 1) inRow(row.filter((_, i) => i !== k), Math.max(0, k - 1));
    else edit({ rows: sequence.rows.filter((_, i) => i !== r) }, [Math.max(0, r - 1), 0]);
  }));
  const allow = (op: string, can: boolean) => ($<HTMLButtonElement>(`[data-op="${op}"]`).disabled = !can);

  const steppers = ([["steps", STEP_CHOICES, (n: number) => `${n} step${n === 1 ? "" : "s"}`], ["beats", BEAT_CHOICES, beatsSaid]] as const).map(([key, list, say]) => {
    const box = $<HTMLElement>(`.stepper[data-key="${key}"]`);
    const [less, more] = box.querySelectorAll("button") as unknown as [HTMLButtonElement, HTMLButtonElement];
    /** The next choice along, whether or not what it is now is one. */
    const next = (by: 1 | -1) => (by > 0 ? list.find((n) => n > current()[key]) : [...list].reverse().find((n) => n < current()[key]));
    for (const [button, by] of [[less, -1], [more, 1]] as const) button.addEventListener("click", () => {
      const to = next(by);
      if (to !== undefined) editBlock((b) => ({ ...b, [key]: to }));
    });
    return () => {
      box.querySelector("span")!.textContent = say(current()[key]);
      less.disabled = next(-1) === undefined;
      more.disabled = next(1) === undefined;
    };
  });

  /** What a variation has to set: a pattern its length, a wave its speeds and depth, chance its depth. */
  const drawVary = () => {
    const box = $<HTMLElement>(".seq-vary");
    const its = current().lanes[tab];
    const showing = `${at.join()} ${tab} ${its.varies}`;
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
            sequence = withBlock(sequence, at[0], at[1], (b) => withLane(b, tab, slides[i]![4](+input.value, b.lanes[tab])));
            played = undefined;
            animate();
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

  /** Everything that shows the sequence, brought up to date. */
  const draw = () => {
    if (sound === undefined) return;
    played = undefined;
    const it = now();
    const b = current();
    root.style.setProperty("--c", PHASE_COLOURS[b.phase]);
    $<HTMLButtonElement>(".undo").disabled = past.length === 0;
    $<HTMLButtonElement>(".redo").disabled = future.length === 0;
    const rows = sequence.rows.length;
    const holder = $<HTMLElement>(".seq-blocks");
    const focused = holder.contains(document.activeElement);
    holder.replaceChildren(...it.blocks.map((span) => {
      const button = document.createElement("button");
      button.type = "button";
      button.style.cssText = `left:${(span.start / it.end) * 100}%;width:${((span.end - span.start) / it.end) * 100}%;top:${(span.row / rows) * 100}%;height:${100 / rows}%`;
      const chosen = span.row === at[0] && span.block === at[1];
      button.setAttribute("aria-pressed", String(chosen));
      button.setAttribute("aria-label", `Block ${span.block + 1}${rows > 1 ? `, row ${span.row + 1}` : ""}: ${PHASE_LABELS[sequence.rows[span.row]![span.block]!.phase]}`);
      button.addEventListener("click", () => {
        at = [span.row, span.block];
        draw();
        if (run === undefined) hear();
      });
      return button;
    }));
    if (focused) holder.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
    const row = sequence.rows[at[0]]!;
    allow("after", row.length < MOST_BLOCKS);
    allow("under", rows < MOST_ROWS);
    allow("left", at[1] > 0);
    allow("right", at[1] < row.length - 1);
    allow("bin", rows > 1 || row.length > 1);
    phaseRow.show(b.phase);
    tabRow.show(tab);
    tabRow.buttons.forEach((button, i) => button.classList.toggle("on", !isAtRest(LANES[i]!, b.lanes[LANES[i]!])));
    varyRow.show(b.lanes[tab].varies);
    for (const show of steppers) show();
    root.querySelectorAll<HTMLElement>("[data-end]").forEach((end) => slider(end, LANE_KINDS[tab].min, LANE_KINDS[tab].max, b.lanes[tab][end.dataset.end as "from" | "to"], said(tab, b.lanes[tab][end.dataset.end as "from" | "to"])));
    drawVary();
    showEdges();
    drawCards();
    animate();
  };
  const slider = (it: HTMLElement, min: number, max: number, value: number, text: string) => {
    it.setAttribute("aria-valuemin", String(min));
    it.setAttribute("aria-valuemax", String(max));
    it.setAttribute("aria-valuenow", value.toFixed(2));
    it.setAttribute("aria-valuetext", text);
  };

  // ---- The phases' edges -------------------------------------------------------

  const wave = $<HTMLElement>(".seq-wave");
  const edges = [...wave.querySelectorAll<HTMLElement>("[data-edge]")];
  const showEdges = () => {
    const { start, end } = sound!.part;
    for (const it of edges) {
      const value = phases[it.dataset.edge as keyof Phases];
      it.style.left = `${((value - start) / (end - start)) * 100}%`;
      slider(it, start, end, value, `${(value - start).toFixed(2)} s`);
    }
  };
  let holding: { pointer: number; edge: keyof Phases; from: Before; off: number } | undefined;
  const timeAt = (x: number) => {
    const box = wave.getBoundingClientRect();
    return sound!.part.start + ((x - box.left) / box.width) * (sound!.part.end - sound!.part.start);
  };
  wave.addEventListener("pointerdown", (event) => {
    if (holding !== undefined || sound === undefined) return;
    const t = timeAt(event.clientX);
    // The nearer edge, wherever on the wave it is taken: by as much as the finger moves, so it does not jump.
    const edge = Math.abs(t - phases.attack) <= Math.abs(t - phases.release) ? "attack" : "release";
    wave.setPointerCapture(event.pointerId);
    holding = { pointer: event.pointerId, edge, from: before(), off: phases[edge] - t };
  });
  wave.addEventListener("pointermove", (event) => {
    if (holding?.pointer !== event.pointerId) return;
    phases = moveEdge(phases, holding.edge, timeAt(event.clientX) + holding.off, sound!.part);
    played = undefined;
    showEdges();
    animate();
  });
  const letGo = (event: PointerEvent) => {
    if (holding?.pointer !== event.pointerId) return;
    const { from } = holding;
    holding = undefined;
    if (from.phases === phases) return;
    keepStep(from);
    hooks.phases(sound!.id, phases);
    draw();
    hear();
  };
  wave.addEventListener("pointerup", letGo);
  wave.addEventListener("pointercancel", letGo);
  const arrow = (event: KeyboardEvent): number => ({ ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 })[event.key] ?? 0;
  for (const it of edges) it.addEventListener("keydown", (event) => {
    const by = arrow(event);
    if (by === 0) return;
    event.preventDefault();
    const edge = it.dataset.edge as keyof Phases;
    const from = before();
    const next = moveEdge(phases, edge, phases[edge] + by * 0.01, sound!.part);
    if (next[edge] === phases[edge]) return;
    keepStep(from);
    setPhases(next);
    draw();
  });

  // ---- The lane drawn by hand ----------------------------------------------------

  const pane = $<HTMLElement>(".seq-pane");
  const told = $<HTMLOutputElement>(".seq-pane output");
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
    sequence = withBlock(sequence, at[0], at[1], (it) => withLane(it, tab, change));
    played = undefined;
    told.hidden = false;
    told.value = said(tab, value);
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

  // ---- Keeping, opening and closing ------------------------------------------------

  const form = $<HTMLFormElement>(".synth-keep");
  const nameInput = $<HTMLInputElement>(".name");
  const loopInput = $<HTMLInputElement>(".keep-loop");
  const add = $<HTMLButtonElement>(".add");
  /** What a new one is called: after its preset, if it is one still. */
  const suggested = () => `${sound!.name} ${(Object.entries(PRESETS).find(([, preset]) => preset === sequence)?.[0] ?? "sequence").toLowerCase()}`.slice(0, 40);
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
        const made = now();
        const buffer = await bakeSequence(it.buffer, made.steps, loop ? loopLength(made, hooks.period()) : made.end, loop);
        const kept = await hooks.keep({ name: nameInput.value.trim() || "sequence", buffer, recipe: { sequence, from: it.id, phases }, played: made, loop, ...(editing === undefined ? {} : { replace: editing.id }) });
        if (kept) close();
      } finally {
        add.disabled = false;
        add.textContent = "Add to Sounds";
      }
    })();
  });

  const close = () => {
    if (root.hidden) return;
    halt();
    form.hidden = true;
    root.hidden = true;
    delete document.body.dataset.synthOpen;
    // Its audio is large: let go.
    sound = undefined;
    source = undefined;
    hooks.closed();
  };
  $<HTMLButtonElement>(".back").addEventListener("click", close);
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!form.hidden) form.hidden = true;
    else close();
  });
  new ResizeObserver(() => {
    if (root.hidden || sound === undefined) return;
    drawCards();
    animate();
  }).observe(root);

  return {
    open(next, from) {
      sound = next;
      source = sourceOf(next.buffer);
      peaks = sumUp(next.buffer);
      phases = next.phases;
      sequence = from?.sequence ?? PRESETS[FIRST_PRESET]!;
      editing = from === undefined ? undefined : { id: from.id, name: from.name };
      looping = from?.loop ?? false;
      loopButton.setAttribute("aria-pressed", String(looping));
      at = [0, 0];
      past = [];
      future = [];
      $<HTMLElement>(".synth-title").replaceChildren(Object.assign(document.createElement("b"), { textContent: from?.name ?? next.name }));
      form.hidden = true;
      root.hidden = false;
      document.body.dataset.synthOpen = "";
      showPlay();
      draw();
      playButton.focus({ preventScroll: true });
    },
    close,
    isOpen: () => !root.hidden,
  };
}
