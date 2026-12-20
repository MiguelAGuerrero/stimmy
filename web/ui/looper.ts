// The looper: in Play mode, a Loop button that captures what the person does
// and plays it back over and over, and a ring per loop (docs/loops-plan.md,
// mockup docs/mockups/loops.html).
//
//   ● Loop      pressed: armed. The first act starts the recording, so a loop
//               never begins with silence; pressed again first: cancelled
//   ■ beat 3    recording: pressed, the loop closes there and plays at once
//   a ring      each loop: a playhead going round, a mark for each act (a
//               tick for a moment, an arc for a hold, a dot for a source
//               started). A tap mutes or unmutes it; held, it offers Mute,
//               ½ and ×2 (halve and double: a wind-up, a wind-down), Fade
//               (off, slow, fast: each pass weaker, until it ends by itself;
//               set again, it is whole again) and Remove. Mute, ½, ×2 and
//               Fade are momentary or latched (./momentary.ts): a tap keeps
//               the change, held it lasts only until the finger lifts
//
// Above them, the tempo bar: the tempo (tapped three times or more, it sets
// the tempo from the gaps), one measure in sixteenths with the current one
// lit, and the grid, auto or off (docs/loops-plan.md, "Alignment").
//
// Loops are timed in beats on one shared clock, moved on with the scene
// (`step`), so pausing pauses them, a tempo change speeds them all, and they
// keep playing in Edit, as the scene does. Acts are timed to the millisecond
// between steps. With the grid on, what a loop records lands on the nearest
// line of the grid its beat chose (eighths, sixteenths or triplets, the
// plainest that fits) and its length on whole beats; a live tap is never
// held back.
// Loops are live only.

import type { Acts, Target } from "../acts.ts";
import { advance, close, CONDITIONS, rateAt, lastActs, type Condition, letGo, levelOf, marksOf, play, record, reshape, resize, rollOf, setDecay, silence, stemsOf, targetKey, startRecording, type Loop, type LoopPlay, type Recording, type TimedAct } from "../sources/loop.ts";
import { momentary, type Undo } from "./momentary.ts";
import { busy, createFx, due, echoOut, hear, passes, pending, ROLL, setRoll } from "../sources/fx.ts";
import { alignAdaptive, bpm, sixteenthOf, SIXTEENTH, BEATS_PER_BAR, tapTempo, TAP_RESET, toleranceAt } from "../sources/tempo.ts";

/** Each grid's colour on a ring's beat dots: eighths plain, sixteenths and triplets told apart. */
const GRID_COLOURS: Readonly<Record<string, string>> = { "1/8": "#8a9aff", "1/16": "#6bdfb0", "1/3": "#ffc46b" };
import { plainName, SHAPE_COLOURS, SHAPE_GLYPHS, wordOf } from "../vocabulary.ts";

/** Milliseconds a ring is held before it offers its menu. */
const HOLD_FOR = 500;
/** How fast a loop can fade: the share of strength each pass loses. Slow ends after about 28 passes, fast after about 8. */
const FADES = [
  { name: "off", decay: 0 },
  { name: "slow", decay: 0.1 },
  { name: "fast", decay: 0.3 },
] as const;
/** A ring's length in beats, as shown: whole, or to a sixteenth. */
const beatsText = (beats: number) => (Number.isInteger(beats) ? String(beats) : beats < 1 ? `${+beats.toFixed(3)}`.replace(/^0/, "") : beats.toFixed(2).replace(/0$/, ""));
/** The colour of a source started (a sound): the clip editor's handle yellow. */
const SOURCE_COLOUR = "#ffd35a";
const SVG = "http://www.w3.org/2000/svg";
const R = 27;

export interface LooperHooks {
  /** A source's name for people: a sound's own name for `sound:<id>`. */
  readonly sourceName?: (source: string) => string;
  /** The sounds that have slices (a beat or more), each with its slices in seconds. */
  readonly sliceable?: () => readonly { readonly id: string; readonly name: string; readonly slices: readonly { readonly start: number; readonly end: number }[] }[];
  /** Seconds a beat: the metronome's period. */
  readonly period: () => number;
  /** Set it, from tap tempo. */
  readonly setPeriod: (period: number) => void;
}

export interface Looper {
  /** Move every loop on by one engine step, doing its acts. */
  step(dt: number): void;
  /** Draw the button and the rings again. Cheap: call every frame. */
  update(): void;
  /** Whether anything is recording or playing, so the page does not rest. */
  active(): boolean;
  /** Play mode ended: a recording in progress is closed, and kept. */
  leave(): void;
}

const seconds = () => performance.now() / 1000;
const point = (f: number, r: number) => {
  const a = f * 2 * Math.PI - Math.PI / 2;
  return [32 + r * Math.cos(a), 32 + r * Math.sin(a)] as const;
};
const arc = (a: number, b: number, r: number) => {
  const [x1, y1] = point(a, r);
  const [x2, y2] = point(Math.min(b, a + 0.999), r);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${b - a > 0.5 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

/** A ring's picture: its track and a mark for each act. The playhead is drawn on top, apart. */
function ringMarks(acts: readonly TimedAct[], length: number, recording: boolean, grids?: ReadonlyMap<number, string>): string {
  let svg = recording
    ? `<circle cx="32" cy="32" r="${R}" stroke="#ff5c6c66" stroke-width="3" fill="#2a0f16"/>`
    : `<circle cx="32" cy="32" r="${R}" stroke="#2e3250" stroke-width="3" fill="#12131c"/>`;
  // A dot at each whole beat, the first brighter: where the loop's beats are.
  if (!recording) {
    for (let beat = 0; beat < length - 1e-6 && beat < 32; beat++) {
      const [x, y] = point(beat / length, R - 8);
      // Coloured by the grid the beat chose; a beat with no tap is plain.
      const grid = grids?.get(beat);
      const chose = grid !== undefined && grid !== "1/8";
      svg += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${chose ? 2.4 : beat === 0 ? 2 : 1.4}" fill="${GRID_COLOURS[grid ?? "1/8"] ?? "#8a9aff"}" opacity="${chose || beat === 0 ? 0.95 : 0.5}"/>`;
    }
  }
  for (const mark of marksOf(acts, length)) {
    if (!("entity" in mark.target)) {
      const [x, y] = point(mark.from, R);
      svg += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="4" fill="${SOURCE_COLOUR}"/>`;
      continue;
    }
    const shape = wordOf(mark.target.input)?.shape ?? "moment";
    const colour = SHAPE_COLOURS[shape];
    if (shape === "span" && mark.to !== undefined && mark.to > mark.from) {
      svg += `<path d="${arc(mark.from, mark.to, R)}" stroke="${colour}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    } else {
      const [x1, y1] = point(mark.from, R - 6);
      const [x2, y2] = point(mark.from, R + 4);
      svg += `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${colour}" stroke-width="2.5" stroke-linecap="round"/>`;
    }
  }
  return svg;
}

export function attachLooper(container: HTMLElement, acts: Acts, hooks: LooperHooks): Looper {
  /** The shared clock, in beats: moved on each step; `wallAt` is the page's time it was last read at. */
  let beats = 0;
  let wallAt = seconds();
  /** Now on the shared clock, to the millisecond between steps. */
  const now = () => beats + (seconds() - wallAt) / hooks.period();
  /** Whether what loops record lands on the adaptive grid. */
  let aligned = true;
  /** Waiting for the first act, or recording; none: neither. */
  let recording: Recording | undefined;
  let unlisten: (() => void) | undefined;
  let count = 0;
  interface Ring { play: LoopPlay; element: HTMLButtonElement; svg: SVGSVGElement; head: SVGCircleElement; trail: SVGPathElement; length: HTMLSpanElement; echoing?: boolean }
  const rings: Ring[] = [];

  const button = document.createElement("button");
  button.type = "button";
  button.className = "loop-button";
  const hint = Object.assign(document.createElement("p"), { className: "loop-hint" });
  hint.innerHTML = "<b>Waiting for you.</b> Recording starts with your first touch.";
  const strip = Object.assign(document.createElement("div"), { className: "loop-strip" });
  const menu = Object.assign(document.createElement("div"), { className: "loop-menu", hidden: true });
  const mute = Object.assign(document.createElement("button"), { type: "button", textContent: "Mute" });
  const remove = Object.assign(document.createElement("button"), { type: "button", textContent: "Remove", className: "remove" });
  const halve = Object.assign(document.createElement("button"), { type: "button", textContent: "½", className: "halve" });
  const double = Object.assign(document.createElement("button"), { type: "button", textContent: "×2", className: "double" });
  const fade = Object.assign(document.createElement("button"), { type: "button", className: "fade" });
  halve.setAttribute("aria-label", "Halve: play its first half, twice as often. Hold for only while held");
  double.setAttribute("aria-label", "Double: play twice as much, half as often. Hold for only while held");
  const echoOutButton = Object.assign(document.createElement("button"), { type: "button", textContent: "Echo out", className: "echo-out" });
  echoOutButton.setAttribute("aria-label", "Echo out: stop it softly, its last beat echoing a beat apart, weaker each time, until it is gone");
  /** The ring's stems: a chip per input or sound it acts on, tapped to mute just that part. */
  const stems = Object.assign(document.createElement("div"), { className: "loop-stems" });
  const trigsButton = Object.assign(document.createElement("button"), { type: "button", textContent: "Trigs", className: "trigs-button" });
  trigsButton.setAttribute("aria-expanded", "false");
  trigsButton.setAttribute("aria-label", "Trigs: choose when each mark plays, pass by pass");
  /** Conditional trigs: the ring drawn large, a mark touched, then when it plays. */
  const trigs = Object.assign(document.createElement("div"), { className: "loop-trigs", hidden: true });
  const trigsRing = document.createElementNS(SVG, "svg");
  trigsRing.setAttribute("viewBox", "0 0 64 64");
  trigsRing.setAttribute("class", "trigs-ring");
  const trigsChips = Object.assign(document.createElement("div"), { className: "trigs-chips" });
  const trigsSay = Object.assign(document.createElement("p"), { className: "trigs-say" });
  trigs.append(trigsRing, Object.assign(document.createElement("div"), { className: "trigs-side" }));
  trigs.lastElementChild!.append(trigsSay, trigsChips);
  menu.append(mute, halve, double, fade, echoOutButton, trigsButton, remove, stems, trigs);
  /** The recording's ring, while recording. */
  const draft = document.createElement("div");
  draft.className = "loop-ring recording";
  draft.setAttribute("aria-hidden", "true");
  strip.append(button, draft);
  // The tempo bar.
  const bar = Object.assign(document.createElement("div"), { className: "tempo-bar" });
  const tempo = Object.assign(document.createElement("button"), { type: "button", className: "tempo-tap" });
  const cells = Object.assign(document.createElement("div"), { className: "tempo-cells" });
  cells.setAttribute("aria-hidden", "true");
  const sixteenths = Array.from({ length: BEATS_PER_BAR / SIXTEENTH }, (_, i) => {
    const cell = document.createElement("span");
    cell.className = i === 0 ? "one" : i % (1 / SIXTEENTH) === 0 ? "beat" : "";
    cells.append(cell);
    return cell;
  });
  const grid = Object.assign(document.createElement("button"), { type: "button", className: "tempo-grid" });
  // FX: a toggle on the tempo bar shows the row of effects, for every loop
  // and for what the person does now (web/sources/fx.ts). Each is momentary
  // or latched (./momentary.ts).
  const fxToggle = Object.assign(document.createElement("button"), { type: "button", className: "fx-toggle", textContent: "FX" });
  fxToggle.setAttribute("aria-pressed", "false");
  fxToggle.setAttribute("aria-label", "Effects: show the row of effects");
  const fxRow = Object.assign(document.createElement("div"), { className: "fx-row", hidden: true });
  const fxButton = (name: string, text: string, label: string) => {
    const it = Object.assign(document.createElement("button"), { type: "button", className: name, textContent: text });
    it.setAttribute("aria-label", `${label}. Tap to keep, hold for only while held`);
    fxRow.append(it);
    return it;
  };
  const rollFx = fxButton("roll", "Roll", "Roll: loops repeat their next quarter beat, and a hold repeats every quarter beat");
  const echoFx = fxButton("echo", "Echo", "Echo: every tap and hold, yours and the loops', comes again half a beat later, weaker each time");
  const halveFx = fxButton("halve", "½", "Halve every loop");
  const doubleFx = fxButton("double", "×2", "Double every loop");
  const fadeFx = fxButton("fade", "Fade", "Fade every loop: off, slow, fast");
  const muteFx = fxButton("mute", "Mute", "Mute every loop");
  const fillFx = fxButton("fill", "Fill", "Fill: marks set to play in a fill play now");
  fillFx.setAttribute("aria-pressed", "false");
  rollFx.setAttribute("aria-pressed", "false");
  echoFx.setAttribute("aria-pressed", "false");
  fxRow.append(Object.assign(document.createElement("span"), { className: "fx-hint", textContent: "tap keeps · hold: only while held" }));
  const slicesFx = fxButton("slices", "Slices", "Slices: a pad for each beat of each sound, playing to the next beat");
  slicesFx.setAttribute("aria-pressed", "false");
  /** Slices: a sound's beats as pads, each playing to the next beat (web/sources/slices.ts). */
  const sliceRow = Object.assign(document.createElement("div"), { className: "slice-row", hidden: true });
  fxRow.append(sliceRow);
  const xyFx = fxButton("xy", "✛ XY", "XY pad: the scene becomes a pad for every loop, across for its speed, up for how fast it fades");
  xyFx.setAttribute("aria-pressed", "false");
  /** Mute groups: every loop's stems, a chip mutes that part in every loop. */
  const fxStems = Object.assign(document.createElement("div"), { className: "loop-stems fx-stems" });
  fxRow.append(fxStems);
  bar.append(tempo, cells, grid, fxToggle);
  container.append(hint, menu, fxRow, bar, strip);
  fxToggle.addEventListener("click", () => {
    fxRow.hidden = !fxRow.hidden;
    fxToggle.setAttribute("aria-pressed", String(!fxRow.hidden));
    fxToggle.setAttribute("aria-label", fxRow.hidden ? "Effects: show the row of effects" : "Effects: hide the row of effects");
    // The XY pad goes with the row that opened it.
    if (fxRow.hidden && !xy.hidden) xyFx.click();
  });
  /** Tap tempo's taps, in the page's seconds. */
  const taps: number[] = [];
  const tapped = () => {
    const t = seconds();
    if (taps.length > 0 && t - taps.at(-1)! > TAP_RESET) taps.length = 0;
    taps.push(t);
    const period = tapTempo(taps);
    if (period !== undefined) {
      // The clock keeps its place: what has passed was at the old tempo.
      beats = now();
      wallAt = t;
      hooks.setPeriod(period);
    }
    showAll();
  };
  tempo.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    tapped();
  });
  tempo.addEventListener("click", (event) => {
    if (event.detail === 0) tapped();
  });
  grid.addEventListener("click", () => {
    aligned = !aligned;
    showAll();
  });

  const stopRecording = () => {
    unlisten?.();
    unlisten = undefined;
    recording = undefined;
  };
  const closeNow = (at: number) => {
    if (recording === undefined) return;
    const tolerance = toleranceAt(hooks.period());
    const loop = close(recording, at, aligned ? { place: (times, votes) => alignAdaptive(times, votes, tolerance), beat: 1 } : undefined);
    stopRecording();
    if (loop !== undefined) addRing(play(loop, ++count, at));
    show();
  };
  const arm = () => {
    // The clock may have rested with the page: it carries on from here.
    wallAt = seconds();
    recording = startRecording();
    const kept = recording;
    unlisten = acts.listen((act) => record(kept, act, now()));
    show();
  };
  // Pressed as the finger comes down, so a loop closes on the beat it was meant to.
  const press = (now: number) => {
    menu.hidden = true;
    if (recording === undefined) arm();
    else if (recording.start === undefined) {
      stopRecording();
      show();
    } else closeNow(now);
  };
  button.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    press(now());
  });
  // A key's Enter or Space arrives as a click with no pointer.
  button.addEventListener("click", (event) => {
    if (event.detail === 0) press(now());
  });

  /** The ring the menu is open for. */
  let chosen: Ring | undefined;
  const setMuted = (ring: Ring, muted: boolean) => {
    ring.play.muted = muted;
    if (muted) for (const act of letGo(ring.play)) acts.apply(act);
    show();
  };
  const addRing = (playing: LoopPlay) => {
    const element = document.createElement("button");
    element.type = "button";
    element.className = "loop-ring";
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 64 64");
    const trail = document.createElementNS(SVG, "path");
    trail.setAttribute("stroke", "#ffffff40");
    trail.setAttribute("stroke-width", "3");
    trail.setAttribute("fill", "none");
    const head = document.createElementNS(SVG, "circle");
    head.setAttribute("r", "4.5");
    head.setAttribute("fill", "#fff");
    const length = Object.assign(document.createElement("span"), { className: "loop-length" });
    element.append(svg, length);
    playing.fill = filling;
    const ring: Ring = { play: playing, element, svg, head, trail, length };
    drawRing(ring);
    rings.push(ring);
    strip.append(element);
    // A tap mutes or unmutes; held, the menu. A right click is the menu too.
    let timer: number | undefined;
    let opened = false;
    element.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      opened = false;
      timer = window.setTimeout(() => {
        opened = true;
        openMenu(ring);
      }, HOLD_FOR);
    });
    const cancel = () => window.clearTimeout(timer);
    element.addEventListener("pointerleave", cancel);
    element.addEventListener("pointercancel", cancel);
    element.addEventListener("click", () => {
      cancel();
      if (opened || ring.echoing) return;
      menu.hidden = true;
      setMuted(ring, !ring.play.muted);
    });
    element.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      cancel();
      opened = true;
      openMenu(ring);
    });
  };
  /** A ring's marks and length, drawn again when what it plays changes; its playhead stays on top. */
  const drawRing = (ring: Ring) => {
    const { loop } = ring.play;
    ring.svg.innerHTML = ringMarks(loop.acts, loop.length, false, loop.grids);
    ring.svg.append(ring.trail, ring.head);
    ring.length.textContent = `${beatsText(loop.length)}♩`;
  };
  /** A stem's name and colour: an input's glyph and plain name, or a sound's name. */
  const stemLabel = (target: Target) => {
    if ("entity" in target) {
      const shape = wordOf(target.input)?.shape ?? "moment";
      return { text: `${SHAPE_GLYPHS[shape]} ${plainName(target.input)}`, colour: SHAPE_COLOURS[shape] };
    }
    return { text: `● ${hooks.sourceName?.(target.source) ?? target.source}`, colour: SOURCE_COLOUR };
  };
  /**
   * Chips for the stems of `among` into `into`: tapped, a stem is muted in
   * every one of them that plays it (a mute group when there are several),
   * or played again if all had it muted.
   */
  const showStems = (into: HTMLElement, among: readonly Ring[]) => {
    const targets = new Map<string, Target>();
    for (const ring of among) for (const target of stemsOf(ring.play.loop)) targets.set(targetKey(target), target);
    const look = [...targets.keys()].map((key) => `${key}${among.every((r) => !stemsOf(r.play.loop).some((t) => targetKey(t) === key) || r.play.silenced.has(key)) ? "-" : "+"}`).join("|") + among.length;
    if (into.dataset.look === look) return;
    into.dataset.look = look;
    into.replaceChildren();
    into.hidden = targets.size === 0;
    for (const [key, target] of targets) {
      const having = among.filter((r) => stemsOf(r.play.loop).some((t) => targetKey(t) === key));
      const off = having.every((r) => r.play.silenced.has(key));
      const { text, colour } = stemLabel(target);
      const chip = Object.assign(document.createElement("button"), { type: "button", className: "stem", textContent: text });
      chip.style.setProperty("--stem", colour);
      chip.classList.toggle("off", off);
      chip.setAttribute("aria-pressed", String(!off));
      chip.setAttribute("aria-label", `${text.slice(2)}: ${off ? "muted, tap to play it" : "playing, tap to mute just this part"}${among.length > 1 ? " in every loop" : ""}`);
      chip.addEventListener("click", () => {
        for (const ring of having) for (const act of silence(ring.play, target, !off)) acts.apply(act);
        into.dataset.look = "";
        if (chosen !== undefined) showMenu(chosen);
        showAll();
      });
      into.append(chip);
    }
  };
  /** The mark chosen in Trigs. */
  let trigMark: number | undefined;
  const conditionName = (c: Condition) => CONDITIONS.find((x) => x.condition === c)!.name;
  /** Trigs for `ring`: its starts as dots to touch, the chosen one's conditions as chips. */
  const showTrigs = (ring: Ring) => {
    const { loop, conditions } = ring.play;
    const starts = loop.acts.filter((act) => act.down && act.mark !== undefined);
    const marks = [...new Set(starts.map((act) => act.mark!))];
    if (trigMark === undefined || !marks.includes(trigMark)) trigMark = marks[0];
    let svg = `<circle cx="32" cy="32" r="${R}" stroke="#2e3250" stroke-width="2" fill="#12131c"/>`;
    const seen = new Set<number>();
    for (const act of starts) {
      const mark = act.mark!;
      const [x, y] = point(act.at / loop.length, R);
      const colour = "entity" in act.target ? SHAPE_COLOURS[wordOf(act.target.input)?.shape ?? "moment"] : SOURCE_COLOUR;
      const condition = conditions.get(mark) ?? "always";
      const chosenHere = mark === trigMark;
      svg += `<g data-mark="${mark}" class="trig${chosenHere ? " chosen" : ""}">`;
      svg += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="7" fill="transparent"/>`;
      if (chosenHere) svg += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="5.5" fill="none" stroke="#fff" stroke-width="1"/>`;
      svg += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="3.4" fill="${condition === "always" ? colour : "#12131c"}" stroke="${colour}" stroke-width="1.4"${condition === "always" ? "" : ` stroke-dasharray="1.6 1"`}/>`;
      if (condition !== "always" && !seen.has(mark)) {
        const [lx, ly] = point(act.at / loop.length, R - 13);
        svg += `<text x="${lx.toFixed(2)}" y="${(ly + 1.2).toFixed(2)}" font-size="3.4" fill="#c8ccff" text-anchor="middle">${conditionName(condition)}</text>`;
      }
      seen.add(mark);
      svg += `</g>`;
    }
    svg += `<text x="32" y="33.5" font-size="4" fill="#8a8ea8" text-anchor="middle">pass ${(ring.play.count % 4) + 1} of 4</text>`;
    trigsRing.innerHTML = svg;
    const chosenCondition = trigMark === undefined ? undefined : (conditions.get(trigMark) ?? "always");
    trigsSay.textContent = trigMark === undefined ? "No marks to set." : "Touch a mark, then when it plays:";
    if (trigsChips.dataset.look !== `${trigMark} ${chosenCondition}`) {
      trigsChips.dataset.look = `${trigMark} ${chosenCondition}`;
      trigsChips.replaceChildren(
        ...CONDITIONS.map(({ condition, name }) => {
          const chip = Object.assign(document.createElement("button"), { type: "button", className: "trig-chip", textContent: name });
          chip.disabled = trigMark === undefined;
          chip.setAttribute("aria-pressed", String(condition === chosenCondition));
          chip.addEventListener("click", () => {
            if (trigMark === undefined) return;
            if (condition === "always") ring.play.conditions.delete(trigMark);
            else ring.play.conditions.set(trigMark, condition);
            showTrigs(ring);
          });
          return chip;
        }),
      );
    }
  };
  trigsRing.addEventListener("click", (event) => {
    const mark = (event.target as Element).closest?.("[data-mark]")?.getAttribute("data-mark");
    if (mark == null || chosen === undefined) return;
    trigMark = Number(mark);
    showTrigs(chosen);
  });
  trigsButton.addEventListener("click", () => {
    trigs.hidden = !trigs.hidden;
    trigsButton.setAttribute("aria-expanded", String(!trigs.hidden));
    if (chosen !== undefined && !trigs.hidden) showTrigs(chosen);
  });
  /** The menu's buttons as the ring now is: what it can still do, and its fade. */
  const showMenu = (ring: Ring) => {
    showStems(stems, [ring]);
    mute.textContent = ring.play.muted ? "Unmute" : "Mute";
    halve.disabled = resize(ring.play.loop, 0.5) === undefined;
    double.disabled = resize(ring.play.loop, 2) === undefined;
    const current = FADES.find((f) => Math.abs(f.decay - ring.play.decay) < 1e-9) ?? FADES[0];
    fade.textContent = `Fade ${current.name}`;
    fade.setAttribute("aria-label", `Fade ${current.name}: tap for ${FADES[(FADES.indexOf(current) + 1) % FADES.length]!.name}. A fading loop is weaker each pass and ends by itself. Hold for only while held`);
  };
  /** Play `loop` on a ring in step with the clock; what it held is let go. */
  const reshapeRing = (ring: Ring, loop: Loop) => {
    for (const act of reshape(ring.play, loop, now())) acts.apply(act);
    drawRing(ring);
    if (chosen === ring) showMenu(ring);
    show();
  };
  // Each effect is momentary or latched (web/ui/momentary.ts): a tap keeps
  // it; held, it lasts until the finger lifts, and the ring is as it was.
  // Each returns how to undo itself, on the ring it was applied to.
  const alive = (ring: Ring) => rings.includes(ring);
  /** Halve or double the chosen ring's loop. */
  const resizeChosen = (factor: number): Undo | undefined => {
    const ring = chosen;
    const loop = ring && resize(ring.play.loop, factor);
    if (ring === undefined || loop === undefined) return undefined;
    const before = ring.play.loop;
    reshapeRing(ring, loop);
    return () => alive(ring) && reshapeRing(ring, before);
  };
  momentary(halve, () => resizeChosen(0.5));
  momentary(double, () => resizeChosen(2));
  momentary(fade, () => {
    const ring = chosen;
    if (ring === undefined) return undefined;
    const { decay, pass } = ring.play;
    const current = FADES.findIndex((f) => Math.abs(f.decay - decay) < 1e-9);
    setDecay(ring.play, FADES[(Math.max(0, current) + 1) % FADES.length]!.decay);
    if (chosen === ring) showMenu(ring);
    show();
    return () => {
      if (!alive(ring)) return;
      ring.play.decay = decay;
      ring.play.pass = pass;
      if (chosen === ring) showMenu(ring);
      show();
    };
  });
  /** Take a ring away: what it holds is let go. */
  const removeRing = (ring: Ring) => {
    for (const act of letGo(ring.play)) acts.apply(act);
    ring.element.remove();
    rings.splice(rings.indexOf(ring), 1);
    rolled.delete(ring);
    xyKept.delete(ring);
    if (chosen === ring) closeMenu();
  };
  const openMenu = (ring: Ring) => {
    if (chosen !== ring) {
      trigs.hidden = true;
      trigsButton.setAttribute("aria-expanded", "false");
      trigMark = undefined;
    }
    chosen = ring;
    showMenu(ring);
    menu.hidden = false;
    const at = ring.element.getBoundingClientRect();
    const inside = container.getBoundingClientRect();
    // Beside the ring, kept within the screen.
    menu.style.left = `${Math.max(0, Math.min(at.left - inside.left - 20, window.innerWidth - inside.left - menu.offsetWidth - 8))}px`;
    menu.style.bottom = `${inside.bottom - at.top + 8}px`;
    for (const r of rings) r.element.classList.toggle("held", r === ring);
  };
  const closeMenu = () => {
    menu.hidden = true;
    chosen = undefined;
    for (const r of rings) r.element.classList.remove("held");
  };
  momentary(mute, () => {
    const ring = chosen;
    if (ring === undefined) return undefined;
    const was = ring.play.muted;
    setMuted(ring, !was);
    if (chosen === ring) showMenu(ring);
    return () => {
      if (!alive(ring)) return;
      setMuted(ring, was);
      if (chosen === ring) showMenu(ring);
    };
  });
  echoOutButton.addEventListener("click", () => {
    const ring = chosen;
    if (ring === undefined) return;
    closeMenu();
    if (!ring.play.muted) echoOut(fx, lastActs(ring.play, 1, now()));
    // It stops now; its echoes carry on, and the ring goes when they are gone.
    setMuted(ring, true);
    ring.echoing = true;
    ring.element.classList.add("echoing");
    ring.element.setAttribute("aria-disabled", "true");
    if (!pending(fx, ring.play.owner)) removeRing(ring);
  });
  remove.addEventListener("click", () => {
    if (chosen !== undefined) removeRing(chosen);
    closeMenu();
    show();
  });
  // A touch anywhere else closes the menu.
  window.addEventListener("pointerdown", (event) => {
    if (!menu.hidden && !menu.contains(event.target as Node) && !(chosen?.element.contains(event.target as Node) ?? false)) closeMenu();
  }, { capture: true });

  // The effects (web/sources/fx.ts): they hear every act, the person's and
  // the loops', and give theirs back on the shared clock.
  const fx = createFx();
  acts.listen((act) => hear(fx, act, now()));
  acts.gate((act) => passes(fx, act));
  /** Rings rolling, with the loop each rolled from, to slip back to. */
  const rolled = new Map<Ring, Loop>();
  const rollOn = () => {
    for (const act of setRoll(fx, ROLL)) acts.apply(act);
    for (const ring of playing()) {
      if (rolled.has(ring)) continue;
      rolled.set(ring, ring.play.loop);
      reshapeRing(ring, rollOf(ring.play, ROLL, now()));
    }
    show();
  };
  const rollOff = () => {
    for (const act of setRoll(fx, undefined)) acts.apply(act);
    for (const [ring, loop] of rolled) if (alive(ring)) reshapeRing(ring, loop);
    rolled.clear();
    show();
  };
  momentary(rollFx, () => {
    if (fx.roll === undefined) {
      rollOn();
      return rollOff;
    }
    rollOff();
    return rollOn;
  });
  momentary(echoFx, () => {
    const was = fx.echo;
    fx.echo = !was;
    show();
    return () => {
      fx.echo = was;
      show();
    };
  });
  /** Do `change` to every loop that can take it; the undo puts each back as it was. */
  /** The rings still playing: not echoing out. */
  const playing = () => rings.filter((ring) => !ring.echoing);
  const everyLoop = (change: (ring: Ring) => Undo | undefined): Undo | undefined => {
    const undos = playing().map(change).filter((undo): undo is Undo => undo !== undefined);
    show();
    if (undos.length === 0) return undefined;
    return () => {
      for (const undo of undos) undo();
      show();
    };
  };
  const resizeEvery = (factor: number) =>
    everyLoop((ring) => {
      // A rolling loop is resized when it slips back: what it rolled from changes.
      const from = rolled.get(ring);
      if (from !== undefined) {
        const loop = resize(from, factor);
        if (loop === undefined) return undefined;
        rolled.set(ring, loop);
        return () => alive(ring) && rolled.has(ring) && rolled.set(ring, from);
      }
      const loop = resize(ring.play.loop, factor);
      if (loop === undefined) return undefined;
      const before = ring.play.loop;
      reshapeRing(ring, loop);
      return () => alive(ring) && reshapeRing(ring, before);
    });
  momentary(halveFx, () => resizeEvery(0.5));
  momentary(doubleFx, () => resizeEvery(2));
  momentary(fadeFx, () => {
    const first = rings[0];
    if (first === undefined) return undefined;
    const current = FADES.findIndex((f) => Math.abs(f.decay - first.play.decay) < 1e-9);
    const next = FADES[(Math.max(0, current) + 1) % FADES.length]!.decay;
    return everyLoop((ring) => {
      const { decay, pass } = ring.play;
      setDecay(ring.play, next);
      return () => {
        if (!alive(ring)) return;
        ring.play.decay = decay;
        ring.play.pass = pass;
      };
    });
  });
  slicesFx.addEventListener("click", () => {
    sliceRow.hidden = !sliceRow.hidden;
    slicesFx.setAttribute("aria-pressed", String(!sliceRow.hidden));
    sliceRow.dataset.look = "";
    showSlices();
  });
  const showSlices = () => {
    if (sliceRow.hidden) return;
    const sounds = hooks.sliceable?.() ?? [];
    const look = sounds.map((sound) => `${sound.id}:${sound.name}:${sound.slices.map((x) => x.start.toFixed(3)).join(",")}`).join("|");
    if (sliceRow.dataset.look === look) return;
    sliceRow.dataset.look = look;
    sliceRow.replaceChildren();
    if (sounds.length === 0) {
      sliceRow.append(Object.assign(document.createElement("p"), { className: "slice-none", textContent: "No sound has beats yet: mark beats on a sound in Edit, and each becomes a slice." }));
      return;
    }
    for (const sound of sounds) {
      const group = Object.assign(document.createElement("div"), { className: "slice-group" });
      group.append(Object.assign(document.createElement("span"), { className: "slice-name", textContent: sound.name }));
      sound.slices.forEach((slice, n) => {
        const pad = Object.assign(document.createElement("button"), { type: "button", className: "slice-pad" });
        pad.innerHTML = `<b>${n + 1}</b><small>${slice.start.toFixed(2)} s</small>`;
        pad.setAttribute("aria-label", `${sound.name}, slice ${n + 1}: from ${slice.start.toFixed(2)} to ${slice.end.toFixed(2)} seconds`);
        const fire = () => acts.apply({ target: { source: `sound:${sound.id}#${n}` }, down: true, owner: "pad" });
        // Played as the finger comes down, as a pad is; a key's click has no press.
        pad.addEventListener("pointerdown", (event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          fire();
        });
        pad.addEventListener("click", (event) => {
          if (event.detail === 0) fire();
        });
        group.append(pad);
      });
      sliceRow.append(group);
    }
  };
  // The XY pad (Kaoss-style): with XY on, the scene is a pad for every loop.
  // Across sets its speed, in steps from half to double; up sets how fast it
  // fades. Lifting puts each loop back as it was, in step with the clock;
  // 🔒 keeps where the finger left them.
  const XY_FADE = 0.3;
  const xy = Object.assign(document.createElement("div"), { className: "xy-pad", hidden: true });
  xy.innerHTML = `<span class="xy-label left">½ speed</span><span class="xy-label right">×2 speed</span><span class="xy-label top">fades fast</span><span class="xy-label bottom">steady</span><span class="xy-readout"></span><i class="xy-puck" hidden></i>`;
  const xyLock = Object.assign(document.createElement("button"), { type: "button", className: "xy-lock", textContent: "🔒 Keep" });
  xyLock.setAttribute("aria-pressed", "false");
  xyLock.setAttribute("aria-label", "Keep: lifting leaves the loops where the pad put them");
  xy.append(xyLock);
  // Beside the looper, in the same layer as the scene: under the controls, over the scene.
  container.before(xy);
  const xyReadout = xy.querySelector<HTMLElement>(".xy-readout")!;
  const xyPuck = xy.querySelector<HTMLElement>(".xy-puck")!;
  let xyKeep = false;
  /** Each loop as it was before the finger came down, to put back on lifting. */
  let xyBefore: Map<Ring, { decay: number; pass: number; rate: number }> | undefined;
  let xyPointer: number | undefined;
  /** Kept: each loop as it was before the pad first moved it, to put back when no longer kept. */
  const xyKept = new Map<Ring, { decay: number; pass: number; rate: number }>();
  const xyText = (rate: number, fade: number) => `speed ×${+rate.toFixed(2)} · fade ${Math.round(fade * 100)}%`;
  const xyShow = () => {
    const first = playing()[0];
    xyReadout.textContent = first === undefined ? "Record a loop: the pad plays with it" : xyText(first.play.rate, first.play.decay);
  };
  const xyAt = (event: PointerEvent) => {
    const box = xy.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    const y = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
    xyPuck.hidden = false;
    xyPuck.style.left = `${x * 100}%`;
    xyPuck.style.top = `${y * 100}%`;
    const rate = rateAt(x);
    // The bottom fifth is steady: no fade.
    const fade = Math.max(0, (0.8 - y) / 0.8) * XY_FADE;
    for (const ring of playing()) {
      ring.play.rate = rate;
      if (Math.abs(ring.play.decay - fade) > 0.005) setDecay(ring.play, fade);
    }
    xyShow();
  };
  xy.addEventListener("pointerdown", (event) => {
    if (event.target !== xy && !(event.target as Element).classList?.contains("xy-label")) return;
    if (xyPointer !== undefined) return;
    xyPointer = event.pointerId;
    xy.setPointerCapture(event.pointerId);
    xyBefore = new Map(playing().map((ring) => [ring, { decay: ring.play.decay, pass: ring.play.pass, rate: ring.play.rate }]));
    xyAt(event);
  });
  xy.addEventListener("pointermove", (event) => {
    if (event.pointerId === xyPointer) xyAt(event);
  });
  const xyLift = (event: PointerEvent) => {
    if (event.pointerId !== xyPointer) return;
    xyPointer = undefined;
    xyPuck.hidden = true;
    if (xyKeep && xyBefore !== undefined) for (const [ring, was] of xyBefore) if (!xyKept.has(ring)) xyKept.set(ring, was);
    if (!xyKeep && xyBefore !== undefined) {
      for (const [ring, was] of xyBefore) {
        if (!alive(ring)) continue;
        ring.play.decay = was.decay;
        ring.play.pass = was.pass;
        ring.play.rate = was.rate;
        // Back in step: where the shared clock says it would be.
        if (was.rate === 1) reshapeRing(ring, ring.play.loop);
      }
    }
    xyBefore = undefined;
    xyShow();
    show();
  };
  xy.addEventListener("pointerup", xyLift);
  xy.addEventListener("pointercancel", xyLift);
  xyLock.addEventListener("click", () => {
    xyKeep = !xyKeep;
    xyLock.setAttribute("aria-pressed", String(xyKeep));
    // No longer kept: each loop as it was before the pad moved it, in step again.
    if (!xyKeep) {
      for (const [ring, was] of xyKept) {
        if (!alive(ring)) continue;
        ring.play.decay = was.decay;
        ring.play.pass = was.pass;
        ring.play.rate = was.rate;
        reshapeRing(ring, ring.play.loop);
      }
      xyKept.clear();
      xyShow();
      show();
    }
  });
  /** The pad ends where the controls begin: all of it can be reached. */
  const xyFit = () => {
    if (!xy.hidden) xy.style.bottom = `${Math.max(0, window.innerHeight - container.getBoundingClientRect().top)}px`;
  };
  new ResizeObserver(xyFit).observe(container);
  window.addEventListener("resize", xyFit);
  xyFx.addEventListener("click", () => {
    xy.hidden = !xy.hidden;
    xyFit();
    xyFx.setAttribute("aria-pressed", String(!xy.hidden));
    xyShow();
  });
  /** A fill held: marks whose trig is "fill" play. Loops made meanwhile join it. */
  let filling = false;
  const setFill = (on: boolean) => {
    filling = on;
    for (const ring of rings) ring.play.fill = on;
    show();
  };
  momentary(fillFx, () => {
    const was = filling;
    setFill(!was);
    return () => setFill(was);
  });
  momentary(muteFx, () => {
    const muting = rings.some((ring) => !ring.play.muted);
    return everyLoop((ring) => {
      const was = ring.play.muted;
      if (was === muting) return undefined;
      setMuted(ring, muting);
      return () => alive(ring) && setMuted(ring, was);
    });
  });
  /** The FX row as things are: what is on, and what there is to act on. */
  let fxDrawn = "";
  const showFx = () => {
    const first = rings[0];
    const fade = first === undefined ? FADES[0] : (FADES.find((f) => Math.abs(f.decay - first.play.decay) < 1e-9) ?? FADES[0]);
    const muted = rings.length > 0 && rings.every((ring) => ring.play.muted);
    const look = `${fx.roll} ${fx.echo} ${filling} ${rings.length} ${fade.name} ${muted} ${rings.map((r) => r.play.loop.length).join()}`;
    showStems(fxStems, playing());
    showSlices();
    if (look === fxDrawn) return;
    fxDrawn = look;
    rollFx.setAttribute("aria-pressed", String(fx.roll !== undefined));
    fillFx.setAttribute("aria-pressed", String(filling));
    echoFx.setAttribute("aria-pressed", String(fx.echo));
    const none = rings.length === 0;
    halveFx.disabled = none || rings.every((ring) => resize(rolled.get(ring) ?? ring.play.loop, 0.5) === undefined);
    doubleFx.disabled = none || rings.every((ring) => resize(rolled.get(ring) ?? ring.play.loop, 2) === undefined);
    fadeFx.disabled = none;
    muteFx.disabled = none;
    fadeFx.textContent = `Fade ${fade.name}`;
    muteFx.textContent = muted ? "Unmute" : "Mute";
    fxToggle.classList.toggle("on", fx.roll !== undefined || fx.echo);
  };

  let drawn = "";
  const show = () => {
    const state = recording === undefined ? "idle" : recording.start === undefined ? "armed" : "recording";
    button.dataset.state = state;
    hint.hidden = state !== "armed";
    draft.hidden = state !== "recording";
    const elapsed = recording?.start === undefined ? 0 : now() - recording.start;
    const label = state === "recording" ? `beat ${Math.floor(elapsed) + 1}` : "Loop";
    const look = `${state} ${label}`;
    if (look !== drawn) {
      drawn = look;
      button.innerHTML = `<i aria-hidden="true">${state === "recording" ? "■" : "●"}</i><span>${label}</span>`;
      button.setAttribute(
        "aria-label",
        state === "idle" ? "Record a loop" : state === "armed" ? "Waiting for your first touch: press to cancel" : "Recording: press to close the loop",
      );
    }
    // Trigs open: its pass counter moves on, drawn when the pass changes.
    if (!trigs.hidden && chosen !== undefined && trigs.dataset.count !== `${chosen.play.count}`) {
      trigs.dataset.count = `${chosen.play.count}`;
      showTrigs(chosen);
    }
    if (recording?.start !== undefined) draft.innerHTML = `<svg viewBox="0 0 64 64">${ringMarks(recording.acts, Math.max(elapsed, 0.001), true)}</svg>`;
    for (const ring of rings) {
      const { position, loop, muted, decay } = ring.play;
      ring.element.classList.toggle("muted", muted);
      // A fading loop fades on screen as it does in the scene.
      const level = levelOf(ring.play);
      ring.element.style.setProperty("--level", level.toFixed(3));
      ring.element.classList.toggle("fading", decay > 0);
      ring.element.setAttribute("aria-label", `Loop of ${+loop.length.toFixed(3)} beats${muted ? ", muted" : ""}${decay > 0 ? `, fading, at ${Math.round(level * 100)}%` : ""}: tap to ${muted ? "unmute" : "mute"}, hold for more`);
      const f = position / loop.length;
      const [x, y] = point(f, R);
      ring.head.setAttribute("cx", x.toFixed(2));
      ring.head.setAttribute("cy", y.toFixed(2));
      ring.trail.setAttribute("d", f > 0.01 ? arc(Math.max(0, f - 0.15), f, R) : "");
    }
  };
  /** The tempo bar's last drawing, so it is written only when it changes. */
  let barDrawn = "";
  const showBar = () => {
    const tapping = taps.length > 0 && seconds() - taps.at(-1)! <= TAP_RESET;
    const lit = sixteenthOf(now());
    const tempoNow = Math.round(bpm(hooks.period()));
    const text = `${tempoNow} ${tapping} ${aligned} ${lit}`;
    if (text === barDrawn) return;
    barDrawn = text;
    tempo.innerHTML = `<b>${tempoNow}</b><small>${tapping ? "tap…" : "BPM"}</small>`;
    tempo.classList.toggle("tapping", tapping);
    tempo.setAttribute("aria-label", `Tempo ${tempoNow} beats a minute: tap three times or more to set it`);
    grid.textContent = aligned ? "grid auto" : "grid off";
    grid.classList.toggle("off", !aligned);
    grid.setAttribute("aria-label", aligned ? "Loops land on the grid that fits each beat: eighths, sixteenths or triplets. Tap to turn off" : "Loops keep your timing: tap to land them on a grid");
    sixteenths.forEach((cell, i) => cell.classList.toggle("now", i === lit));
  };
  const showAll = () => {
    show();
    showBar();
    showFx();
  };
  showAll();

  return {
    step(dt) {
      const d = dt / hooks.period();
      beats += d;
      for (const ring of [...rings]) {
        for (const act of advance(ring.play, d)) acts.apply(act);
        // Faded out by its decay: it ends by itself.
        if (ring.play.faded) removeRing(ring);
      }
      for (const act of due(fx, beats)) acts.apply(act);
      for (const ring of [...rings]) if (ring.echoing && !pending(fx, ring.play.owner)) removeRing(ring);
    },
    update() {
      // Steps have caught up with this frame: the clock is read from here.
      wallAt = seconds();
      showAll();
    },
    // Armed counts: the clock must run from the press. A muted loop keeps its time, so it counts too.
    active: () => recording !== undefined || rings.length > 0 || busy(fx),
    leave() {
      closeMenu();
      xy.hidden = true;
      xyFx.setAttribute("aria-pressed", "false");
      if (recording?.start !== undefined) closeNow(now());
      else if (recording !== undefined) stopRecording();
      showAll();
    },
  };
}
