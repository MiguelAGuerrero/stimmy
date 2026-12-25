// The clip editor: a sound's waveform, with a lane per shape of mark under it,
// after a DAW's clip view (docs/interaction-plan.md, slice 3).
//
//   the wave       touch it to play from there; with the Select tool, drag
//                  across it to select a part; with the Hand tool, drag it
//                  sideways to scroll. A handle at each end of the selection
//                  moves it
//   a trimmed sound  shows only the part that plays: the lanes start and end
//                  with it, and nothing scrolls or zooms past it. Trim, with
//                  nothing selected, brings the whole sound back with a
//                  handle at each end of the part, until Done
//   beat lane      touch empty space to add a beat (hit); touch one to choose
//                  it, drag it to move it
//   hold lane      drag across empty space to make a hold (note); drag an
//                  edge to move it, stopping at its neighbour; touch one to choose it
//   level lane     a few points with a curve between each (step 63): touch
//                  empty space to add a point, touch one to choose it, drag
//                  it to move it; touch a segment's diamond to choose its curve;
//                  drag across empty lane to box several points, then drag
//                  one of them to move them all, or delete them or set their
//                  curve together (step 80)
//                  On a phone a lane opens to be looked at: a drag scrolls
//                  it and a tap moves the cursor. Edit makes the touches
//                  above change it, until Done (step 199)
//   the toolbar    a traditional editor's, in groups (step 53): play;
//                  the Select and Hand tools; undo and redo; trim to the
//                  selection and trim silence; the marks' wand, record,
//                  levels and follower; zoom out, in and to fit
//   the selection  its start and end, to type, and who hears the sound
//   a span         many events from one stretch of a lane (ui/fill-editor.ts)
//   the callout    opened by a tap on a mark or point, over it: its times in a line, a field for
//                  the edge worked on; its strength as a chip; a bin
//
// The lanes are one focusable region: ← → move the cursor (Shift: by a
// tenth), H adds a tap, N starts or ends a hold, M adds or takes away a time marker. Enter chooses the mark at
// the cursor; then Tab moves between the marks and the shown levels' points,
// Enter edits the chosen one, Escape lets it go. With nothing chosen, Tab
// leaves, so passing by costs one press. Delete removes, Space plays or
// stops, Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z or Ctrl+Y redoes. The toolbar
// is one Tab stop: ← → move along it, Home and End to its ends.
//
// Trimming keeps the rest, out of sight. Only Delete outside trim (the ⋯ menu)
// cuts the audio for good: the kept part is stored as a WAV, and the marks and
// levels move with it. Undo brings the cut audio back until another sound is chosen.
//
// The wave and the lanes are drawn when they change; the playhead and the
// cursor on a canvas of their own over the visible part, each frame (50.L3).

import { CURVE_NAMES } from "./curve-pictures.ts";
import { inMemory, type SoundRecord } from "../audio/store.ts";
import { monoSamples, peaksOf, type Player } from "../audio/player.ts";
import { wavFile } from "../audio/example.ts";
import { snapTo, toggleMarker } from "../sources/markers.ts";
import { trimDip, type DipPoint } from "../sources/tame.ts";
import { cutSamples, hasEdits, inPart, partOf, setPart, SHORTEST_SOUND, trimLevels, trimMarks, withoutQuiet, type Part } from "../sources/trim.ts";
import { HOP, suggestMarks, volumeCurve } from "../sources/analyse.ts";
import { findHits } from "../sources/hits.ts";
import { checkMarks, isSpan, type Mark, type MomentMark, type SpanMark } from "../sources/clip.ts";
import { ACROSS, addPathPoint, dragAt, drawnPath, movePathPoint, placeAt, removePathPoint, type PathPoint } from "../sources/path.ts";
import { fillsOf, trimFills, whatIsLeft, type Fill } from "../sources/fill.ts";
import { riseLane, withRise } from "../sources/rise.ts";
import { addMoment, addSpan, inOrder, moveEdge, moveMoment, drawStrengths, recordedMarks, removeMark, setMark, strengthThere, unmarked, type Press, type Stroke } from "../sources/marks.ts";
import { addPoint, CURVES, curveOf, ease, followLoudness, laneOf, levelAt, moveGroup, movePoint, rangeOfWord, removePoint, removePoints, segmentValue, setCurve, setCurves, setWobble, withLane, nudgeKnob, wobbleFromCrest, wobbleHandles, wobbleOf, WOBBLE_KNOBS, type Curve, type Detail, type LevelLane, type LevelPoint, type Wobble } from "../sources/levels.ts";
import { PHONE, reveal as revealIn } from "./shell.ts";
import { createFillEditor, type Filled } from "./fill-editor.ts";
import { iconMarkup, isIcon } from "./icons.ts";
import { wordColour, givenBy, wordGlyph, has, markWords, moves, plainName, rises, SHAPE_COLOURS, soundWords, wordOf } from "../vocabulary.ts";

export interface ClipHost {
  buffer(record: SoundRecord): Promise<AudioBuffer>;
  /**
   * Play `record` from `from` seconds; `ended` when it stops by itself. It
   * loops if the sound is set to, unless `loop` says otherwise. It plays the
   * sound's part, or `range` (a selection, heard even outside the part).
   */
  play(record: SoundRecord, from: number, ended?: () => void, loop?: boolean, range?: { start: number; end: number }, rate?: number): Promise<void>;
  stop(record: SoundRecord): void;
  /** Keep the changed record, and show it. `live`: a drag's change, one of many; the last is saved without it. */
  save(record: SoundRecord, live?: boolean): void;
  say(text: string, ...actions: { label: string; act: () => void }[]): void;
  /** The entities a sound can drive: those that read at least one of its words. */
  /** The entities that hear `words`: every one that listens to one of them. A sound is broadcast. */
  heardBy(words: readonly string[]): readonly { name: string; label: string }[];
  /** Seconds a beat lasts, at the project's tempo. */
  period(): number;
}

export interface ClipEditor {
  show(record: SoundRecord | undefined): void;
  /** The shown sound as a drag changes it: only its lanes, drawn again. */
  showLive(record: SoundRecord): void;
  /** Redraw everything. */
  draw(): void;
  /** Redraw the playhead and the cursor only: while a sound plays, each frame. */
  drawHead(): void;
  /** Undo, Redo and the ⋯ menu, for the sound's title bar on a phone. */
  readonly titleTools: HTMLElement;
}

const ZOOMS = [1, 2, 4, 8];
/** A dip with nothing in it is none. */
const nonEmpty = <T>(points: readonly T[]) => (points.length === 0 ? undefined : points);
/** Pixels: a touch this near a mark picks it; a drag must go this far to count. */
const NEAR = 14;
/** How near a level point's dot, or a segment's diamond, a touch must be to pick it up, in px. */
const GRAB = 16;
/** A wobble's picture: a damped sine falling from the top left to the bottom right, drawn from the curve itself. */
const WOBBLE_ICON = (() => {
  const a: LevelPoint = { at: 0, value: 1, curve: "wobble", wobble: { cycles: 3, depth: 0.45, damping: 1.6 } };
  const b: LevelPoint = { at: 1, value: 0 };
  let d = "";
  for (let k = 0; k <= 36; k++) d += `${k === 0 ? "M" : " L"}${(4 + k).toFixed(1)} ${(24 - 20 * Math.min(1.1, Math.max(-0.1, segmentValue(a, b, k / 36)))).toFixed(1)}`;
  return d;
})();
/** The curves, a small picture of each (0 0 44 28). */
const CURVE_ICONS: Record<Curve, string> = {
  linear: "M4 24 L40 4", in: "M4 24 C19 24 40 4 40 4", out: "M4 24 C4 24 25 4 40 4", smooth: "M4 24 C22 24 22 4 40 4", step: "M4 24 L40 24 L40 4", wobble: WOBBLE_ICON, wave: "M4 24 C13 24 13 4 22 4 C31 4 31 24 40 24",
};
/** The follower's detail, a step fewer or more. */
const DETAILS: readonly Detail[] = ["few", "some", "many"];
const EDGE = 12;
/** What Record counts down from before the sound starts. */
const COUNT_IN = 3;
const MOVED = 8;

const seconds = (t: number) => `${t.toFixed(2)} s`;
/** What a sound was before a change, for Undo. */
interface Before {
  readonly marks: readonly Mark[];
  readonly fills: readonly Fill[];
  readonly levels: readonly LevelLane[];
  readonly auto: boolean;
  /** The audio before a trim, for undoing one: kept only while its sound stays chosen. */
  readonly audio?: Pick<SoundRecord, "bytes" | "length" | "peaks">;
  /** The part that played (a trim kept the rest): undone with the step. */
  readonly part?: Part | undefined;
  /** The time markers: undone with the step. */
  readonly markers?: readonly number[] | undefined;
  /** Even out's dip over loud parts: moved by a trim, and put back with its Undo. */
  readonly dip?: readonly DipPoint[] | undefined;
}
/** A part of a sound, in seconds. */
interface Selection {
  readonly start: number;
  readonly end: number;
}

const describe = (mark: Mark) =>
  isSpan(mark) ? `${plainName(mark.word)} ${mark.start.toFixed(2)} to ${mark.end.toFixed(2)} s` : `${plainName(mark.word)} at ${mark.at.toFixed(2)} s`;

export function createClipEditor(container: HTMLElement, player: Player, host: ClipHost): ClipEditor {
  /** A toolbar button's face: an icon by name (ui/icons.ts), or a few characters (Speed's 1×). */
  const face = (icon: string) => (isIcon(icon) ? iconMarkup(icon) : icon);
  /** A toolbar button: an icon, and a label that a phone hides (the tooltip, a long press and the name stay). */
  const tool = (name: string, icon: string, label: string, tip: string, toggle = false) =>
    `<button type="button" class="${name}" title="${tip}" aria-label="${label}"${toggle ? ` aria-pressed="false"` : ""} tabindex="-1"><span class="icon" aria-hidden="true" data-face="${icon}">${face(icon)}</span><span class="label">${label}</span></button>`;
  // The lanes, read from the inputs the scene defines, never by name
  // (docs/signals-plan.md): marks for its first moment and first span, and a
  // drawn lane for each level and direction.
  const WORDS = markWords();
  const { moment: MOMENT, span: SPAN } = WORDS;
  const LEVELS = [...soundWords("level"), ...soundWords("direction")];
  /** The shape a level lane draws: a direction rests in the middle. */
  const shapeOf = (word: string) => wordOf(word)?.shape ?? "level";
  /** The input a level lane follows the sound's loudness onto: the first level. */
  const FOLLOWS = soundWords("level")[0];
  const glyph = (word: string) => `<span style="color:${wordColour(word)}">${wordGlyph(word)}</span>`;
  const labelOf = (word: string) => wordOf(word)?.label ?? word;
  /** What is edited for `word`: marks at a moment, marks with a length, those with a rise or a path in the pane under them, or a line over the whole sound. */
  const laneKind = (word: string) => (rises(word) ? "rise" : moves(word) ? "path" : shapeOf(word));
  // The body is a sheet's scroll area on a phone (ui/shell.ts); the title bar above it stays put.
  container.innerHTML = `
    <div class="clip-body">
    <div class="mark-bar" role="toolbar" aria-label="Sound editor">
      <div role="group" class="transport-tools" aria-label="Transport">
        ${tool("play", "play", "Play", "Play (Space)")}
        ${tool("speed", "1×", "Speed", "Speed")}
        ${tool("loop-toggle", "loop", "Loop", "Loop", true)}
      </div>
      <div role="group" class="wave-tools" aria-label="Tools">
        ${tool("select-tool", "select", "Select", "Select", true)}
        ${tool("hand-tool", "hand", "Hand", "Hand", true)}
      </div>
      <div role="group" class="edit-tools" aria-label="Edit">
        ${tool("undo", "undo", "Undo", "Undo (Ctrl+Z)")}
        ${tool("redo", "redo", "Redo", "Redo (Ctrl+Shift+Z)")}
        ${tool("clear-all", "clear", "Clear all", "Clear all edits")}
      </div>
      <div role="group" class="place-tools" aria-label="Place">
        ${tool("levels-toggle", "level", "Levels", "Levels", true)}
        ${tool("add-point", "add", "Add point", "Add point")}
        ${tool("marker", "flag", "Marker", "Marker (M)")}
        ${tool("snap", "magnet", "Snap", "Snap to markers", true)}
      </div>
      <div role="group" class="zoom-tools" aria-label="Zoom">
        ${tool("out", "zoomOut", "Zoom out", "Zoom out")}
        ${tool("in", "zoomIn", "Zoom in", "Zoom in")}
        ${tool("fit", "fit", "Fit", "Fit")}
      </div>
      <div role="group" class="job-actions" aria-label="Actions">
        ${tool("edit-lane", "edit", "Edit", "Edit", true)}
        ${tool("fill-tool", "run", "Span", "Span", true)}
        ${tool("wand", "wand", "Find taps", "Find taps")}
        ${tool("record", "record", "Record", "Record marks", true)}
        ${tool("trim", "trim", "Trim", "Trim", true)}
        ${tool("trim-silence", "silence", "Silence", "Trim silence")}
        ${tool("clear-lane", "trash", "Clear", "Clear")}
      </div>
    </div>
    <div class="selection-bar">
      <span class="selection-fields" role="group" aria-label="Selection">
        <span class="bar-name" aria-hidden="true">Selection</span>
        <label>Start <input class="sel-start" type="number" inputmode="decimal" step="0.01" min="0" aria-label="Selection start, seconds"></label>
        <label>End <input class="sel-end" type="number" inputmode="decimal" step="0.01" min="0" aria-label="Selection end, seconds"></label>
        <span class="sel-length" aria-live="off"></span>
      </span>
      <span class="drives" aria-live="off"></span>
    </div>
    <div class="chips scroll-x" role="radiogroup" aria-label="What to edit">
      <button type="button" role="radio" aria-checked="true" class="chip wave-chip" data-word="">${iconMarkup("sound")} Wave</button>
      ${soundWords().map((word) => `<button type="button" role="radio" aria-checked="false" class="chip" data-word="${word}" style="--shape:${wordColour(word)}">${glyph(word)} ${labelOf(word)}<em></em></button>`).join("")}
      <button type="button" class="chip more-chip" title="More inputs" aria-label="More inputs">＋</button>
    </div>
    <div class="clip-grid">
      <span class="lane-name wave-name" aria-hidden="true"></span>
      <div class="scroller scroll-x" tabindex="0" role="application" aria-roledescription="clip editor"
        aria-label="Marks. Arrows move the cursor, H adds a tap, N starts or ends a hold, M adds or takes away a time marker. Enter chooses the mark at the cursor; then Tab moves between marks and level points, Enter edits it, Delete removes it, Escape lets it go. Space plays">
        <div class="track">
          <canvas class="wave-lane" aria-hidden="true"></canvas>
          <canvas class="lane moments" aria-hidden="true"></canvas>
          <canvas class="lane spans" aria-hidden="true"></canvas>
          <canvas class="lane strengths" style="grid-row: 4" hidden aria-hidden="true"></canvas>
          <canvas class="lane fills" style="grid-row: 4" hidden aria-hidden="true"></canvas>
          ${LEVELS.map((word, i) => `<canvas class="lane level" data-word="${word}" style="grid-row: ${5 + i}" hidden aria-hidden="true"></canvas>`).join("")}
        </div>
      </div>
      <canvas class="head" aria-hidden="true"></canvas>
      <span class="lane-name moment-name" style="grid-row: 2" aria-hidden="true">${glyph(MOMENT)} ${labelOf(MOMENT)}</span>
      <span class="lane-name span-name" style="grid-row: 3" aria-hidden="true">${glyph(SPAN)} ${labelOf(SPAN)}</span>
      <span class="lane-name strength-name" style="grid-row: 4" hidden aria-hidden="true">strength</span>
      ${LEVELS.map((word, i) => `<span class="lane-name level-name" data-word="${word}" style="grid-row: ${5 + i}" hidden aria-hidden="true">${glyph(word)} ${labelOf(word)}</span>`).join("")}
    </div>
    <div class="path-pane" hidden>
      <canvas aria-hidden="true"></canvas>
      <div class="path-points" role="group" aria-label="The drag's points"></div>
    </div>
    <div class="fill-panel" role="group" aria-label="Span" hidden></div>
    <button type="button" class="record-pad" aria-label="Touch for a tap, hold for a hold" hidden>${glyph(MOMENT)} ${labelOf(MOMENT)}<span class="or"></span>${glyph(SPAN)} ${labelOf(SPAN)}<b class="count" aria-hidden="true"></b></button>
    <div class="detail" hidden></div>
    <ol class="mark-list visually-hidden" aria-label="The marks"></ol>
    <p class="heard-line"></p>
    </div>`;
  const $ = <T extends Element>(selector: string) => container.querySelector<T>(selector)!;
  const scroller = $<HTMLElement>(".scroller");
  const track = $<HTMLElement>(".track");
  const waveCanvas = $<HTMLCanvasElement>(".wave-lane");
  const momentCanvas = $<HTMLCanvasElement>(".moments");
  const spanCanvas = $<HTMLCanvasElement>(".spans");
  const strengthCanvas = $<HTMLCanvasElement>(".strengths");
  const fillCanvas = $<HTMLCanvasElement>(".fills");
  const strengthName = $<HTMLElement>(".strength-name");
  const headCanvas = $<HTMLCanvasElement>(".head");
  const wandButton = $<HTMLButtonElement>(".wand");
  const detail = $<HTMLElement>(".detail");
  const list = $<HTMLOListElement>(".mark-list");
  const undoButton = $<HTMLButtonElement>(".undo");
  const redoButton = $<HTMLButtonElement>(".redo");
  const playButton = $<HTMLButtonElement>(".play");
  const selectButton = $<HTMLButtonElement>(".select-tool");
  const handButton = $<HTMLButtonElement>(".hand-tool");
  const trimButton = $<HTMLButtonElement>(".trim");
  const clearButton = $<HTMLButtonElement>(".clear-all");
  const editButton = $<HTMLButtonElement>(".edit-lane");
  const clearLaneButton = $<HTMLButtonElement>(".clear-lane");
  const silenceButton = $<HTMLButtonElement>(".trim-silence");
  const fitButton = $<HTMLButtonElement>(".fit");
  const selStart = $<HTMLInputElement>(".sel-start");
  const selEnd = $<HTMLInputElement>(".sel-end");
  const selLength = $<HTMLElement>(".sel-length");
  const toolbar = $<HTMLElement>(".mark-bar");
  // On a phone, which job each toolbar button belongs to: the rest are put away (CSS).
  const JOBS: Record<string, string> = {
    play: "wave lanes", speed: "wave lanes", "loop-toggle": "wave lanes", "select-tool": "wave", "hand-tool": "wave", trim: "wave",
    "edit-lane": "lanes", "clear-lane": "lanes", "fill-tool": "lanes", wand: "lanes", record: "lanes", "add-point": "lanes", marker: "wave lanes", snap: "wave lanes", out: "wave lanes", in: "wave lanes", fit: "wave lanes",
  };
  for (const button of toolbar.querySelectorAll<HTMLButtonElement>("button")) button.dataset.for = JOBS[button.classList[0]!] ?? "";
  // On a phone, Undo and Redo stand in the sound's title bar; Trim silence and
  // Clear all behind its ⋯ menu; and Trim in the row of tools, after Select and Hand. A larger screen keeps them in the toolbar. The title bar is the sounds panel's: it places these.
  const titleTools = document.createElement("div");
  titleTools.className = "title-tools";
  titleTools.innerHTML = `<button type="button" class="more" title="More" aria-label="More" aria-haspopup="menu" aria-expanded="false">${iconMarkup("more")}</button>
    <div class="more-menu" role="menu" hidden><button type="button" role="menuitem" class="speed-item">${iconMarkup("ago")}<span>Speed</span><small></small></button><button type="button" role="menuitem" class="marker-item">${iconMarkup("flag")}<span>Marker</span></button><button type="button" role="menuitem" class="snap-item" aria-pressed="false">${iconMarkup("magnet")}<span>Snap</span>${iconMarkup("check")}</button><button type="button" role="menuitem" class="silence-item">${iconMarkup("silence")}<span>Trim silence</span></button><button type="button" role="menuitem" class="cut-rest-item">${iconMarkup("trim")}<span>Delete outside trim</span></button><button type="button" role="menuitem" class="clear-all-item">${iconMarkup("clear")}<span>Clear all edits</span></button></div>`;
  const moreButton = titleTools.querySelector<HTMLButtonElement>(".more")!;
  const moreMenu = titleTools.querySelector<HTMLElement>(".more-menu")!;
  const clearItem = titleTools.querySelector<HTMLButtonElement>(".clear-all-item")!;
  const silenceItem = titleTools.querySelector<HTMLButtonElement>(".silence-item")!;
  // Cut away the rest: the audio outside the trim, for good. Behind ⋯, away
  // from Trim, which keeps the rest.
  const cutItem = titleTools.querySelector<HTMLButtonElement>(".cut-rest-item")!;
  const showMore = (on: boolean) => {
    moreMenu.hidden = !on;
    moreButton.setAttribute("aria-expanded", String(on));
    if (on) {
      // Speed, Marker and Snap are behind ⋯ on a phone, so the row's tools are a thumb wide: each is its tool, pressed from here.
      for (const [item, tool] of toolItems) {
        item.disabled = tool.disabled;
        if (tool.hasAttribute("aria-pressed") && item.hasAttribute("aria-pressed")) item.setAttribute("aria-pressed", tool.getAttribute("aria-pressed")!);
      }
      toolItems[0]![0].querySelector("small")!.textContent = toolItems[0]![1].querySelector(".icon")!.textContent;
      clearItem.disabled = clearButton.disabled;
      cutItem.disabled = record === undefined || recording !== undefined || record.part === undefined;
      silenceItem.disabled = silenceButton.disabled;
      toolItems[0]![0].focus();
    }
  };
  const toolItems = (["speed", "marker", "snap"] as const).map((name) => [titleTools.querySelector<HTMLButtonElement>(`.${name}-item`)!, $<HTMLButtonElement>(`.mark-bar .${name}`)] as const);
  for (const [item, tool] of toolItems) item.addEventListener("click", () => {
    showMore(false);
    tool.click();
  });
  moreButton.addEventListener("click", () => showMore(moreMenu.hidden !== false));
  clearItem.addEventListener("click", () => {
    showMore(false);
    clearButton.click();
  });
  silenceItem.addEventListener("click", () => {
    showMore(false);
    silenceButton.click();
  });
  cutItem.addEventListener("click", () => {
    showMore(false);
    const part = record?.part;
    if (part !== undefined) void trim(part.start, part.end, "Deleted outside trim");
  });
  moreMenu.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    showMore(false);
    moreButton.focus();
  });
  document.addEventListener("pointerdown", (event) => {
    if (moreMenu.hidden === false && !titleTools.contains(event.target as Node)) showMore(false);
  });
  const editTools = $<HTMLElement>(".edit-tools");
  const selectionBar = $<HTMLElement>(".selection-bar");
  const placeEditTools = () => {
    const phoneNow = window.matchMedia(PHONE).matches;
    if (phoneNow) titleTools.prepend(undoButton, redoButton);
    else editTools.prepend(undoButton, redoButton);
    if (phoneNow) handButton.after(trimButton);
    else silenceButton.before(trimButton);
    undoButton.tabIndex = redoButton.tabIndex = phoneNow ? 0 : -1;
    showMore(false);
  };
  window.matchMedia(PHONE).addEventListener("change", placeEditTools);
  placeEditTools();
  // A long press on a tool names it, on a phone, where its words are hidden
  // (a mouse has the tooltip). The click that would follow is let go.
  const tip = document.createElement("div");
  tip.className = "tool-tip";
  tip.hidden = true;
  tip.setAttribute("aria-hidden", "true");
  document.body.append(tip);
  let tipTimer: ReturnType<typeof setTimeout> | undefined;
  let tipFrom: { x: number; y: number } | undefined;
  let tipShown = false;
  const hideTip = () => {
    clearTimeout(tipTimer);
    tipTimer = undefined;
    tipFrom = undefined;
    tip.hidden = true;
  };
  for (const bar of [toolbar, titleTools]) {
    bar.addEventListener("pointerdown", (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>("button");
      if (event.pointerType !== "touch" || button === null) return;
      hideTip();
      tipShown = false;
      tipFrom = { x: event.clientX, y: event.clientY };
      tipTimer = setTimeout(() => {
        const pressed = button.getAttribute("aria-pressed");
        tip.textContent = `${button.getAttribute("aria-label") ?? ""}${pressed === null ? "" : pressed === "true" ? " · on" : " · off"}`;
        tip.hidden = false;
        const box = button.getBoundingClientRect();
        const left = Math.min(Math.max(8, box.left + box.width / 2 - tip.offsetWidth / 2), window.innerWidth - tip.offsetWidth - 8);
        tip.style.transform = `translate(${left}px, ${Math.max(8, box.top - tip.offsetHeight - 8)}px)`;
        tipShown = true;
      }, 450);
    });
    bar.addEventListener("pointermove", (event) => {
      if (tipFrom !== undefined && !tipShown && Math.hypot(event.clientX - tipFrom.x, event.clientY - tipFrom.y) > 10) hideTip();
    });
    for (const end of ["pointerup", "pointercancel", "pointerleave"] as const) bar.addEventListener(end, () => {
      clearTimeout(tipTimer);
      if (tipShown) setTimeout(() => (tip.hidden = true), 900);
    });
    bar.addEventListener("click", (event) => {
      if (!tipShown) return;
      tipShown = false;
      event.stopPropagation();
      event.preventDefault();
    }, true);
    bar.addEventListener("contextmenu", (event) => event.preventDefault());
  }
  /** A toolbar button's icon and label, changed together. */
  const setTool = (button: HTMLButtonElement, icon: string, label: string) => {
    const shown = button.querySelector<HTMLElement>(".icon")!;
    if (shown.dataset.face !== icon) {
      shown.innerHTML = face(icon);
      shown.dataset.face = icon;
    }
    button.querySelector(".label")!.textContent = label;
    button.setAttribute("aria-label", label);
  };
  const recordButton = $<HTMLButtonElement>(".record");
  const pad = $<HTMLButtonElement>(".record-pad");
  /** The finger holding the record pad: another finger's lift does not end its press (46.L5). */
  let padPointer: number | undefined;
  const drives = $<HTMLElement>(".drives");

  let record: SoundRecord | undefined;
  let chosen: number | undefined;
  /**
   * On a phone, the one thing being edited, chosen from the chips over the
   * wave: the wave itself (played, selected, trimmed), with every lane
   * previewed on it, or one lane. "" on a larger screen, where everything shows.
   */
  type Job = "" | "wave" | "lanes";
  const phone = window.matchMedia(PHONE);
  let job: Job = phone.matches ? "wave" : "";
  /** The inputs the moment and span lanes edit: chosen from the chips, the scene's first of each at first. */
  let laneMoment = MOMENT;
  let laneSpan = SPAN;
  /**
   * On a phone, whether touching a lane changes it. Off, as every lane opens,
   * a touch only scrolls or moves the cursor; Edit turns it on, Done off. A
   * larger screen has no such state: its lanes are always edited.
   */
  let editing = false;
  const editable = () => job === "" || editing;
  /** Whether the chosen mark's or point's callout is open: only a tap on it (or a key) opens it, never a drag. */
  let calloutOpen = false;
  /** The input in focus: the chip chosen. */
  let focus = MOMENT;
  /**
   * A chosen point of a level lane, or with `segment` the segment after it
   * (its curve); never at the same time as a chosen mark.
   */
  let chosenPoint: { word: string; index: number; segment?: boolean } | undefined;
  /**
   * Several points of one level lane, chosen by a box. Kept with the lane's
   * points as they were chosen: any other change to them (Undo, a point added)
   * lets them go, as does choosing anything else.
   */
  let many: { word: string; indexes: readonly number[]; points: readonly LevelPoint[] } | undefined;
  /** A box being dragged across a level lane, in its canvas's pixels. */
  let box: { word: string; x0: number; y0: number; x1: number; y1: number } | undefined;
  /**
   * A wobble's handle being dragged on its lane (docs/mockups/lane-controls.html):
   * the crest (cycles and depth) or the tail (damping), with the lane as it was
   * for Undo and the ghost, and where the finger is from the handle.
   */
  let shaping: { id: number; word: string; index: number; handle: "crest" | "tail"; before: Before; x: number; y: number; dy: number; moved: boolean } | undefined;
  /** Pixels a handle is dragged for a step of its knob: all of cycles across about 250 px, all of damping down about 240. */
  const HANDLE_STEP = { cycles: 8, damping: 3 };
  /** A lane just followed, and how closely: its detail offers Few, Some or Many until it is changed. */
  let justFollowed: { word: string; detail: Detail; points: readonly LevelPoint[] } | undefined;
  /** Whether the level lanes show. */
  let levelsShown = false;
  const levelCanvases = [...container.querySelectorAll<HTMLCanvasElement>("canvas.level")];
  const levelsToggle = $<HTMLButtonElement>(".levels-toggle");
  const addPointButton = $<HTMLButtonElement>(".add-point");
  // Shown with the level lanes; the add button also with a beat lane, as "Add tap".
  addPointButton.hidden = true;
  /**
   * The wand works on the lane in focus, from the sound's loudness, and says
   * what it will do there: beats where it hits, holds where it rings, or the
   * level traced (the follower). A direction lane has nothing to find.
   */
  const WAND: Record<string, { label: string } | undefined> = {
    moment: { label: "Find taps" },
    span: { label: "Find holds" },
    level: { label: "Trace loudness" },
    rise: { label: "Trace loudness" },
  };
  const showWand = (word: string) => {
    const it = WAND[laneKind(word)];
    const clear = shapeOf(word) === "moment" ? "Clear taps" : laneKind(word) === "span" ? "Clear holds" : "Clear";
    setTool(clearLaneButton, "trash", clear);
    clearLaneButton.title = clear;
    wandButton.hidden = it === undefined;
    if (it === undefined) return;
    setTool(wandButton, "wand", it.label);
    wandButton.title = it.label;
  };
  const showAdd = (word: string) => {
    const beat = shapeOf(word) === "moment";
    addPointButton.hidden = !beat && (!levelsShown || !LEVELS.includes(word) || (rises(word) && riseIn(record?.marks ?? [], word) < 0));
    setTool(addPointButton, "add", beat ? "Add tap" : "Add point");
    addPointButton.title = beat ? "Add tap (H)" : "Add point";
  };
  /** How many times as wide as what shows of it the sound is drawn. */
  let wide = 1;
  /** Where the keyboard adds marks, in seconds. */
  let cursor = 0;
  /** A hold begun with N, waiting for its end. */
  let opened: number | undefined;
  /** Earlier marks of each sound, for Undo; and those undone, for Redo. */
  const undos = new Map<string, Before[]>();
  const redos = new Map<string, Before[]>();
  /** The selected part of the sound, if any: what Trim keeps and Play plays. */
  let selection: Selection | undefined;
  /** The wave's tool: Select drags out a selection, Hand scrolls. */
  let handTool = false;
  /** Where a play of the selection stops. */
  let playTo: { play: object | undefined; at: number } | undefined;
  /**
   * A recording: what the sound was before it, the presses so far, one held
   * now, the count-in's timer while it counts, whether its sound has started,
   * and the last moment of it heard (for a press still held when the sound is
   * stopped from elsewhere).
   */
  let recording: { before: Before; presses: Press[]; down?: { at: number; by: Press["by"] }; counting?: number; started: boolean; heard: number } | undefined;

  const width = () => track.clientWidth;
  /**
   * Whether the sound is being trimmed: all of it shows, with a handle at each
   * end of what is kept, until Done. Else what a trim left out is out of sight.
   */
  let retrimming = false;
  /** What the lanes span, in the file's seconds: the part that plays, or all of the sound while it is trimmed. */
  const view = (): Part => (retrimming ? { start: 0, end: record!.length } : partOf(record!));
  /** Whether `mark` shows in what the lanes span. */
  const inSight = (mark: Mark) => inPart(mark, view());
  const within = (t: number) => t >= view().start - 1e-6 && t <= view().end + 1e-6;
  /** Whether dragged things snap to the time markers. */
  let snapping = true;
  /** Within this many pixels of a marker, a time dragged lands on it. */
  const SNAP_PX = 12;
  /** `t` on the nearest time marker within reach, with snapping on; else as it is. */
  const snapped = (t: number) => {
    if (!snapping || !record?.markers?.length) return t;
    return snapTo(record.markers.filter(within), t, (SNAP_PX / Math.max(1, width())) * (view().end - view().start));
  };
  /** The time under `clientX`, snapped to a marker within reach. */
  const snapAt = (clientX: number) => snapped(timeAt(clientX));
  const timeAt = (clientX: number) => {
    const rect = track.getBoundingClientRect();
    const { start, end } = view();
    return Math.min(end, Math.max(start, start + ((clientX - rect.left) / rect.width) * (end - start)));
  };
  /** The time at `x` pixels along the lanes, wherever that is. */
  const timeOfX = (x: number) => view().start + (x / width()) * (view().end - view().start);
  const xOf = (t: number) => {
    const { start, end } = view();
    return ((t - start) / (end - start)) * width();
  };

  // ---- Changing the marks ----------------------------------------------

  /** Keep what the sound was, for Undo: 50 steps at most. */
  const push = (before: Before) => {
    const stack = undos.get(record!.id) ?? [];
    stack.push(before);
    if (stack.length > 50) stack.shift();
    undos.set(record!.id, stack);
    redos.delete(record!.id);
    return before;
  };
  /** A drag that changed nothing in the end takes back the Undo step it kept as it began (46.L3). */
  const unpush = (before: Before) => {
    const stack = record && undos.get(record.id);
    if (stack?.at(-1) !== before) return;
    if (JSON.stringify(before.marks) === JSON.stringify(record!.marks) && JSON.stringify(before.fills) === JSON.stringify(record!.fills ?? []) && JSON.stringify(before.levels) === JSON.stringify(record!.levels ?? [])) stack.pop();
  };
  const now_ = (): Before => ({ marks: record!.marks, fills: record!.fills ?? [], levels: record!.levels ?? [], auto: record!.auto, part: record!.part, markers: record!.markers, dip: record!.dip });
  /** Keep `marks` as the sound's, with the old ones kept for Undo. */
  const change = (marks: readonly Mark[] | undefined, auto = false, quiet = false) => {
    if (record === undefined || marks === undefined) return false;
    push(now_());
    if (!quiet) host.say("");
    host.save({ ...record, marks, auto });
    return true;
  };
  /** A change while dragging: the old marks were kept for Undo when the drag began. */
  const drag = (marks: readonly Mark[] | undefined) => {
    if (record === undefined || marks === undefined) return;
    host.save({ ...record, marks, auto: false }, held);
  };
  /** Whether a finger is dragging something: its changes are shown as they come, and saved in full as it lifts. */
  let held = false;
  /** The drag is over: what it left is saved. */
  const settle = () => {
    if (!held) return;
    held = false;
    if (record !== undefined) host.save(record);
  };
  /**
   * A drag's work, once a frame: a screen reports a finger more often than it
   * draws, and only where the finger is now matters.
   */
  let framed: (() => void) | undefined;
  let frame = 0;
  const runFrame = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    const work = framed;
    framed = undefined;
    work?.();
  };
  const onFrame = (work: () => void) => {
    framed = work;
    if (frame === 0) frame = requestAnimationFrame(runFrame);
  };
  /** Go back to `step`, keeping where the sound is now on `other` (Undo's for Redo, Redo's for Undo). */
  const restore = (step: Before, other: Map<string, Before[]>) => {
    const it = record!;
    const stack = other.get(it.id) ?? [];
    stack.push({ ...now_(), ...(step.audio ? { audio: { bytes: it.bytes, length: it.length, peaks: it.peaks } } : {}) });
    other.set(it.id, stack);
    chosen = undefined;
    chosenPoint = undefined;
    const { marks, fills, levels, auto, audio, part, markers, dip } = step;
    if (audio !== undefined) {
      host.stop(it);
      selection = undefined;
    }
    host.save({ ...it, marks, fills, levels, auto, part, markers: markers ?? [], dip, ...(audio ?? {}) });
  };
  const undo = () => {
    const before = record && undos.get(record.id)?.pop();
    if (record === undefined || before === undefined) return;
    restore(before, redos);
    host.say(before.audio ? "Trim undone." : "Undone.");
  };
  const redo = () => {
    const after = record && redos.get(record.id)?.pop();
    if (record === undefined || after === undefined) return;
    restore(after, undos);
    host.say("Redone.");
  };
  /** The status line's Undo, bound to the sound it was said about (46.M3). */
  const undoAction = () => {
    const { id, name } = record!;
    return { label: "Undo", act: () => (record?.id === id ? undo() : host.say(`That Undo was for ${name}: choose it, then press ↶.`)) };
  };
  const remove = (index: number) => {
    const mark = record!.marks[index]!;
    chosen = undefined;
    change(removeMark(record!.marks, index), false, true);
    host.say(`${describe(mark)} removed.`, undoAction());
  };

  undoButton.addEventListener("click", undo);
  redoButton.addEventListener("click", redo);
  wandButton.addEventListener("click", async () => {
    if (record === undefined || recording !== undefined) return;
    const word = focus;
    const shape = shapeOf(word);
    if (shape === "level") return void follow("some", false);
    if (shape !== "moment" && shape !== "span") return;
    const it = record;
    const buffer = await host.buffer(it);
    // Another sound chosen while this one decoded: its marks are not written onto that one (46.L4).
    if (record?.id !== it.id) return;
    // Only the lane in focus is marked: beats leave holds alone, and the other way round.
    const found = suggestMarks(volumeCurve(monoSamples(buffer, it.length), buffer.sampleRate), WORDS, undefined, findHits(monoSamples(buffer, it.length), buffer.sampleRate))
      .filter((mark) => isSpan(mark) === (shape === "span"))
      .map((mark) => ({ ...mark, word }));
    const kind = shape === "span" ? "holds" : "taps";
    if (found.length === 0) return host.say(`No ${kind} found in ${it.name}: it is too quiet or too even.`);
    chosen = undefined;
    // Those there already stay, put in by hand or found and moved: what is missing is added.
    const fresh = unmarked(it.marks, found);
    if (fresh.length === 0) return host.say(`No more ${kind} found in ${it.name}.`);
    change([...it.marks, ...fresh], it.auto, true);
    const shown = fresh.filter(inSight).length;
    host.say(`Found ${shown} ${shown === 1 ? kind.slice(0, -1) : kind} in ${it.name}.`, undoAction());
  });
  /** The sound `wide` times as wide as what shows of it, with the part of it under `from`, in px from the left of what shows, brought to `to`. */
  const zoomWide = (to_: number, from = scroller.clientWidth / 2, to = from) => {
    stopGlide();
    const under = (scroller.scrollLeft + from) / Math.max(1, track.clientWidth);
    wide = Math.max(ZOOMS[0]!, Math.min(ZOOMS.at(-1)!, to_));
    track.style.width = `${wide * 100}%`;
    scroller.scrollLeft = under * track.clientWidth - to;
    $<HTMLButtonElement>(".out").disabled = wide <= ZOOMS[0]!;
    $<HTMLButtonElement>(".in").disabled = wide >= ZOOMS.at(-1)!;
    fitButton.disabled = wide <= ZOOMS[0]!;
    roving();
    draw();
  };
  $<HTMLButtonElement>(".out").addEventListener("click", () => zoomWide([...ZOOMS].reverse().find((it) => it < wide - 0.01) ?? 1));
  $<HTMLButtonElement>(".in").addEventListener("click", () => zoomWide(ZOOMS.find((it) => it > wide + 0.01) ?? wide));
  fitButton.addEventListener("click", () => zoomWide(ZOOMS[0]!));

  // ---- Recording by playing along ----------------------------------------

  const now = () => {
    const at = record && player.playing(record.id)?.position();
    if (at !== undefined && recording !== undefined) recording.heard = at;
    return at ?? recording?.heard ?? 0;
  };
  const press = (by: Press["by"]) => {
    if (recording === undefined || !recording.started || recording.down !== undefined) return;
    if (by === "moment") recording.presses.push({ down: now(), up: now(), by });
    else recording.down = { at: now(), by };
    showTaken();
  };
  const lift = () => {
    if (recording?.down === undefined) return;
    recording.presses.push({ down: recording.down.at, up: now(), by: recording.down.by });
    recording.down = undefined;
    showTaken();
  };
  /** The sound's marks with what the recording has so far, a press still held included; none if nothing was played. */
  const taken = (it: NonNullable<typeof recording>): { marks: readonly Mark[]; played: readonly Mark[] } | undefined => {
    const { peaks, length } = record!;
    const presses = it.down === undefined ? it.presses : [...it.presses, { down: it.down.at, up: it.heard, by: it.down.by }];
    const played = recordedMarks(presses, length, WORDS).map((mark) => ({ ...mark, strength: isSpan(mark) ? strengthThere(peaks, length, mark.start, mark.end) : strengthThere(peaks, length, mark.at) }));
    if (played.length === 0) return undefined;
    // What a trim left out was not played along to: its marks stay.
    const part = partOf(record!);
    const before = it.before.marks;
    return { marks: [...whatIsLeft(before, before.filter((mark) => !inPart(mark, part))), ...played], played };
  };
  /** Show what is played as it is played: a tap as it lands, a hold growing under the finger. */
  const showTaken = () => {
    const marks = recording && record && taken(recording)?.marks;
    if (marks === undefined) return;
    host.save({ ...record!, marks, auto: false }, true);
    showChips();
  };
  /** The sound as it was before a recording that kept nothing, if anything of it showed. */
  const untake = (before: Before) => {
    if (record!.marks !== before.marks) host.save({ ...record!, marks: before.marks, auto: before.auto });
  };
  /** While recording, only the pad and the keys play along: the lanes, the wand, the follower and Undo wait (46.L3). */
  const live = (on: boolean) => {
    wandButton.disabled = !on;
    editButton.disabled = !on;
    if (on) updateUndo();
    else {
      undoButton.disabled = true;
      redoButton.disabled = true;
      trimButton.disabled = true;
      silenceButton.disabled = true;
      clearButton.disabled = true;
      chosen = undefined;
      chosenPoint = undefined;
      fillEditor.choose(undefined);
      showDetail();
    }
  };
  /** End the recording, however its sound stopped, and keep what was played. */
  const finish = () => {
    if (recording === undefined || record === undefined) return;
    const it = recording;
    // Cleared first: stopping the sound below shows the panel again, which must not finish twice.
    recording = undefined;
    padPointer = undefined;
    live(true);
    if (it.down !== undefined) it.heard = player.playing(record.id)?.position() ?? it.heard;
    const took = taken(it);
    setTool(recordButton, "record", "Record");
    recordButton.setAttribute("aria-pressed", "false");
    pad.hidden = true;
    pad.classList.remove("down");
    if (it.counting !== undefined) {
      // Stopped before it began.
      window.clearTimeout(it.counting);
      countIn(undefined);
      host.say("");
      return;
    }
    if (took === undefined) {
      untake(it.before);
      host.say("Nothing was marked; the marks are as they were.");
      return;
    }
    const { marks, played } = took;
    const problems = checkMarks(played, record.length);
    if (problems.length > 0) {
      untake(it.before);
      host.say(`The recording couldn't be kept: ${problems[0]}.`);
      return;
    }
    chosen = undefined;
    // One step for Undo, back to before the recording, however many marks showed on the way.
    push(it.before);
    host.save({ ...record, marks, auto: false });
    const beats = played.filter((m) => !isSpan(m)).length;
    const holds = played.length - beats;
    host.say(`Recorded ${beats} tap${beats === 1 ? "" : "s"} and ${holds} hold${holds === 1 ? "" : "s"}.`, undoAction());
  };
  /** The count-in's number on the pad, or the pad as it is played. */
  const countIn = (n: number | undefined) => {
    pad.classList.toggle("counting", n !== undefined);
    pad.querySelector(".count")!.textContent = n === undefined ? "" : `${n}`;
  };
  recordButton.addEventListener("click", () => {
    if (record === undefined) return;
    if (recording !== undefined) {
      host.stop(record);
      finish();
      return;
    }
    setRetrimming(false);
    // Ready while the touch lasts (iOS starts audio only there), and decoded, so the sound starts as the count ends.
    player.unlock();
    void host.buffer(record).catch(() => undefined);
    if (player.playing(record.id) !== undefined) host.stop(record);
    recording = { before: now_(), presses: [], started: false, heard: 0 };
    live(false);
    setTool(recordButton, "stop", "Stop");
    recordButton.setAttribute("aria-pressed", "true");
    pad.hidden = false;
    const it = recording;
    // Counted at the project's beat, kept slow enough to read and quick enough to wait for.
    const beat = Math.min(1, Math.max(0.5, host.period())) * 1000;
    const count = (n: number) => {
      if (n === 0) return void start(it);
      countIn(n);
      host.say(`${n}`);
      it.counting = window.setTimeout(() => count(n - 1), beat);
    };
    count(COUNT_IN);
    // The lanes take their height now, so the pad does not move under a finger as marks come.
    draw();
    revealIn(pad);
  });
  /** Play the sound to record along with, once its count is over. */
  const start = async (it: NonNullable<typeof recording>) => {
    if (recording !== it || record === undefined) return;
    // The editor was left as it counted: nobody is there to play along.
    if (document.hidden || pad.offsetParent === null) return finish();
    it.counting = undefined;
    countIn(undefined);
    host.say("Recording");
    // Recording along plays it once, looping or not: the marks are of one pass.
    await host.play(record, 0, finish, false, undefined, speed);
    it.started = true;
    // It could not play: nothing to record along with.
    if (recording === it && player.playing(record.id) === undefined) finish();
  };
  pad.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    if (padPointer !== undefined) return;
    padPointer = event.pointerId;
    pad.setPointerCapture(event.pointerId);
    pad.classList.add("down");
    press("pad");
  });
  const padUp = (event: PointerEvent) => {
    if (event.pointerId !== padPointer) return;
    padPointer = undefined;
    pad.classList.remove("down");
    lift();
  };
  pad.addEventListener("pointerup", padUp);
  pad.addEventListener("pointercancel", padUp);

  // ---- Touching the wave and the lanes ----------------------------------

  // ---- The selection, the tools and trimming --------------------------------

  const round = (t: number) => Math.round(t * 100) / 100;
  /** Set the selection, kept inside what shows and at least SHORTEST_SOUND long; the part that plays (all of it, untrimmed) is none. */
  const select = (next: Selection | undefined) => {
    if (next !== undefined && record !== undefined) {
      const seen = view();
      const start = Math.max(seen.start, Math.min(next.start, next.end));
      const end = Math.min(seen.end, Math.max(next.start, next.end));
      const part = partOf(record);
      next = end - start < SHORTEST_SOUND - 1e-9 || (Math.abs(start - part.start) <= 0.005 && Math.abs(end - part.end) <= 0.005) ? undefined : { start, end };
    }
    selection = record === undefined ? undefined : next;
    showSelection();
    updateUndo();
    draw();
  };
  /** The selection's fields: its start and end, or the part's that plays (all of it, untrimmed). */
  const showSelection = () => {
    const part = record === undefined ? { start: 0, end: 0 } : partOf(record);
    // On a phone the times show only while there are edges to move.
    selectionBar.classList.toggle("whole", selection === undefined && !retrimming);
    const [a, b] = selection === undefined ? [part.start, part.end] : [selection.start, selection.end];
    for (const [input, v] of [[selStart, a], [selEnd, b]] as const) {
      input.min = record === undefined ? "0" : view().start.toFixed(2);
      input.max = record === undefined ? "0" : view().end.toFixed(2);
      if (document.activeElement !== input) input.value = v.toFixed(2);
    }
    selLength.textContent = seconds(b - a);
  };
  const typed = (input: HTMLInputElement, edge: "start" | "end") => {
    const v = input.value.trim() === "" ? NaN : Number(input.value);
    if (record === undefined || !Number.isFinite(v)) return showSelection();
    const next = { ...edges(), [edge]: Math.min(view().end, Math.max(view().start, v)) };
    if (next.end - next.start < SHORTEST_SOUND) {
      host.say(`A selection is at least ${SHORTEST_SOUND} s long, with its start before its end.`);
      return showSelection();
    }
    select(next);
    keepInView(next[edge], false);
  };
  selStart.addEventListener("change", () => typed(selStart, "start"));
  selEnd.addEventListener("change", () => typed(selEnd, "end"));

  const setHand = (on: boolean) => {
    handTool = on;
    selectButton.setAttribute("aria-pressed", String(!on));
    handButton.setAttribute("aria-pressed", String(on));
    waveCanvas.classList.toggle("hand", on);
  };
  selectButton.addEventListener("click", () => setHand(false));
  handButton.addEventListener("click", () => setHand(true));
  setHand(false);

  playButton.addEventListener("click", () => {
    if (record === undefined || recording !== undefined) return;
    if (player.playing(record.id)) {
      host.stop(record);
      return;
    }
    // A selection plays as it is, even outside the part (to hear what widening it would bring); else the part, from the cursor within it.
    const part = partOf(record);
    const from = selection?.start ?? (cursor < part.start || cursor >= part.end ? part.start : cursor);
    void host.play(record, from, undefined, undefined, selection, speed).then(() => {
      playTo = selection === undefined || record === undefined ? undefined : { play: player.playing(record.id), at: selection.end };
    });
  });

  /**
   * Narrow (or widen) the part that plays to `start` to `end`: nothing is
   * cut, the rest of the audio and its marks are kept, unheard. One Undo step.
   */
  const narrow = (start: number, end: number, what: string) => {
    if (record === undefined || recording !== undefined) return;
    const set = setPart(record.length, start, end);
    if ("tooShort" in set) {
      host.say(`A sound can't be shorter than ${SHORTEST_SOUND} s.`);
      return;
    }
    push(now_());
    host.stop(record);
    selection = undefined;
    const part = partOf({ length: record.length, part: set.part });
    if (cursor < part.start || cursor > part.end) cursor = part.start;
    host.save({ ...record, part: set.part });
    host.say(
      set.part === undefined
        ? `${what}: all of it plays again.`
        : `${what}: plays ${seconds(part.start)} to ${seconds(part.end)}.`,
      undoAction(),
    );
  };
  /**
   * Keep only `start` to `end` of the sound, for good: the audio is cut and
   * stored as a WAV, the marks and levels move with it, and it plays all of
   * what is left. Undo brings it back while the sound stays chosen.
   */
  const trim = async (start: number, end: number, what: string) => {
    if (record === undefined || recording !== undefined) return;
    const it = record;
    host.stop(it);
    let buffer: AudioBuffer;
    // The audio as it was, copied for Undo before the store replaces its own copy.
    let before: Blob;
    try {
      buffer = await host.buffer(it);
      before = await inMemory(it.bytes);
    } catch {
      host.say(`Couldn't read ${it.name} to trim it.`);
      return;
    }
    if (record?.id !== it.id || record.bytes !== it.bytes) return;
    const rate = buffer.sampleRate;
    const samples = cutSamples(monoSamples(buffer, it.length), rate, start, end);
    const length = samples.length / rate;
    if (length < SHORTEST_SOUND) {
      host.say(`A sound can't be shorter than ${SHORTEST_SOUND} s.`);
      return;
    }
    push({ ...now_(), audio: { bytes: before, length: it.length, peaks: it.peaks } });
    chosen = undefined;
    chosenPoint = undefined;
    selection = undefined;
    cursor = 0;
    host.save({
      ...it,
      bytes: new Blob([wavFile(samples, rate)], { type: "audio/wav" }),
      length,
      peaks: peaksOf(samples),
      ...trimFills(fillsOf(it), trimMarks(it.marks, start, length), start, length),
      levels: trimLevels(it.levels ?? [], start, length),
      dip: it.dip === undefined ? undefined : nonEmpty(trimDip(it.dip, start, length)),
      part: undefined,
    });
    zoomWide(ZOOMS[0]!);
    host.say(`${what}: kept ${seconds(start)} to ${seconds(end)}, now ${seconds(length)} long. Undo lasts until you choose another sound.`, undoAction());
  };
  /**
   * Bring the whole sound back to trim it, or put away what is left out. It
   * opens zoomed to the kept part with room either side, so its handles are apart.
   */
  const setRetrimming = (on: boolean) => {
    if (on === retrimming) return;
    retrimming = on;
    setTool(trimButton, on ? "check" : "trim", on ? "Done" : "Trim");
    trimButton.title = on ? "Done" : "Trim";
    trimButton.setAttribute("aria-pressed", String(on));
    selection = undefined;
    letGo();
    if (record === undefined) return;
    const playing = player.playing(record.id);
    if (!on && playing !== undefined && !within(playing.position())) host.stop(record);
    const part = partOf(record);
    let level = 0;
    while (on && level + 1 < ZOOMS.length && (part.end - part.start) * ZOOMS[level + 1]! <= record.length / 2) level++;
    resetView(level);
    scroller.scrollLeft = (xOf(part.start) + xOf(part.end)) / 2 - scroller.clientWidth / 2;
    showSelection();
    showChips();
    updateUndo();
  };
  /** What the lanes span as they were last laid out: another span starts zoomed out. */
  let spanned = "";
  const resetView = (level = 0) => {
    const { start, end } = view();
    spanned = `${start} ${end}`;
    cursor = Math.min(end, Math.max(start, cursor));
    zoomWide(ZOOMS[level]!);
  };
  // With a part selected, Trim keeps only it. With none, it opens the whole sound to trim; Done keeps what is between the handles.
  trimButton.addEventListener("click", () => {
    if (record === undefined || recording !== undefined) return;
    const kept = selection;
    if (kept === undefined && !retrimming) return setRetrimming(true);
    setRetrimming(false);
    if (kept !== undefined) narrow(kept.start, kept.end, "Trimmed");
  });
  // Clear all: every edit of the sound at once (marks, levels, time markers,
  // the part kept), one Undo step. Its Loop setting stays, and so does what
  // Cut away the rest already deleted: that audio is gone.
  clearButton.addEventListener("click", () => {
    if (record === undefined || recording !== undefined || !hasEdits(record)) return;
    push(now_());
    host.stop(record);
    selection = undefined;
    chosen = undefined;
    chosenPoint = undefined;
    cursor = 0;
    host.save({ ...record, marks: [], fills: [], levels: [], markers: [], part: undefined, auto: false });
    showDetail();
    host.say(`Cleared all edits of ${record.name}: marks, levels, markers and trim.`, undoAction());
    updateUndo();
  });
  /** Whether the lane in focus has anything in it. */
  const laneFilled = () => record !== undefined && (record.marks.some((mark) => mark.word === focus && inSight(mark)) || laneOf(levels(), focus).points.length > 0);
  // Clear, while a lane is edited: every mark that shows in it, or its line; the other lanes, and marks a trim left out, kept; one Undo step.
  clearLaneButton.addEventListener("click", () => {
    if (record === undefined || recording !== undefined || !laneFilled()) return;
    push(now_());
    letGo();
    host.save({ ...record, marks: whatIsLeft(record.marks, record.marks.filter((mark) => mark.word !== focus || !inSight(mark))), levels: withLane(record.levels ?? [], focus, []), auto: false });
    host.say(`${plainName(focus)} cleared.`, undoAction());
    updateUndo();
  });
  /** Nothing chosen, no callout open. */
  const letGo = () => {
    chosen = undefined;
    chosenPoint = undefined;
    many = undefined;
    calloutOpen = false;
    if (fillEditor.chosen() !== undefined) fillEditor.choose(undefined);
    fillEditor.disarm();
    showDetail();
  };
  const setEditing = (on: boolean) => {
    editing = on;
    container.toggleAttribute("data-editing", on);
    editButton.setAttribute("aria-pressed", String(on));
    setTool(editButton, on ? "check" : "edit", on ? "Done" : "Edit");
    editButton.title = on ? "Done" : "Edit";
    letGo();
    draw();
  };
  editButton.addEventListener("click", () => setEditing(!editing));
  silenceButton.addEventListener("click", async () => {
    if (record === undefined || recording !== undefined) return;
    const it = record;
    const buffer = await host.buffer(it);
    if (record?.id !== it.id) return;
    // Within the part that plays: its quiet ends, found in its own samples.
    const part = partOf(it);
    const rate = buffer.sampleRate;
    const samples = monoSamples(buffer, it.length).subarray(Math.round(part.start * rate), Math.round(part.end * rate));
    const kept = withoutQuiet(volumeCurve(samples, rate), part);
    if (typeof kept === "string") {
      host.say(kept === "silent" ? `${it.name} is silent all through: nothing to keep.` : `${it.name} has no silence at either end to trim.`);
      return;
    }
    narrow(kept.start, kept.end, "Trimmed the silence");
  });

  // The toolbar is one Tab stop: arrows move along its buttons (a traditional toolbar's keys).
  const usable = () => [...toolbar.querySelectorAll<HTMLButtonElement>("button")].filter((b) => !b.disabled && !b.hidden);
  let toolAt: HTMLButtonElement | undefined;
  function roving() {
    const all = usable();
    if (toolAt === undefined || !all.includes(toolAt)) toolAt = all[0];
    for (const b of toolbar.querySelectorAll<HTMLButtonElement>("button")) b.tabIndex = b === toolAt ? 0 : -1;
  }
  toolbar.addEventListener("focusin", (event) => {
    if (event.target instanceof HTMLButtonElement) {
      toolAt = event.target;
      roving();
    }
  });
  toolbar.addEventListener("keydown", (event) => {
    const all = usable();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[event.key];
    if (next === undefined || at < 0) return;
    event.preventDefault();
    const target = all[(next + all.length) % all.length]!;
    target.focus();
  });

  // The wave: a touch plays from there. A drag from a handle moves that edge
  // of the selection; elsewhere, with the Select tool it selects, with the
  // Hand tool it scrolls.
  /** The selection's edges, or the part's: where the trim handles are. */
  const edges = () => selection ?? partOf(record!);
  /** Whether the wave selects: always on a larger screen, with the wave in hand on a phone. */
  const trimming = () => job === "" || job === "wave";
  /** Whether the handles show: on a selection, and all through a trim. */
  const handled = () => trimming() && (retrimming || selection !== undefined);
  const HANDLE = 22;
  let waveGesture: { id: number; x: number; t: number; moved: boolean; edge?: "start" | "end"; last?: number; off?: number } | undefined;
  /** A trim handle follows the finger at `clientX`; a handle stops SHORTEST_SOUND short of the other. */
  const dragEdge = (edge: "start" | "end", clientX: number) => {
    const t = Math.round(snapAt(clientX + (waveGesture?.off ?? 0)) * 1000) / 1000;
    const { start, end } = edges();
    select(edge === "start" ? { start: Math.min(t, end - SHORTEST_SOUND), end } : { start, end: Math.max(t, start + SHORTEST_SOUND) });
  };
  /**
   * Scrolling by a drag, with the glide a phone's own lists have: let go
   * while moving, it runs on and slows. Done here, not by the browser, so the
   * lanes, the playhead and the markers over them move as one.
   */
  let pan: { x: number; from: number; last: { x: number; t: number }[] } | undefined;
  let glide = 0;
  const stopGlide = () => {
    cancelAnimationFrame(glide);
    glide = 0;
  };
  const panFrom = (event: PointerEvent) => {
    pan = { x: event.clientX, from: scroller.scrollLeft, last: [{ x: event.clientX, t: event.timeStamp }] };
    // What was open over the lane would be left behind.
    if (calloutOpen) letGo();
  };
  const panTo = (event: PointerEvent) => {
    if (pan === undefined) return;
    pan.last.push({ x: event.clientX, t: event.timeStamp });
    // The speed is of the last tenth of a second.
    while (pan.last.length > 2 && event.timeStamp - pan.last[0]!.t > 100) pan.last.shift();
    scroller.scrollLeft = pan.from - (event.clientX - pan.x);
  };
  const panEnd = (event: PointerEvent) => {
    const it = pan;
    pan = undefined;
    if (it === undefined || event.type !== "pointerup") return;
    const [a, b] = [it.last[0]!, it.last.at(-1)!];
    // Held still before it was let go: it stays.
    if (event.timeStamp - b.t > 60 || b.t <= a.t) return;
    let speed = -(b.x - a.x) / (b.t - a.t);
    let at = scroller.scrollLeft;
    let then = performance.now();
    const run = (now: number) => {
      const dt = Math.min(50, Math.max(0, now - then));
      then = now;
      at += speed * dt;
      speed *= Math.exp(-dt / 325);
      scroller.scrollLeft = at;
      const end = scroller.scrollWidth - scroller.clientWidth;
      glide = Math.abs(speed) > 0.02 && at > 0 && at < end ? requestAnimationFrame(run) : 0;
    };
    glide = requestAnimationFrame(run);
  };
  // Any touch on the lanes stops the glide, as on a list.
  scroller.addEventListener("pointerdown", stopGlide, true);
  /**
   * Two fingers on the lanes zoom the sound about where they are, and move it
   * along with them. What the first had begun is given up, unless it had
   * already moved something: then it is let finish.
   */
  const touches = new Map<number, { readonly on: Element; readonly from: number; x: number }>();
  let pinched: { readonly ids: readonly number[]; readonly apart: number; readonly wide: number; middle: number } | undefined;
  const pinchOf = (ids: readonly number[]) => {
    const left = scroller.getBoundingClientRect().left;
    const [a, b] = ids.map((id) => touches.get(id)!.x - left) as [number, number];
    // Fingers one above the other say little of how wide: never less than a finger apart.
    return { apart: Math.max(24, Math.abs(a - b)), middle: (a + b) / 2 };
  };
  scroller.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" || record === undefined || recording !== undefined || !(event.target instanceof Element)) return;
    touches.set(event.pointerId, { on: event.target, from: event.clientX, x: event.clientX });
    if (touches.size < 2) return;
    // One more than two, or one beside a finger dragging something, does nothing.
    event.stopPropagation();
    event.preventDefault();
    if (touches.size > 2) return;
    const [[id, first]] = [...touches] as [[number, { readonly on: Element; readonly from: number; x: number }]];
    if (Math.abs(first.x - first.from) >= MOVED && pan === undefined) return;
    first.on.dispatchEvent(new PointerEvent("pointercancel", { pointerId: id, bubbles: false }));
    pinched = { ids: [id, event.pointerId], wide, ...pinchOf([id, event.pointerId]) };
    if (calloutOpen) letGo();
  }, true);
  window.addEventListener("pointermove", (event) => {
    const touch = touches.get(event.pointerId);
    if (touch === undefined) return;
    touch.x = event.clientX;
    if (pinched === undefined || !pinched.ids.includes(event.pointerId)) return;
    const { apart, middle } = pinchOf(pinched.ids);
    zoomWide((pinched.wide * apart) / pinched.apart, pinched.middle, middle);
    pinched.middle = middle;
  });
  for (const type of ["pointerup", "pointercancel"] as const) window.addEventListener(type, (event) => {
    if (!touches.delete(event.pointerId)) return;
    if (pinched?.ids.includes(event.pointerId)) pinched = undefined;
  });
  /** Scroll along while a drag is held near either side at `clientX`, faster the nearer; whether it moved. Not toward the side it is being dragged away from. */
  const sideways = (clientX: number, startX = clientX): boolean => {
    const rect = scroller.getBoundingClientRect();
    const into = clientX < rect.left + EDGE_SCROLL ? clientX - (rect.left + EDGE_SCROLL) : clientX > rect.right - EDGE_SCROLL ? clientX - (rect.right - EDGE_SCROLL) : 0;
    const before = scroller.scrollLeft;
    if (into !== 0 && into * (clientX - startX) >= 0) scroller.scrollLeft += Math.max(-1, Math.min(1, into / EDGE_SCROLL)) * 12;
    return scroller.scrollLeft !== before;
  };
  /**
   * Zoomed in, a handle held near either side of the lane scrolls the sound
   * along under it, faster the nearer the side, so it can be taken past what
   * shows. Runs each frame while the finger stays there, still or not.
   */
  const EDGE_SCROLL = 32;
  let edgeScrolling = false;
  const edgeScroll = () => {
    const g = waveGesture;
    if (g?.edge === undefined || g.last === undefined || !g.moved) {
      edgeScrolling = false;
      return;
    }
    if (!sideways(g.last)) {
      edgeScrolling = false;
      return;
    }
    dragEdge(g.edge, g.last);
    requestAnimationFrame(edgeScroll);
  };
  waveCanvas.addEventListener("pointerdown", (event) => {
    if (record === undefined || waveGesture !== undefined || recording !== undefined || event.button !== 0) return;
    event.preventDefault();
    waveCanvas.setPointerCapture(event.pointerId);
    const x = event.clientX - track.getBoundingClientRect().left;
    const { start, end } = edges();
    const [ds, de] = [Math.abs(x - xOf(start)), Math.abs(x - xOf(end))];
    // The nearer handle within reach; the inside one where they meet at a sound's end.
    const edge = !handled() || Math.min(ds, de) > HANDLE ? undefined : ds < de || (ds === de && x > xOf(start)) ? "start" : "end";
    waveGesture = { id: event.pointerId, x: event.clientX, t: timeAt(event.clientX), moved: false, ...(edge ? { edge } : {}) };
  });
  waveCanvas.addEventListener("pointermove", (event) => {
    const g = waveGesture;
    if (g?.id !== event.pointerId || record === undefined) return;
    if (!g.moved && Math.abs(event.clientX - g.x) < MOVED) return;
    const scrolls = g.edge === undefined && (handTool || !trimming());
    if (!g.moved && scrolls) panFrom(event);
    // From where it is as the drag begins: a handle does not jump to the finger.
    if (!g.moved && g.edge !== undefined) g.off = track.getBoundingClientRect().left + xOf(edges()[g.edge]) - event.clientX;
    g.moved = true;
    const t = round(timeAt(event.clientX));
    if (g.edge !== undefined) {
      g.last = event.clientX;
      dragEdge(g.edge, event.clientX);
      if (!edgeScrolling) {
        edgeScrolling = true;
        requestAnimationFrame(edgeScroll);
      }
    } else if (scrolls) panTo(event);
    else select({ start: round(g.t), end: t });
  });
  const waveEnd = (event: PointerEvent) => {
    const g = waveGesture;
    if (g?.id !== event.pointerId || record === undefined) return;
    waveGesture = undefined;
    panEnd(event);
    if (g.moved) {
      if (selection !== undefined) host.say(`Selected ${seconds(selection.start)} to ${seconds(selection.end)}.`);
      return;
    }
    if (event.type !== "pointerup") return;
    // A touch: the cursor goes there and it plays; outside the selection, the selection goes. While trimming, all of the sound can be heard, and the handles stay.
    cursor = g.t;
    if (!retrimming && selection !== undefined && (g.t < selection.start || g.t > selection.end)) select(undefined);
    void host.play(record, cursor, undefined, undefined, retrimming ? view() : undefined, speed);
  };
  waveCanvas.addEventListener("pointerup", waveEnd);
  waveCanvas.addEventListener("pointercancel", waveEnd);

  /** The mark of `shape` under `x` in its lane: the nearest within reach, and which part. */
  const markAt = (clientX: number, span: boolean): { index: number; part: "at" | "start" | "end" | "body" } | undefined => {
    const x = clientX - track.getBoundingClientRect().left;
    let best: { index: number; part: "at" | "start" | "end" | "body"; d: number } | undefined;
    for (const [index, mark] of record!.marks.entries()) {
      // One a span made is moved with it, never on its own.
      if (isSpan(mark) !== span || mark.word !== (span ? laneSpan : laneMoment) || mark.fill !== undefined || !inSight(mark)) continue;
      if (!isSpan(mark)) {
        const d = Math.abs(xOf(mark.at) - x);
        if (d <= NEAR && (best === undefined || d < best.d)) best = { index, part: "at", d };
        continue;
      }
      const [a, b] = [xOf(mark.start), xOf(mark.end)];
      // Edges first, so a short span can still be stretched.
      for (const [part, edge] of [["start", a], ["end", b]] as const) {
        const d = Math.abs(edge - x);
        // An edge a trim left out is not there to take.
        if (within(mark[part]) && d <= EDGE && (best === undefined || d < best.d)) best = { index, part, d };
      }
      if (best === undefined && x > a && x < b) best = { index, part: "body", d: EDGE };
    }
    return best;
  };

  /** A beat of the lane's word at `at`, chosen; one Undo step. Refused, and said, onto another. */
  const addBeat = (at: number) => {
    if (record === undefined) return;
    const marks = addMoment(record.marks, laneMoment, at, record.length, strengthThere(record.peaks, record.length, at));
    if (marks === undefined) {
      host.say(`There is a tap at ${seconds(at)} already.`);
      return;
    }
    chosen = marks.length - 1;
    markEdge = undefined;
    calloutOpen = false;
    change(marks, false, true);
    host.say(`${describe(marks.at(-1)!)} added.`);
  };
  /**
   * A touch on a lane that is not being edited: a drag scrolls it, a tap
   * moves the cursor there (and the sound, if it plays). Nothing is changed,
   * nothing opens.
   */
  const attachView = (canvas: HTMLCanvasElement) => {
    let gesture: { id: number; x: number; y: number; moved: boolean } | undefined;
    canvas.addEventListener("pointerdown", (event) => {
      if (record === undefined || editable() || gesture !== undefined || event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    });
    canvas.addEventListener("pointermove", (event) => {
      if (gesture?.id !== event.pointerId) return;
      if (!gesture.moved) {
        if (Math.abs(event.clientX - gesture.x) < MOVED) return;
        gesture.moved = true;
        panFrom(event);
      }
      panTo(event);
    });
    const end = (event: PointerEvent) => {
      if (gesture?.id !== event.pointerId) return;
      const it = gesture;
      gesture = undefined;
      panEnd(event);
      if (it.moved || event.type !== "pointerup" || record === undefined || recording !== undefined) return;
      cursor = timeAt(event.clientX);
      scroller.focus({ preventScroll: true });
      const playing = player.playing(record.id);
      if (playing !== undefined) void host.play(record, cursor, undefined, undefined, undefined, speed);
      drawHead();
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
  };
  const attachLane = (canvas: HTMLCanvasElement, span: boolean) => {
    attachView(canvas);
    /** `open`: the touched mark's callout was open already; `wasOpen`: some callout was, which a tap elsewhere only closes. */
    let gesture: { id: number; x: number; t: number; found?: ReturnType<typeof markAt>; moved: boolean; off: number; start: readonly Mark[]; open: boolean; wasOpen: boolean; pushed?: Before } | undefined;
    canvas.addEventListener("pointerdown", (event) => {
      if (record === undefined || !editable() || gesture !== undefined || recording !== undefined) return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      scroller.focus({ preventScroll: true });
      const found = markAt(event.clientX, span);
      gesture = { id: event.pointerId, x: event.clientX, t: timeAt(event.clientX), found, moved: false, off: 0, start: record.marks, open: calloutOpen && found !== undefined && found.index === chosen, wasOpen: calloutOpen };
      if (found !== undefined) {
        chosen = found.index;
        chosenPoint = undefined;
        // An edge touched is the one its time is shown for; the body or a beat, the one line.
        markEdge = found.part === "start" || found.part === "end" ? found.part : undefined;
        if (!gesture.open) calloutOpen = false;
        showDetail();
        draw();
      }
    });
    /** What a drag held at `clientX` does to the marks; near a side it scrolls along, so it can go past what shows. */
    const dragTo = (clientX: number) => {
      if (gesture === undefined || record === undefined) return;
      const it = gesture;
      const found = it.found;
      const along = sideways(clientX, it.x);
      const t = snapAt(clientX + it.off);
      if (found === undefined) {
        // A drag across empty space makes a hold, shown as it is drawn.
        const marks = addSpan(it.start, laneSpan, it.t, t, record.length, strengthThere(record.peaks, record.length, it.t, t));
        if (marks !== undefined) {
          chosen = marks.length - 1;
          markEdge = t < it.t ? "start" : "end";
          drag(marks);
        }
      } else if (found.part === "at") drag(moveMoment(record.marks, found.index, t, record.length));
      else if (found.part !== "body") drag(moveEdge(record.marks, found.index, found.part, t, record.length));
      if (along) onFrame(() => dragTo(clientX));
    };
    canvas.addEventListener("pointermove", (event) => {
      if (gesture?.id !== event.pointerId || record === undefined) return;
      const it = gesture;
      const found = it.found;
      const scrolls = found === undefined ? !span : found.part === "body";
      if (!it.moved) {
        if (Math.abs(event.clientX - it.x) < MOVED) return;
        it.moved = true;
        calloutOpen = false;
        showDetail();
        if (scrolls) panFrom(event);
        else {
          held = true;
          if (found !== undefined) {
            // The old marks are kept for Undo once, as the drag begins; and the mark moves from where it is, with no jump to the finger.
            it.pushed = push({ ...now_(), marks: it.start });
            const mark = record.marks[found.index]!;
            it.off = track.getBoundingClientRect().left + xOf(isSpan(mark) ? (found.part === "start" ? mark.start : mark.end) : mark.at) - event.clientX;
          }
        }
      }
      if (scrolls) panTo(event);
      else {
        const { clientX } = event;
        onFrame(() => dragTo(clientX));
      }
    });
    const end = (event: PointerEvent) => {
      if (gesture?.id !== event.pointerId || record === undefined) return;
      if (held) runFrame();
      // A side reached by the last move does not go on scrolling.
      framed = undefined;
      const it = gesture;
      gesture = undefined;
      panEnd(event);
      settle();
      if (it.pushed !== undefined) unpush(it.pushed);
      if (it.found === undefined && span && it.moved && record.marks !== it.start) {
        // The new hold: one Undo takes it away.
        push({ ...now_(), marks: it.start });
        host.say(`${describe(record.marks[chosen!]!)} added.`);
      } else if (!it.moved && it.found !== undefined) {
        // A tap on a mark opens its callout, or closes it.
        calloutOpen = event.type === "pointerup" && !it.open;
        showDetail();
        draw();
      } else if (!it.moved) {
        if (span || it.wasOpen) {
          letGo();
          draw();
        } else if (event.type === "pointerup") {
          // A beat is placed on lift, so a touch that became a scroll adds none.
          addBeat(snapped(it.t));
        }
      }
      updateUndo();
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
  };
  /**
   * Spans, many events from one stretch (ui/fill-editor.ts). It hears a touch
   * on the lanes before they do, and takes those that are its own.
   */
  let filling: Before | undefined;
  const withFilled = ({ marks, fills }: Filled) => ({ ...record!, marks, fills, auto: false });
  const fillEditor = createFillEditor({ grid: $<HTMLElement>(".clip-grid"), scroller, track, moments: momentCanvas, spans: spanCanvas, pane: fillCanvas, panel: $<HTMLElement>(".fill-panel"), button: $<HTMLButtonElement>(".fill-tool"), face: (icon, label) => setTool($<HTMLButtonElement>(".fill-tool"), icon, label) }, {
    record: () => record,
    editable: () => editable() && recording === undefined,
    laneWord: (span) => (span ? laneSpan : laneMoment),
    handMark: (clientX, span) => markAt(clientX, span) !== undefined,
    chosenMark: () => {
      const mark = chosen === undefined ? undefined : record?.marks[chosen];
      return mark !== undefined && isSpan(mark) && !moves(mark.word) ? mark : undefined;
    },
    chose: (fill) => {
      if (fill !== undefined) {
        chosen = undefined;
        chosenPoint = undefined;
        many = undefined;
        calloutOpen = false;
        if (fill.word !== focus) setFocus(fill.word);
      }
      showDetail();
      draw();
    },
    chooseMark: (index) => {
      chosen = index;
      draw();
    },
    cursor: () => cursor,
    period: host.period,
    hits: async () => {
      const it = record!;
      const buffer = await host.buffer(it);
      return suggestMarks(volumeCurve(monoSamples(buffer, it.length), buffer.sampleRate), WORDS, undefined, findHits(monoSamples(buffer, it.length), buffer.sampleRate)).flatMap((mark) => (isSpan(mark) ? [] : [mark.at]));
    },
    commit: (next) => {
      push(now_());
      host.say("");
      host.save(withFilled(next));
      updateUndo();
    },
    begin: () => {
      filling = push(now_());
      held = true;
    },
    live: (next) => host.save(withFilled(next), held),
    end: () => {
      settle();
      if (filling !== undefined) unpush(filling);
      filling = undefined;
      updateUndo();
    },
    say: (text, undoable) => (undoable ? host.say(text, undoAction()) : host.say(text)),
    draw: () => draw(),
    xOf, timeAt, snapped, sideways, onFrame, runFrame, panFrom, panTo, panEnd,
    fitLane: (canvas) => fitLane(canvas),
  });
  attachLane(momentCanvas, false);
  attachLane(spanCanvas, true);

  // ---- The strength pane ----------------------------------------------------

  /** Where a strength sits in its pane, and the strength at a height in it. */
  const STRENGTH_TOP = 12, STRENGTH_FOOT = 8;
  const strengthY = (value: number, h: number) => STRENGTH_TOP + (1 - value) * (h - STRENGTH_TOP - STRENGTH_FOOT);
  attachView(strengthCanvas);
  {
    // A finger draws strengths as velocities are drawn in a piano roll: the one it lands on follows it, and so does each it passes.
    let stroke: { id: number; last: Stroke; pushed: Before } | undefined;
    const placeOf = (event: PointerEvent): Stroke => {
      const rect = strengthCanvas.getBoundingClientRect();
      const value = 1 - (event.clientY - rect.top - STRENGTH_TOP) / (rect.height - STRENGTH_TOP - STRENGTH_FOOT);
      return { at: timeAt(event.clientX), value: Math.min(1, Math.max(0, value)) };
    };
    const go = (to: Stroke) => {
      if (stroke === undefined || record === undefined) return;
      const from = stroke.last;
      stroke.last = to;
      const marks = drawStrengths(record.marks, focus, from, to);
      // The one landed on is not under the finger exactly: it follows until another is passed.
      const passed = marks.findIndex((mark, i) => i !== chosen && mark.strength !== record!.marks[i]!.strength);
      if (passed >= 0) chosen = passed;
      else if (chosen !== undefined) marks[chosen] = { ...marks[chosen]!, strength: Math.round(to.value * 100) / 100 };
      drag(marks);
    };
    strengthCanvas.addEventListener("pointerdown", (event) => {
      if (record === undefined || !editable() || stroke !== undefined || recording !== undefined || event.button !== 0) return;
      event.preventDefault();
      strengthCanvas.setPointerCapture(event.pointerId);
      scroller.focus({ preventScroll: true });
      const found = markAt(event.clientX, shapeOf(focus) === "span");
      // A span's own strengths are its curve: it is chosen, and the curve shows.
      if (found === undefined && fillEditor.pick(event.clientX, focus)) return;
      letGo();
      chosen = found?.index;
      stroke = { id: event.pointerId, last: placeOf(event), pushed: push(now_()) };
      held = true;
      go(stroke.last);
      draw();
    });
    strengthCanvas.addEventListener("pointermove", (event) => {
      if (stroke?.id !== event.pointerId) return;
      const to = placeOf(event);
      onFrame(() => go(to));
    });
    const end = (event: PointerEvent) => {
      if (stroke?.id !== event.pointerId) return;
      runFrame();
      const { pushed } = stroke;
      stroke = undefined;
      settle();
      unpush(pushed);
      updateUndo();
      if (chosen !== undefined && record?.marks[chosen] !== undefined) host.say(`${plainName(focus)}'s strength ${record.marks[chosen]!.strength.toFixed(2)}.`, undoAction());
    };
    strengthCanvas.addEventListener("pointerup", end);
    strengthCanvas.addEventListener("pointercancel", end);
  }
  /** Each mark of the input in view as a stem as tall as it is strong; a hold's reaches as far as it lasts. */
  const drawPane = () => {
    const { g, w, h } = fitLane(strengthCanvas);
    const span = shapeOf(focus) === "span";
    const colour = SHAPE_COLOURS[span ? "span" : "moment"];
    g.fillStyle = "#1d2032";
    for (const v of [0, 0.5, 1]) g.fillRect(0, strengthY(v, h) - 0.5, w, 1);
    // A phone has no lane names: this one is on the pane.
    if (phone.matches) {
      g.fillStyle = "#8a8fa8";
      g.font = "500 11px system-ui, sans-serif";
      g.textAlign = "right";
      g.fillText("strength", scroller.scrollLeft + scroller.clientWidth - 8, h - 14);
      g.textAlign = "left";
    }
    for (const [i, mark] of record!.marks.entries()) {
      if (mark.word !== focus || !inSight(mark)) continue;
      const x = xOf(isSpan(mark) ? mark.start : mark.at);
      const [y, foot] = [strengthY(mark.strength, h), strengthY(0, h)];
      const on = i === chosen;
      g.fillStyle = g.strokeStyle = colour;
      if (isSpan(mark)) {
        const b = xOf(mark.end);
        g.globalAlpha = 0.16;
        g.fillRect(x, y, b - x, foot - y);
        g.globalAlpha = 1;
        g.fillRect(x, y - 1, b - x, 2.5);
      }
      g.fillRect(x - (on ? 2 : 1.25), y, on ? 4 : 2.5, foot - y);
      // Whole at either end of the sound.
      const cx = Math.min(w - 9, Math.max(9, x));
      g.beginPath();
      g.arc(cx, y, on ? 7 : 5.5, 0, 2 * Math.PI);
      if (on) g.fillStyle = "#12131f";
      g.fill();
      if (!on) continue;
      g.lineWidth = 2.5;
      g.stroke();
      g.fillStyle = colour;
      g.font = "600 12px ui-monospace, Menlo, monospace";
      const right = cx > scroller.scrollLeft + scroller.clientWidth - 52;
      g.textAlign = right ? "right" : "left";
      g.fillText(mark.strength.toFixed(2), cx + (right ? -13 : 13), span ? (y < 28 ? y + 16 : y - 8) : Math.min(foot - 2, y + 4));
      g.textAlign = "left";
    }
  };

  // ---- The path pane --------------------------------------------------------

  const pathPane = $<HTMLElement>(".path-pane");
  const pathCanvas = pathPane.querySelector("canvas")!;
  const pathPoints = pathPane.querySelector<HTMLElement>(".path-points")!;
  /** The point of the path chosen, to type or take away. */
  let pathPoint: number | undefined;
  /** The drag whose path shows, and which mark it is: the one in hand of the input in view. */
  const dragInHand = (): { mark: SpanMark; index: number } | undefined => {
    if (record === undefined || job === "wave" || !moves(focus)) return undefined;
    const index = riseIn(record.marks, focus);
    const mark = record.marks[index];
    return mark !== undefined && isSpan(mark) ? { mark, index } : undefined;
  };
  const withPath = (path: readonly PathPoint[]) => {
    const it = dragInHand();
    return it === undefined ? undefined : record!.marks.map((m, i) => (i === it.index ? { ...it.mark, path } : m));
  };
  /** The shape's radius in the pane, whatever the pane's width: the place 1 is at. */
  const pathRadius = () => pathCanvas.clientHeight / 2 - 12;
  const pathXY = (p: { x: number; y: number }): [number, number] => [pathCanvas.clientWidth / 2 + p.x * pathRadius(), pathCanvas.clientHeight / 2 - p.y * pathRadius()];
  {
    // On a point, a finger moves it; anywhere else it draws the path again, as fast and as slowly as it goes.
    let gesture: { id: number; x: number; y: number; point?: number; samples: PathPoint[]; moved: boolean; before: Before } | undefined;
    const placeOf = (event: PointerEvent) => {
      const rect = pathCanvas.getBoundingClientRect();
      return { x: (event.clientX - rect.left - rect.width / 2) / pathRadius(), y: (rect.top + rect.height / 2 - event.clientY) / pathRadius() };
    };
    const sample = (event: PointerEvent): PathPoint => ({ at: event.timeStamp, ...placeOf(event) });
    pathCanvas.addEventListener("pointerdown", (event) => {
      const it = dragInHand();
      if (it === undefined || !editable() || gesture !== undefined || recording !== undefined || event.button !== 0) return;
      event.preventDefault();
      pathCanvas.setPointerCapture(event.pointerId);
      const rect = pathCanvas.getBoundingClientRect();
      const near = (it.mark.path ?? ACROSS)
        .map((p, i) => ({ i, d: Math.hypot(pathXY(p)[0] - (event.clientX - rect.left), pathXY(p)[1] - (event.clientY - rect.top)) }))
        .filter(({ d }) => d <= 20).sort((a, b) => a.d - b.d)[0];
      pathPoint = near?.i;
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, ...(near === undefined ? {} : { point: near.i }), samples: [sample(event)], moved: false, before: now_() };
      draw();
    });
    pathCanvas.addEventListener("pointermove", (event) => {
      const it = dragInHand();
      if (gesture?.id !== event.pointerId || it === undefined) return;
      gesture.samples.push(sample(event));
      if (!gesture.moved) {
        if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < MOVED) return;
        gesture.moved = true;
        push(gesture.before);
        held = true;
      }
      onFrame(() => {
        if (gesture === undefined) return;
        const now = dragInHand();
        const path = gesture.point === undefined ? drawnPath(gesture.samples) : now && movePathPoint(now.mark.path ?? ACROSS, gesture.point, gesture.samples.at(-1)!);
        if (path !== undefined) drag(withPath(path));
      });
    });
    const end = (event: PointerEvent) => {
      if (gesture?.id !== event.pointerId) return;
      if (held) runFrame();
      const it = gesture;
      gesture = undefined;
      settle();
      if (it.moved) {
        unpush(it.before);
        host.say(it.point === undefined ? "Path drawn." : "Point moved.", undoAction());
      }
      updateUndo();
      draw();
    };
    pathCanvas.addEventListener("pointerup", end);
    pathCanvas.addEventListener("pointercancel", end);
  }
  const drawPath = () => {
    const it = dragInHand();
    if (it === undefined || pathCanvas.clientWidth === 0) return;
    const { g, w, h } = fit(pathCanvas);
    const path = it.mark.path ?? ACROSS;
    const colour = wordColour(focus);
    g.fillStyle = "#1d2032";
    g.fillRect(0, h / 2 - 0.5, w, 1);
    g.fillRect(w / 2 - 0.5, 0, 1, h);
    // The shape that hears it, its edge at 1.
    g.beginPath();
    g.arc(w / 2, h / 2, pathRadius(), 0, 2 * Math.PI);
    g.fillStyle = "#a8c4f418";
    g.fill();
    g.strokeStyle = "#a8c4f440";
    g.lineWidth = 1;
    g.stroke();
    g.beginPath();
    for (let i = 0; i <= 120; i++) g.lineTo(...pathXY(placeAt(path, i / 120)));
    g.strokeStyle = colour;
    g.globalAlpha = 0.5;
    g.lineWidth = 2;
    g.stroke();
    g.globalAlpha = 1;
    // A dot every so often in time: far apart where it goes fast.
    g.fillStyle = colour;
    const every = Math.max(1 / 30, (it.mark.end - it.mark.start) / 40);
    for (let t = 0; t <= it.mark.end - it.mark.start; t += every) {
      g.beginPath();
      g.arc(...pathXY(placeAt(path, t / (it.mark.end - it.mark.start))), 1.75, 0, 2 * Math.PI);
      g.fill();
    }
    for (const [i, p] of path.entries()) {
      // Where it starts is whole; the rest are rings.
      g.beginPath();
      g.arc(...pathXY(p), i === pathPoint ? 8 : 6, 0, 2 * Math.PI);
      g.fillStyle = i === 0 ? colour : "#12131f";
      g.fill();
      g.strokeStyle = i === pathPoint ? "#fff" : colour;
      g.lineWidth = 2.5;
      g.stroke();
    }
    const at = player.playing(record!.id)?.position();
    if (at === undefined || at < it.mark.start || at >= it.mark.end) return;
    g.beginPath();
    g.arc(...pathXY(dragAt(it.mark, at)), 6, 0, 2 * Math.PI);
    g.fillStyle = "#fff";
    g.fill();
  };
  let pointsShown = "";
  /** The pane, and under it the path's points, when and where each is; or in their place the chosen one's, as fields. */
  const showPath = () => {
    const it = dragInHand();
    pathPane.hidden = it === undefined;
    if (it === undefined) {
      pathPoint = undefined;
      pointsShown = "";
      return;
    }
    const path = it.mark.path ?? ACROSS;
    if (pathPoint !== undefined && (path[pathPoint] === undefined || !editable())) pathPoint = undefined;
    const key = JSON.stringify([record!.id, it.index, it.mark.start, it.mark.end, path, pathPoint, editable()]);
    if (key === pointsShown) return;
    pointsShown = key;
    pathPoints.hidden = !editable();
    const long = it.mark.end - it.mark.start;
    const set = (next: readonly PathPoint[] | undefined, chosenNow: number | undefined) => {
      const marks = next === undefined ? undefined : withPath(next);
      pathPoint = chosenNow;
      if (marks !== undefined) change(marks);
      updateUndo();
      draw();
    };
    if (pathPoint !== undefined) {
      pathPoints.replaceChildren(pointFields(path, pathPoint, it.mark, set));
      return;
    }
    const buttons = path.map((p, i) => {
      const button = Object.assign(document.createElement("button"), { type: "button" });
      button.innerHTML = `<small>${(it.mark.start + p.at * long).toFixed(2)} s</small>${p.x.toFixed(2)}, ${p.y.toFixed(2)}`;
      button.addEventListener("click", () => {
        pathPoint = i;
        draw();
      });
      return button;
    });
    const add = Object.assign(document.createElement("button"), { type: "button", textContent: "＋", title: "Add point" });
    add.setAttribute("aria-label", "Add point");
    add.addEventListener("click", () => {
      const next = addPathPoint(path);
      set(next.path, next.index);
    });
    const list = Object.assign(document.createElement("div"), { className: "path-list scroll-x" });
    list.append(...buttons, add);
    pathPoints.replaceChildren(list);
  };
  /** One point's place and time to type, a way back to them all, and a bin. */
  const pointFields = (path: readonly PathPoint[], index: number, mark: SpanMark, set: (next: readonly PathPoint[] | undefined, chosen: number | undefined) => void): HTMLElement => {
    const p = path[index]!;
    const long = mark.end - mark.start;
    const fields = Object.assign(document.createElement("div"), { className: "path-fields" });
    const back = Object.assign(document.createElement("button"), { type: "button", textContent: "‹", title: "All points" });
    back.setAttribute("aria-label", "All points");
    back.addEventListener("click", () => set(undefined, undefined));
    fields.append(back);
    const field = (label: string, value: number, bounds: [number, number], to: (v: number) => Partial<PathPoint>) => {
      const input = Object.assign(document.createElement("input"), { type: "number", inputMode: "decimal", step: "0.01", min: String(bounds[0]), max: String(bounds[1]), value: value.toFixed(2) });
      input.addEventListener("keydown", (event) => event.stopPropagation());
      input.addEventListener("change", () => {
        const v = input.value.trim() === "" ? NaN : Number(input.value);
        if (Number.isFinite(v)) set(movePathPoint(path, index, to(v)), index);
        else input.value = value.toFixed(2);
      });
      const name = document.createElement("label");
      name.append(label, input);
      fields.append(name);
    };
    field("across", p.x, [-1, 1], (x) => ({ x }));
    field("up", p.y, [-1, 1], (y) => ({ y }));
    // The first and last are when the drag starts and ends: its edges on the wave.
    if (index > 0 && index < path.length - 1) field("at", mark.start + p.at * long, [mark.start, mark.end], (t) => ({ at: (t - mark.start) / long }));
    const bin = Object.assign(document.createElement("button"), { type: "button", className: "delete", innerHTML: iconMarkup("trash"), title: "Delete", disabled: path.length <= 2 });
    bin.setAttribute("aria-label", "Delete this point");
    bin.addEventListener("click", () => set(removePathPoint(path, index), undefined));
    fields.append(bin);
    return fields;
  };

  // ---- The level lanes ------------------------------------------------------

  /** The build-up whose rise is edited: the one chosen, else the last that was, else the first in sight. */
  let risen: number | undefined;
  const riseIn = (marks: readonly Mark[], word: string): number => {
    if (record === undefined) return -1;
    const is = (i: number | undefined) => i !== undefined && marks[i]?.word === word && marks[i]!.fill === undefined && inSight(marks[i]!);
    if (is(chosen)) risen = chosen;
    return is(risen) ? risen! : marks.findIndex((_, i) => is(i));
  };
  /** The lanes of a sound: those drawn over all of it, and the rise in hand of each kind of build-up as one. */
  const lanesOf = (it: { readonly marks: readonly Mark[]; readonly levels?: readonly LevelLane[] | undefined }): readonly LevelLane[] => [
    ...(it.levels ?? []).filter((lane) => !rises(lane.word)),
    ...LEVELS.filter(rises).flatMap((word) => {
      const mark = it.marks[riseIn(it.marks, word)];
      return mark !== undefined && isSpan(mark) ? [{ word, points: riseLane(mark) }] : [];
    }),
  ];
  const levels = () => (record === undefined ? [] : lanesOf(record));
  /** The points chosen together, if they still are. */
  const manyNow = () =>
    many !== undefined && chosenPoint === undefined && chosen === undefined && laneOf(levels(), many.word).points === many.points ? many : undefined;
  const saveLevels = (lanes: readonly LevelLane[]) => {
    let { marks } = record!;
    for (const word of LEVELS.filter(rises)) {
      const index = riseIn(marks, word);
      const mark = marks[index];
      const { points } = laneOf(lanes, word);
      if (mark !== undefined && isSpan(mark) && points !== riseLane(mark)) marks = marks.map((m, i) => (i === index ? withRise(mark, points) : m));
    }
    host.save({ ...record!, marks, levels: lanes.filter((lane) => !rises(lane.word)) }, held);
  };
  /** Where `word`'s line runs in its lane, in pixels: along the build-up in hand, or all of it. */
  const reachOf = (word: string): [number, number] => {
    const mark = rises(word) ? record!.marks[riseIn(record!.marks, word)] : undefined;
    return mark !== undefined && isSpan(mark) ? [xOf(mark.start), xOf(mark.end)] : [0, width()];
  };
  const showLevels = (on: boolean) => {
    levelsShown = on;
    levelsToggle.setAttribute("aria-pressed", String(on));
    showAdd(focus);
    draw();
  };
  /** The sound whose every input is shown: ＋ was tapped. */
  let allOf: string | undefined;
  /**
   * The inputs shown: the taps and holds a sound is marked with, those it
   * already gives, and the lane in hand; ＋ brings out the rest. Never by what
   * the scene hears: a sound's settings travel with it from scene to scene.
   */
  const surfaced = (word: string) =>
    record !== undefined && (allOf === record.id || word === MOMENT || word === SPAN || usedWords(record).includes(word) || (job === "lanes" && word === focus));
  /**
   * Whether the pane under the lanes shows: how hard each tap, or each hold,
   * of the input in view is (docs/mockups/control-pane.html). The lanes say
   * when; the pane says how. With none marked there is nothing to set. While
   * recording it stays as it is, but on a short screen gives its room to the pad.
   */
  const short = window.matchMedia("(max-height: 640px)");
  const strengthsShown = () => record !== undefined && !fillShown() && job !== "wave" && has(focus, "strength") && (recording !== undefined ? !short.matches : record.marks.some((mark) => mark.word === focus && inSight(mark)));
  /** Whether the pane shows a span's curve instead: one is chosen. */
  const fillShown = () => job !== "wave" && fillEditor.chosen() !== undefined;
  /** Whether `word`'s level lane shows: a build-up's rise only where there is one. */
  const laneShown = (word: string) => levelsShown && surfaced(word) && (!rises(word) || (riseIn(record!.marks, word) >= 0 && fillEditor.chosen()?.word !== word));
  const showSurfaced = () => {
    for (const chip of chips) if (chip.dataset.word !== "") chip.hidden = !surfaced(chip.dataset.word!);
    for (const el of container.querySelectorAll<HTMLElement>("canvas.level, .level-name")) el.hidden = !laneShown(el.dataset.word!);
    moreChip.hidden = chips.every((chip) => !chip.hidden);
    levelsToggle.hidden = !LEVELS.some(surfaced);
    strengthCanvas.hidden = strengthName.hidden = !strengthsShown();
    fillCanvas.hidden = !fillShown();
    fillEditor.show(focus);
    showPath();
    const rows = `72px 44px 44px${fillShown() ? " 104px" : strengthsShown() ? " 72px" : " 0"}${levelsShown ? LEVELS.map((word) => (laneShown(word) ? " 56px" : " 0")).join("") : ""}`;
    $<HTMLElement>(".clip-grid").style.gridTemplateRows = rows;
    track.style.gridTemplateRows = rows;
  };
  levelsToggle.addEventListener("click", () => showLevels(!levelsShown));
  const markerButton = $<HTMLButtonElement>(".marker");
  const snapButton = $<HTMLButtonElement>(".snap");
  snapButton.setAttribute("aria-pressed", "true");
  /** Add a time marker at the playhead or cursor, or take away the one there. */
  const toggleMarkerHere = () => {
    if (record === undefined || recording !== undefined) return;
    const at = player.playing(record.id)?.position() ?? cursor;
    const markers = toggleMarker(record.markers ?? [], at, record.length);
    push(now_());
    host.save({ ...record, markers });
    host.say(markers.length < (record.markers?.length ?? 0) + 1 ? `Marker at ${seconds(at)} taken away.` : `Marker at ${seconds(at)}.`);
    updateUndo();
  };
  markerButton.addEventListener("click", toggleMarkerHere);
  snapButton.addEventListener("click", () => {
    snapping = !snapping;
    snapButton.setAttribute("aria-pressed", String(snapping));
    host.say(snapping ? "Snapping to markers." : "Snapping off.");
  });
  // The editor's playback speed: slower to place marks precisely. Pads, Preview and loops play at 1×.
  const SPEEDS = [1, 0.5, 0.25] as const;
  const SPEED_TEXT: Record<number, string> = { 1: "1×", 0.5: "½×", 0.25: "¼×" };
  let speed: number = 1;
  const speedButton = $<HTMLButtonElement>(".speed");
  speedButton.setAttribute("aria-pressed", "false");
  speedButton.setAttribute("aria-label", "Speed 1×");
  speedButton.addEventListener("click", () => {
    speed = SPEEDS[(SPEEDS.indexOf(speed as (typeof SPEEDS)[number]) + 1) % SPEEDS.length]!;
    setTool(speedButton, SPEED_TEXT[speed]!, "Speed");
    speedButton.setAttribute("aria-label", `Speed ${SPEED_TEXT[speed]}`);
    speedButton.setAttribute("aria-pressed", String(speed !== 1));
    host.say(speed === 1 ? "Playing at full speed." : `Playing at ${SPEED_TEXT[speed]} speed.`);
    // Playing, it goes on from where it is at the new speed.
    const playing = record && player.playing(record.id);
    if (record !== undefined && playing !== undefined && recording === undefined) void host.play(record, playing.position(), undefined, undefined, selection, speed);
  });
  const loopToggle = $<HTMLButtonElement>(".loop-toggle");
  loopToggle.addEventListener("click", () => {
    if (record === undefined || recording !== undefined) return;
    const next = { ...record, loop: !record.loop };
    const playing = player.playing(record.id);
    host.save(next);
    host.say(next.loop ? `${next.name} loops.` : `${next.name} plays once.`);
    // Playing, it goes on from where it is, looping now or not.
    if (playing !== undefined) void host.play(next, playing.position(), undefined, undefined, undefined, playing.rate);
  });
  const describePoint = (word: string, p: LevelPoint) => `${plainName(word)} ${p.value.toFixed(2)} at ${p.at.toFixed(2)} s`;

  // The follower: a few points with curves from the sound's own loudness,
  // then edited like any lane. Fewer or More follows it again, as one Undo step.
  const follow = async (detail: Detail, again: boolean) => {
    const onto = shapeOf(focus) === "level" && LEVELS.includes(focus) ? focus : FOLLOWS;
    if (record === undefined || recording !== undefined || onto === undefined) return;
    const it = record;
    const buffer = await host.buffer(it);
    if (record?.id !== it.id) return;
    const curve = volumeCurve(monoSamples(buffer, it.length), buffer.sampleRate);
    // A build-up follows it over its own length only; with none, one is made over what plays.
    const mark = rises(onto) ? it.marks[riseIn(it.marks, onto)] : undefined;
    const over = mark !== undefined && isSpan(mark) ? { start: mark.start, end: mark.end } : rises(onto) ? partOf(it) : { start: 0, end: it.length };
    const points = followLoudness(curve.slice(Math.round(over.start / HOP), Math.max(1, Math.round(over.end / HOP))), over.end - over.start, detail).map((p) => ({ ...p, at: Math.min(over.end, p.at + over.start) }));
    if (points.length === 0) {
      host.say(`${it.name} is too quiet to follow.`);
      return;
    }
    if (!again) push(now_());
    if (rises(onto) && mark === undefined) {
      const marks = addSpan(it.marks, onto, over.start, over.end, it.length);
      if (marks === undefined) return;
      record = { ...it, marks };
    }
    chosenPoint = undefined;
    chosen = undefined;
    justFollowed = { word: onto, detail, points };
    saveLevels(withLane(levels(), onto, points));
    host.say(`${plainName(onto)} follows the loudness of ${it.name}: ${points.length} points.`, undoAction());
    updateUndo();
  };

  /** The detail of a lane just followed: how closely it follows, Few, Some or Many. */
  const showFollowDetail = (): boolean => {
    const it = justFollowed;
    if (record === undefined || it === undefined || laneOf(levels(), it.word).points !== it.points || (job === "lanes" && focus !== it.word)) {
      justFollowed = undefined;
      return false;
    }
    const key = `follow:${record.id}:${it.word}:${it.detail}`;
    if (key === shownKey && !detail.hidden) return true;
    shownKey = key;
    refreshers = [];
    const name = document.createElement("span");
    name.className = "which";
    name.style.color = wordColour(it.word);
    name.textContent = `∿ ${plainName(it.word)} follows the loudness: ${it.points.length} points`;
    const picker = document.createElement("div");
    picker.className = "details";
    picker.setAttribute("role", "radiogroup");
    picker.setAttribute("aria-label", "How closely");
    for (const level of DETAILS) {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", String(level === it.detail));
      button.textContent = level[0]!.toUpperCase() + level.slice(1);
      button.addEventListener("click", () => {
        if (level !== justFollowed?.detail) void follow(level, true);
      });
      picker.append(button);
    }
    detail.hidden = false;
    detail.replaceChildren(name, picker);
    return true;
  };
  // A point at the cursor, or the playhead while playing, at the lane's value there.
  addPointButton.addEventListener("click", () => {
    const word = focus;
    if (record === undefined || recording !== undefined) return;
    const at = player.playing(record.id)?.position() ?? cursor;
    if (shapeOf(word) === "moment") {
      addBeat(at);
      return;
    }
    if (!LEVELS.includes(word)) return;
    const points = laneOf(levels(), word).points;
    const value = levelAt(points, at) ?? (rangeOfWord(word).min < 0 ? 0 : rangeOfWord(word).min);
    addLevelPoint(word, at, value, now_());
  });

  /** A value from a height in a lane: the top is the word's most, the bottom its least. */
  const valueAt = (canvas: HTMLCanvasElement, word: string, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    const { min, max } = rangeOfWord(word);
    const f = 1 - Math.min(1, Math.max(0, (clientY - rect.top - 4) / Math.max(1, rect.height - 8)));
    return min + f * (max - min);
  };
  const yOf = (word: string, value: number, h: number) => {
    const { min, max } = rangeOfWord(word);
    return 4 + (1 - (value - min) / (max - min)) * (h - 8);
  };
  /** Where a segment's diamond sits: half way through its time, on its curve (a step's, on its flat). */
  const middleOf = (word: string, a: LevelPoint, b: LevelPoint, h: number): [number, number] => {
    const curve = curveOf(a);
    const f = curve === "step" ? 0 : ease(curve, 0.5);
    return [(xOf(a.at) + xOf(b.at)) / 2, yOf(word, a.value + (b.value - a.value) * f, h)];
  };
  /**
   * The chosen wobble's handles, in its canvas's pixels: its first crest and
   * its tail, each left out where it would sit on a point (its knob's chip is
   * the way in there).
   */
  const wobbleAt = (word: string, h: number): { index: number; a: LevelPoint; b: LevelPoint; crest?: [number, number]; tail?: [number, number] } | undefined => {
    if (chosenPoint?.word !== word || !chosenPoint.segment) return undefined;
    const points = laneOf(levels(), word).points;
    const [a, b] = [points[chosenPoint.index], points[chosenPoint.index + 1]];
    if (a === undefined || b === undefined || curveOf(a) !== "wobble") return undefined;
    const { min, max } = rangeOfWord(word);
    const handles = wobbleHandles(a, b);
    const place = ({ f, value }: { f: number; value: number }): [number, number] | undefined => {
      const xy: [number, number] = [xOf(a.at + (b.at - a.at) * f), yOf(word, Math.min(max, Math.max(min, value)), h)];
      const near = [a, b].some((p) => Math.hypot(xOf(p.at) - xy[0], yOf(word, p.value, h) - xy[1]) < GRAB);
      return near ? undefined : xy;
    };
    const crest = place(handles.crest);
    const tail = place(handles.tail);
    return { index: chosenPoint.index, a, b, ...(crest ? { crest } : {}), ...(tail ? { tail } : {}) };
  };
  /** A lane's line, curves and all, from the left edge to `w`: a path begun, not stroked. */
  const trace = (g: CanvasRenderingContext2D, word: string, points: readonly LevelPoint[], h: number, [left, right]: readonly [number, number] = reachOf(word)) => {
    g.beginPath();
    // A build-up starts from nothing and ends in it.
    if (rises(word)) g.moveTo(left, yOf(word, 0, h));
    g[rises(word) ? "lineTo" : "moveTo"](Math.min(left, xOf(points[0]!.at)), yOf(word, points[0]!.value, h));
    g.lineTo(xOf(points[0]!.at), yOf(word, points[0]!.value, h));
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      const curve = curveOf(a);
      const [x0, x1] = [xOf(a.at), xOf(b.at)];
      if (curve === "step") g.lineTo(x1, yOf(word, a.value, h));
      else if (curve !== "linear") {
        // Drawn from the same curve that plays it, a few pixels at a time; a
        // wobble's swings each get enough, and it is kept within the range as it plays.
        const { min, max } = rangeOfWord(word);
        const swings = curve === "wobble" ? wobbleOf(a).cycles * 16 : 0;
        // Only the stretch in view: a long curve in a short part would else have a few bends to a screen.
        const from = Math.max(x0, scroller.scrollLeft - 8);
        const to = Math.min(x1, scroller.scrollLeft + scroller.clientWidth + 8);
        const n = to <= from ? 0 : Math.max(2, Math.min(256, Math.max(Math.ceil((to - from) / 3), swings)));
        for (let k = 0; k <= n && n > 0; k++) {
          const x = from + ((to - from) * k) / n;
          g.lineTo(x, yOf(word, Math.min(max, Math.max(min, segmentValue(a, b, (x - x0) / (x1 - x0)))), h));
        }
      }
      g.lineTo(x1, yOf(word, b.value, h));
    }
    g.lineTo(Math.max(right, xOf(points.at(-1)!.at)), yOf(word, points.at(-1)!.value, h));
    if (rises(word)) g.lineTo(right, yOf(word, 0, h));
  };

  /** Add a point to `word`'s lane and choose it; `before` is kept for Undo. */
  const addLevelPoint = (word: string, at: number, value: number, before: Before) => {
    const [from, to] = reachOf(word);
    if (rises(word)) at = Math.min(timeOfX(to), Math.max(timeOfX(from), at));
    const points = addPoint(laneOf(levels(), word).points, word, at, value, record!.length);
    push(before);
    const index = points.findIndex((p) => Math.abs(p.at - Math.min(record!.length, Math.max(0, Math.round(at * 100) / 100))) < 0.005);
    chosen = undefined;
    chosenPoint = index < 0 ? undefined : { word, index };
    calloutOpen = false;
    saveLevels(withLane(levels(), word, points));
    if (index >= 0) host.say(`${describePoint(word, points[index]!)} added.`, undoAction());
    updateUndo();
  };

  const attachLevel = (canvas: HTMLCanvasElement, word: string) => {
    /** A touch on the lane: on a point (`found`), on one of several chosen (`group`), or on empty lane (a tap adds, a drag boxes). */
    let gesture: { id: number; x: number; y: number; found?: number; group?: number; segment?: number; dx: number; dy: number; open: boolean; wasOpen: boolean; moved: boolean; before: Before } | undefined;
    attachView(canvas);
    canvas.addEventListener("pointerdown", (event) => {
      if (record === undefined || !editable() || gesture !== undefined || recording !== undefined) return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      scroller.focus({ preventScroll: true });
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - track.getBoundingClientRect().left;
      const y = event.clientY - rect.top;
      if (rises(word)) {
        // The build-up under the finger is taken in hand; between them there is nothing to shape.
        const under = (i: number) => {
          const mark = record!.marks[i];
          return mark !== undefined && mark.word === word && mark.fill === undefined && isSpan(mark) && x >= xOf(mark.start) - GRAB && x <= xOf(mark.end) + GRAB;
        };
        const now = riseIn(record.marks, word);
        const next = under(now) ? now : record.marks.findIndex((_, i) => under(i));
        if (next < 0) return letGo();
        if (next !== now) letGo();
        chosen = undefined;
        risen = next;
      }
      // The chosen wobble's crest or tail, before anything else: dragged, it shapes the wobble.
      const wobble = wobbleAt(word, rect.height);
      const grabbed = (["crest", "tail"] as const)
        .flatMap((handle) => (wobble?.[handle] ? [{ handle, xy: wobble[handle]!, d: Math.hypot(wobble[handle]![0] - x, wobble[handle]![1] - y) }] : []))
        .filter(({ d }) => d <= GRAB * 1.5)
        .sort((p, q) => p.d - q.d)[0];
      if (wobble !== undefined && grabbed !== undefined) {
        shaping = { id: event.pointerId, word, index: wobble.index, handle: grabbed.handle, before: now_(), x: event.clientX, y: event.clientY, dy: grabbed.xy[1] - y, moved: false };
        container.dataset.shaping = grabbed.handle;
        draw();
        return;
      }
      const points = laneOf(levels(), word).points;
      // The nearest dot or diamond within reach: a dot is a point, a diamond the segment after its point.
      let found: { index: number; segment: boolean } | undefined;
      let best = Infinity;
      points.forEach((p, i) => {
        const d = within(p.at) ? Math.hypot(xOf(p.at) - x, yOf(word, p.value, rect.height) - y) : Infinity;
        if (d <= GRAB * 1.5 && d < best) [found, best] = [{ index: i, segment: false }, d];
        const next = points[i + 1];
        if (next === undefined) return;
        const [mx, my] = middleOf(word, p, next, rect.height);
        const dm = Math.hypot(mx - x, my - y);
        if (dm <= GRAB && dm < best) [found, best] = [{ index: i, segment: true }, dm];
      });
      const group = manyNow();
      const inGroup = found !== undefined && !found.segment && group?.word === word && group.indexes.includes(found.index);
      gesture = {
        id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0, moved: false, before: now_(), wasOpen: calloutOpen,
        open: calloutOpen && found !== undefined && !found.segment && chosenPoint?.word === word && chosenPoint.index === found.index,
        ...(found === undefined ? {} : found.segment ? { segment: found.index } : inGroup ? { group: found.index } : { found: found.index }),
      };
      // One of several chosen: they stay chosen, to be dragged together. A diamond is chosen on lift.
      if (found !== undefined && !inGroup && !found.segment) {
        chosen = undefined;
        many = undefined;
        chosenPoint = { word, index: found.index };
        if (!gesture.open) calloutOpen = false;
        showDetail();
        draw();
      }
    });
    canvas.addEventListener("pointermove", (event) => {
      if (shaping?.id === event.pointerId && record !== undefined) {
        // The handle follows the finger, from where it was grabbed: the wobble takes the knobs that put it there.
        const it = shaping;
        const before = laneOf(lanesOf(it.before), word).points;
        const [a, b] = [before[it.index], before[it.index + 1]];
        if (a === undefined || b === undefined) return;
        // Up and down, the crest reaches the finger (depth); sideways, and the tail up and down, step their knob.
        const from = wobbleOf(a);
        const knobs =
          it.handle === "crest"
            ? wobbleFromCrest(a, b, from, Math.round((it.x - event.clientX) / HANDLE_STEP.cycles), valueAt(canvas, word, event.clientY + it.dy))
            : { damping: nudgeKnob("damping", from.damping, Math.round((event.clientY - it.y) / HANDLE_STEP.damping)) };
        if (!it.moved) {
          it.moved = true;
          held = true;
          push(it.before);
        }
        saveLevels(withLane(levels(), word, setWobble(laneOf(levels(), word).points, it.index, knobs)));
        return;
      }
      if (gesture?.id !== event.pointerId || record === undefined) return;
      if (!gesture.moved && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < MOVED) return;
      const first = !gesture.moved;
      gesture.moved = true;
      if (first) {
        calloutOpen = false;
        showDetail();
        const point = gesture.found === undefined ? undefined : laneOf(levels(), word).points[gesture.found];
        if (point !== undefined) {
          // The point moves from where it is, with no jump to the finger.
          const rect = canvas.getBoundingClientRect();
          gesture.dx = track.getBoundingClientRect().left + xOf(point.at) - event.clientX;
          gesture.dy = rect.top + yOf(word, point.value, rect.height) - event.clientY;
        }
      }
      if (gesture.found === undefined && gesture.group === undefined) {
        // Across empty lane: a box, choosing the points inside it when let go.
        const rect = canvas.getBoundingClientRect();
        const left = track.getBoundingClientRect().left;
        box = { word, x0: gesture.x - left, y0: gesture.y - rect.top, x1: event.clientX - left, y1: event.clientY - rect.top };
        draw();
        return;
      }
      if (first) push(gesture.before);
      held = true;
      const { clientX, clientY } = event;
      onFrame(() => pointsTo(clientX, clientY));
    });
    /** The dragged point, or the several chosen, taken to where the finger is. */
    const pointsTo = (clientX: number, clientY: number) => {
      if (gesture === undefined || record === undefined) return;
      if (gesture.group !== undefined && many !== undefined) {
        // Several chosen, dragged together: by the finger's move in time and value since it touched.
        const dt = timeAt(clientX) - timeAt(gesture.x);
        const dv = valueAt(canvas, word, clientY) - valueAt(canvas, word, gesture.y);
        const points = moveGroup(laneOf(lanesOf(gesture.before), word).points, word, many.indexes, dt, dv, record.length);
        many = { ...many, points };
        saveLevels(withLane(lanesOf(gesture.before), word, points));
        return;
      }
      // A point dragged: between its neighbours, to the height of the finger.
      if (gesture.found === undefined) return;
      const at = snapAt(clientX + gesture.dx);
      const value = valueAt(canvas, word, clientY + gesture.dy);
      saveLevels(withLane(levels(), word, movePoint(laneOf(levels(), word).points, word, gesture.found, at, value, record.length)));
    };
    const end = (event: PointerEvent) => {
      if (shaping?.id === event.pointerId && record !== undefined) {
        const it = shaping;
        shaping = undefined;
        delete container.dataset.shaping;
        settle();
        if (it.moved) {
          unpush(it.before);
          const w = wobbleOf(laneOf(levels(), word).points[it.index] ?? { at: 0, value: 0 });
          host.say(it.handle === "crest" ? `${plainName(word)}'s wobble: ${w.cycles} cycles, depth ${w.depth}.` : `${plainName(word)}'s wobble: damping ${w.damping}.`, undoAction());
        }
        updateUndo();
        draw();
        return;
      }
      if (gesture?.id !== event.pointerId || record === undefined) return;
      if (held) runFrame();
      const it = gesture;
      gesture = undefined;
      settle();
      if (box !== undefined && box.word === word) {
        // The points inside the box are chosen: one as one, several together.
        const { x0, y0, x1, y1 } = box;
        box = undefined;
        const h = canvas.getBoundingClientRect().height;
        const points = laneOf(levels(), word).points;
        const inside = points.flatMap((p, i) => {
          const [px, py] = [xOf(p.at), yOf(word, p.value, h)];
          return px >= Math.min(x0, x1) && px <= Math.max(x0, x1) && py >= Math.min(y0, y1) && py <= Math.max(y0, y1) ? [i] : [];
        });
        chosen = undefined;
        chosenPoint = inside.length === 1 ? { word, index: inside[0]! } : undefined;
        many = inside.length > 1 ? { word, indexes: inside, points } : undefined;
        host.say(inside.length === 0 ? "No points in the box." : inside.length === 1 ? describePoint(word, points[inside[0]!]!) : `${inside.length} points of ${plainName(word)} chosen.`);
        showDetail();
        draw();
        updateUndo();
        return;
      }
      if (it.moved) unpush(it.before);
      if (!it.moved && it.group !== undefined && event.type === "pointerup") {
        // A touch on one of several chosen, not dragged: just that one.
        many = undefined;
        chosen = undefined;
        chosenPoint = { word, index: it.group };
        showDetail();
        draw();
      } else if (!it.moved && it.segment !== undefined && event.type === "pointerup") {
        // A tap on a diamond chooses its curve.
        many = undefined;
        chosen = undefined;
        calloutOpen = false;
        chosenPoint = { word, index: it.segment, segment: true };
        showDetail();
        draw();
      } else if (!it.moved && it.found !== undefined) {
        // A tap on a point opens its callout, or closes it.
        calloutOpen = event.type === "pointerup" && !it.open;
        showDetail();
        draw();
      } else if (!it.moved && it.wasOpen) {
        // With a callout open, a tap elsewhere only closes it.
        letGo();
        draw();
      } else if (!it.moved && event.type === "pointerup") {
        // A touch on empty space adds a point there.
        many = undefined;
        addLevelPoint(word, timeAt(it.x), valueAt(canvas, word, it.y), it.before);
      }
      updateUndo();
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
  };
  levelCanvases.forEach((canvas) => attachLevel(canvas, canvas.dataset.word!));

  // ---- The keyboard -------------------------------------------------------

  /** What Tab moves between: the marks in time order, then each shown level lane's points (50.L4). */
  type Stop = { mark: number } | { fill: number } | { word: string; index: number };
  const stops = (): Stop[] => [
    // A span is one stop, whatever it makes.
    ...inOrder(record!.marks).filter((mark) => inSight(record!.marks[mark]!)).flatMap((mark, i, all): Stop[] => {
      const { fill } = record!.marks[mark]!;
      if (fill === undefined) return [{ mark }];
      return all.findIndex((m) => record!.marks[m]!.fill === fill) === i ? [{ fill }] : [];
    }),
    ...(levelsShown ? LEVELS.flatMap((word) => laneOf(levels(), word).points.flatMap((p, index) => (within(p.at) ? [{ word, index }] : []))) : []),
  ];
  const timeOf = (stop: Stop) => {
    if ("fill" in stop) return fillsOf(record!).find((fill) => fill.id === stop.fill)?.start ?? 0;
    if ("mark" in stop) {
      const mark = record!.marks[stop.mark]!;
      return isSpan(mark) ? mark.start : mark.at;
    }
    return laneOf(levels(), stop.word).points[stop.index]!.at;
  };
  const chosenStop = (all: Stop[]) =>
    all.findIndex((stop) => ("fill" in stop ? stop.fill === fillEditor.chosen()?.id : "mark" in stop ? stop.mark === chosen : chosenPoint?.word === stop.word && chosenPoint.index === stop.index));
  const choose = (stop: Stop) => {
    cursor = timeOf(stop);
    fillEditor.choose("fill" in stop ? stop.fill : undefined);
    calloutOpen = true;
    if ("fill" in stop) {
      const { word, start, end } = fillEditor.chosen()!;
      host.say(`Span of ${plainName(word)}s from ${seconds(start)} to ${seconds(end)}`);
    } else if ("mark" in stop) {
      chosen = stop.mark;
      markEdge = undefined;
      chosenPoint = undefined;
      host.say(describe(record!.marks[stop.mark]!));
    } else {
      chosen = undefined;
      chosenPoint = { word: stop.word, index: stop.index };
      host.say(describePoint(stop.word, laneOf(levels(), stop.word).points[stop.index]!));
    }
    keepInView(cursor, false);
  };

  scroller.addEventListener("keyup", (event) => {
    if (recording !== undefined && event.key.toLowerCase() === "n") lift();
  });
  scroller.addEventListener("blur", () => {
    if (recording?.down?.by === "span") lift();
  });
  scroller.addEventListener("keydown", (event) => {
    if (record === undefined) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && (key === "z" || (key === "y" && event.ctrlKey))) {
      event.preventDefault();
      if (key === "y" || event.shiftKey) redo();
      else undo();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (recording !== undefined) {
      if (key === "h" && !event.repeat) press("moment");
      else if (key === "n" && !event.repeat) press("span");
      else if (key === " ") recordButton.click();
      else return;
      event.preventDefault();
      return;
    }
    const step = event.shiftKey ? 0.1 : 0.01;
    if (key === "arrowleft" || key === "arrowright") {
      cursor = Math.round((cursor + (key === "arrowleft" ? -step : step)) * 100) / 100;
      cursor = Math.min(view().end, Math.max(view().start, cursor));
      keepInView(cursor, false);
      host.say(seconds(cursor));
    } else if (key === "m") {
      toggleMarkerHere();
    } else if (key === "h") {
      addBeat(cursor);
    } else if (key === "n") {
      if (opened === undefined) {
        opened = cursor;
        host.say(`A ${plainName(laneSpan)} starts at ${seconds(cursor)}: move the cursor and press N to end it.`);
      } else {
        const marks = addSpan(record.marks, laneSpan, opened, cursor, record.length, strengthThere(record.peaks, record.length, opened, cursor));
        opened = undefined;
        if (marks === undefined) host.say(`A ${plainName(laneSpan)} can't go there.`);
        else {
          chosen = marks.length - 1;
          change(marks, false, true);
          host.say(`${describe(marks.at(-1)!)} added.`);
        }
      }
    } else if (key === "enter") {
      const all = stops();
      if (all.length === 0) return;
      if (fillEditor.chosen() !== undefined) {
        container.querySelector<HTMLElement>(".fill-panel button")?.focus();
        event.preventDefault();
        return;
      }
      if (chosenStop(all) >= 0) {
        // The chosen one's first field, to type into: a mark's times become fields.
        calloutOpen = true;
        showDetail();
        if (!markCallout.hidden && markEdge === undefined) {
          const m = record.marks[chosen!];
          markEdge = m !== undefined && isSpan(m) ? "both" : "at";
          showDetail();
        }
        (markCallout.hidden ? (callout.hidden ? detail : callout) : markCallout).querySelector<HTMLInputElement>("input")?.focus();
        event.preventDefault();
        return;
      }
      // The first mark or point at or after the cursor, or the last.
      choose(all.find((stop) => timeOf(stop) >= cursor - 0.005) ?? all.at(-1)!);
    } else if (key === "tab") {
      const all = stops();
      const at = chosenStop(all);
      // Nothing chosen: Tab leaves the lanes as usual, in either direction (46.L2).
      if (at < 0) return;
      const next = at + (event.shiftKey ? -1 : 1);
      // At either end, Tab leaves too.
      if (next < 0 || next >= all.length) {
        chosen = undefined;
        chosenPoint = undefined;
        fillEditor.choose(undefined);
        showDetail();
        draw();
        return;
      }
      choose(all[next]!);
    } else if ((key === "delete" || key === "backspace") && fillEditor.remove()) {
      updateUndo();
    } else if ((key === "delete" || key === "backspace") && manyNow() !== undefined) {
      removeMany();
    } else if ((key === "delete" || key === "backspace") && chosenPoint !== undefined && !chosenPoint.segment) {
      removeChosenPoint();
    } else if ((key === "delete" || key === "backspace") && chosen !== undefined) {
      remove(chosen);
    } else if (key === "escape") {
      if (chosen === undefined && chosenPoint === undefined && manyNow() === undefined && opened === undefined && fillEditor.chosen() === undefined) {
        if (retrimming) setRetrimming(false);
        else select(undefined);
      }
      chosenPoint = undefined;
      many = undefined;
      chosen = undefined;
      opened = undefined;
      fillEditor.choose(undefined);
    } else if (key === " ") {
      if (player.playing(record.id)) host.stop(record);
      else playButton.click();
    } else return;
    event.preventDefault();
    showDetail();
    draw();
  });

  // ---- The chosen mark's detail ------------------------------------------

  /** The detail's fields, each refreshed in place while its mark or point stays chosen (46.M1). */
  let shownKey = "";
  let refreshers: (() => void)[] = [];
  /** Whether the detail already shows `key`: then its fields are refreshed, not rebuilt. */
  const same = (key: string) => {
    if (key === shownKey && !detail.hidden) {
      refreshers.forEach((refresh) => refresh());
      return true;
    }
    shownKey = key;
    refreshers = [];
    return false;
  };
  /** A newly chosen mark or point: its detail is brought into view, as a finger may have chosen it below the fold (46.M4). */
  const reveal = () => revealIn(detail);
  const removeChosenPoint = () => {
    if (record === undefined || chosenPoint === undefined) return;
    const { word, index } = chosenPoint;
    const point = laneOf(levels(), word).points[index];
    if (point === undefined) return;
    push(now_());
    chosenPoint = undefined;
    saveLevels(withLane(levels(), word, removePoint(laneOf(levels(), word).points, index)));
    host.say(`${describePoint(word, point)} removed.`, undoAction());
  };
  /**
   * The chosen level point's callout, over the lane by the point, as an
   * iPhone's text callout (docs/mockups/lane-controls.html): its value, a step
   * down and up, its time, and delete. Nothing opens under the lane, so the
   * lane stays in view while the point changes.
   */
  const callout = document.createElement("div");
  callout.className = "point-callout";
  callout.setAttribute("role", "group");
  callout.hidden = true;
  $<HTMLElement>(".clip-grid").append(callout);
  // The toolbar is pinned under the lane on a phone: it is told how tall the lane is.
  new ResizeObserver(([entry]) => container.style.setProperty("--grid-h", `${Math.round((entry?.target as HTMLElement).offsetHeight)}px`)).observe($<HTMLElement>(".clip-grid"));
  let calloutKey = "";
  let calloutRefresh: (() => void)[] = [];
  const showPointDetail = (): boolean => {
    if (chosen !== undefined) chosenPoint = undefined;
    const point = record !== undefined && chosenPoint !== undefined ? laneOf(levels(), chosenPoint.word).points[chosenPoint.index] : undefined;
    if (point === undefined || record === undefined) {
      chosenPoint = undefined;
      return false;
    }
    const { word, index } = chosenPoint!;
    if (chosenPoint!.segment) return showCurveDetail(word, index);
    detail.hidden = true;
    detail.replaceChildren();
    shownKey = "";
    if (!calloutOpen) return true;
    callout.hidden = false;
    const key = `point:${record.id}:${word}:${index}`;
    if (key === calloutKey) {
      calloutRefresh.forEach((refresh) => refresh());
      placeCallout();
      return true;
    }
    calloutKey = key;
    calloutRefresh = [];
    const current = () => laneOf(levels(), word).points[index] ?? point;
    const { min, max } = rangeOfWord(word);
    callout.setAttribute("aria-label", `${plainName(word)} point`);
    const set = (at: number, value: number) => {
      if (!Number.isFinite(at) || !Number.isFinite(value)) return showDetail();
      push(now_());
      saveLevels(withLane(levels(), word, movePoint(laneOf(levels(), word).points, word, index, at, value, record!.length)));
      updateUndo();
    };
    const button = (text: string, label: string, act: () => void, className = "") => {
      const it = Object.assign(document.createElement("button"), { type: "button", innerHTML: isIcon(text) ? iconMarkup(text) : text, className });
      it.setAttribute("aria-label", label);
      it.addEventListener("click", act);
      return it;
    };
    const field = (label: string, value: () => number, lo: number, hi: number, apply: (v: number) => void, className: string) => {
      const input = Object.assign(document.createElement("input"), { type: "number", inputMode: "decimal", step: "0.01", min: String(lo), max: String(hi), className });
      input.setAttribute("aria-label", label);
      const refresh = () => {
        if (document.activeElement !== input) input.value = value().toFixed(2);
      };
      refresh();
      calloutRefresh.push(refresh);
      input.addEventListener("keydown", (event) => event.stopPropagation());
      input.addEventListener("change", () => {
        // An emptied or unreadable field changes nothing: it shows the value again (46.M2).
        const v = input.value.trim() === "" ? NaN : Number(input.value);
        if (Number.isFinite(v)) apply(v);
        else refresh();
      });
      return input;
    };
    const step = (max - min) / 20;
    callout.replaceChildren(
      button("−", `Lower, by ${step}`, () => set(current().at, Math.max(min, current().value - step))),
      field(`value, from ${min} to ${max}`, () => current().value, min, max, (value) => set(current().at, value), "value"),
      button("+", `Higher, by ${step}`, () => set(current().at, Math.min(max, current().value + step))),
      field("at, seconds", () => current().at, 0, record.length, (at) => set(at, current().value), "at"),
      Object.assign(document.createElement("span"), { className: "unit", textContent: "s", ariaHidden: "true" }),
      button("trash", "Delete", () => {
        removeChosenPoint();
        updateUndo();
        scroller.focus({ preventScroll: true });
      }, "delete"),
    );
    placeCallout();
    return true;
  };
  /** The callout over its point: above it, or below it near the lane's top; hidden while the point is scrolled out of view. */
  const placeCallout = () => {
    const point = chosenPoint !== undefined && !chosenPoint.segment && levelsShown ? laneOf(levels(), chosenPoint.word).points[chosenPoint.index] : undefined;
    const canvas = chosenPoint && levelCanvases.find((c) => c.dataset.word === chosenPoint!.word);
    if (callout.hidden || point === undefined || canvas === undefined || canvas.clientHeight === 0 || record === undefined) {
      callout.style.visibility = "hidden";
      return;
    }
    const grid = $<HTMLElement>(".clip-grid").getBoundingClientRect();
    const lane = canvas.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    const x = track.getBoundingClientRect().left + xOf(point.at);
    const y = lane.top + yOf(chosenPoint!.word, point.value, lane.height);
    callout.style.visibility = x < view.left - 1 || x > view.right + 1 ? "hidden" : "visible";
    const w = callout.offsetWidth;
    const h = callout.offsetHeight;
    const left = Math.min(Math.max(view.left - grid.left, x - grid.left - w / 2), view.right - grid.left - w);
    const above = y - grid.top - h - 14;
    callout.style.left = `${left}px`;
    callout.style.top = `${above >= 0 ? above : y - grid.top + 14}px`;
  };
  /** Delete the points chosen together, as one Undo step. */
  const removeMany = () => {
    const it = manyNow();
    if (record === undefined || it === undefined) return;
    push(now_());
    many = undefined;
    saveLevels(withLane(levels(), it.word, removePoints(it.points, it.indexes)));
    host.say(`${it.indexes.length} points of ${plainName(it.word)} removed.`, undoAction());
    updateUndo();
  };
  /** The detail of several points chosen together: how many, one curve for all their segments, and delete. */
  const showManyDetail = (): boolean => {
    const it = manyNow();
    if (record === undefined || it === undefined) return false;
    const curves = new Set(it.indexes.map((i) => curveOf(it.points[i]!)));
    const times = it.indexes.map((i) => it.points[i]!.at);
    // Their span is in the key: dragged, the heading follows.
    const key = `many:${record.id}:${it.word}:${it.indexes.join(",")}:${Math.min(...times)}:${Math.max(...times)}`;
    const mark = () => {
      const now = manyNow();
      const shown = now === undefined ? curves : new Set(now.indexes.map((i) => curveOf(now.points[i]!)));
      for (const button of detail.querySelectorAll<HTMLButtonElement>(".curve")) button.setAttribute("aria-checked", String(shown.size === 1 && shown.has(button.dataset.curve as Curve)));
    };
    if (key === shownKey && !detail.hidden) {
      mark();
      return true;
    }
    shownKey = key;
    refreshers = [];
    const name = document.createElement("span");
    name.className = "which";
    name.style.color = wordColour(it.word);
    name.textContent = `${wordGlyph(it.word)} ${it.indexes.length} points of ${plainName(it.word)}, ${seconds(Math.min(...times))} to ${seconds(Math.max(...times))}`;
    const picker = document.createElement("div");
    picker.className = "curves";
    picker.setAttribute("role", "radiogroup");
    picker.setAttribute("aria-label", "Curve after each");
    for (const curve of CURVES) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "curve";
      button.dataset.curve = curve;
      button.setAttribute("role", "radio");
      button.innerHTML = `<svg viewBox="0 0 44 28" aria-hidden="true"><path d="${CURVE_ICONS[curve]}" stroke="currentColor" stroke-width="2" fill="none"/></svg><span class="curve-name">${CURVE_NAMES[curve]}</span>`;
      button.addEventListener("click", () => {
        const now = manyNow();
        if (now === undefined) return;
        push(now_());
        const points = setCurves(now.points, now.indexes, curve);
        many = { ...now, points };
        saveLevels(withLane(levels(), now.word, points));
        host.say(`${now.indexes.length} points of ${plainName(now.word)}: ${CURVE_NAMES[curve].toLowerCase()}.`, undoAction());
        updateUndo();
      });
      picker.append(button);
    }
    const del = document.createElement("button");
    del.type = "button";
    del.className = "delete";
    del.textContent = `Delete ${it.indexes.length}`;
    del.addEventListener("click", () => {
      removeMany();
      scroller.focus({ preventScroll: true });
    });
    detail.hidden = false;
    detail.replaceChildren(name, picker, del);
    mark();
    reveal();
    return true;
  };
  /** The chosen segment's detail: its curve, one of five, and its two ends. */
  const showCurveDetail = (word: string, index: number): boolean => {
    const points = laneOf(levels(), word).points;
    const [a, b] = [points[index], points[index + 1]];
    if (record === undefined || a === undefined || b === undefined) {
      chosenPoint = undefined;
      return false;
    }
    // The curve is in the key: choosing a wobble shows its knobs.
    const key = `curve:${record.id}:${word}:${index}:${curveOf(a)}`;
    const mark = () => {
      const now = laneOf(levels(), word).points[index];
      for (const button of detail.querySelectorAll<HTMLButtonElement>(".curve")) button.setAttribute("aria-checked", String(now !== undefined && curveOf(now) === button.dataset.curve));
    };
    if (key === shownKey && !detail.hidden) {
      mark();
      // A handle dragged on the lane: the chips follow.
      refreshers.forEach((refresh) => refresh());
      return true;
    }
    shownKey = key;
    refreshers = [];
    const name = document.createElement("span");
    name.className = "which";
    name.style.color = wordColour(word);
    name.textContent = `${wordGlyph(word)} ${plainName(word)} from ${seconds(a.at)} to ${seconds(b.at)}`;
    const picker = document.createElement("div");
    picker.className = "curves";
    picker.setAttribute("role", "radiogroup");
    picker.setAttribute("aria-label", "Curve");
    for (const curve of CURVES) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "curve";
      button.dataset.curve = curve;
      button.setAttribute("role", "radio");
      button.innerHTML = `<svg viewBox="0 0 44 28" aria-hidden="true"><path d="${CURVE_ICONS[curve]}" stroke="currentColor" stroke-width="2" fill="none"/></svg><span class="curve-name">${CURVE_NAMES[curve]}</span>`;
      button.addEventListener("click", () => {
        const now = laneOf(levels(), word).points;
        if (now[index] === undefined || curveOf(now[index]!) === curve) return;
        push(now_());
        saveLevels(withLane(levels(), word, setCurve(now, index, curve)));
        host.say(`${plainName(word)} from ${seconds(now[index]!.at)}: ${CURVE_NAMES[curve].toLowerCase()}.`, undoAction());
        updateUndo();
      });
      picker.append(button);
    }
    detail.hidden = false;
    detail.replaceChildren(name, picker, ...(curveOf(a) === "wobble" ? [wobbleKnobs(word, index)] : []));
    mark();
    reveal();
    return true;
  };
  /**
   * A number as a chip (docs/mockups/lane-controls.html): dragged sideways to
   * change it, the whole range across about 240 px; typed after a tap or
   * Enter; stepped with the arrow keys. `set` is given each new value as it
   * goes, rounded to the step; `done` once at the end of a change, with what
   * shows, for Undo and to say it.
   */
  const slideChip = (spec: {
    className: string;
    label: string;
    spoken: string;
    min: number;
    max: number;
    step: number;
    value: () => number;
    set: (v: number) => void;
    done: (shown: string) => void;
  }) => {
    const { min, max, step } = spec;
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = spec.className;
    chip.setAttribute("role", "slider");
    chip.setAttribute("aria-label", spec.spoken);
    chip.setAttribute("aria-valuemin", String(min));
    chip.setAttribute("aria-valuemax", String(max));
    chip.title = `${spec.label}: drag sideways, or tap to type`;
    const name = Object.assign(document.createElement("span"), { textContent: spec.label });
    const shown = document.createElement("b");
    chip.append(name, shown);
    const decimals = step < 0.1 ? 2 : step < 1 ? 1 : 0;
    const refresh = () => {
      const v = spec.value();
      shown.textContent = String(+v.toFixed(decimals));
      chip.setAttribute("aria-valuenow", String(v));
    };
    refresh();
    refreshers.push(refresh);
    const set = (v: number) => {
      const next = +Math.min(max, Math.max(min, Math.round(v / step) * step)).toFixed(decimals);
      if (next === spec.value()) return;
      spec.set(next);
      refresh();
    };
    const done = () => spec.done(shown.textContent ?? "");
    const perStep = Math.max(3, 240 / ((max - min) / step));
    let drag: { id: number; x: number; from: number; moved: boolean } | undefined;
    chip.addEventListener("pointerdown", (event) => {
      if (drag !== undefined || chip.querySelector("input")) return;
      drag = { id: event.pointerId, x: event.clientX, from: spec.value(), moved: false };
      chip.setPointerCapture(event.pointerId);
    });
    chip.addEventListener("pointermove", (event) => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < MOVED) return;
      if (!drag.moved) chip.classList.add("live");
      drag.moved = held = true;
      set(drag.from + Math.round(dx / perStep) * step);
    });
    const lift = (event: PointerEvent) => {
      if (drag?.id !== event.pointerId) return;
      const it = drag;
      drag = undefined;
      chip.classList.remove("live");
      settle();
      if (it.moved) done();
      else if (event.type === "pointerup") type();
    };
    chip.addEventListener("pointerup", lift);
    chip.addEventListener("pointercancel", lift);
    // Tapped (or Enter): a field in its place, to type the number.
    const type = () => {
      const input = Object.assign(document.createElement("input"), { type: "number", inputMode: "decimal", min: String(min), max: String(max), step: String(step), value: shown.textContent ?? "" });
      input.setAttribute("aria-label", `${spec.spoken}, from ${min} to ${max}`);
      let closed = false;
      const close = (keep: boolean) => {
        if (closed) return;
        closed = true;
        const v = input.value.trim() === "" ? NaN : Number(input.value);
        input.replaceWith(shown);
        if (keep && Number.isFinite(v)) {
          set(v);
          done();
        }
        chip.focus();
      };
      input.addEventListener("keydown", (event) => {
        event.stopPropagation();
        if (event.key === "Enter") close(true);
        else if (event.key === "Escape") close(false);
      });
      input.addEventListener("click", (event) => event.stopPropagation());
      input.addEventListener("blur", () => close(true));
      shown.replaceWith(input);
      input.focus();
      input.select();
    };
    chip.addEventListener("keydown", (event) => {
      if (chip.querySelector("input")) return;
      const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[event.key];
      if (by !== undefined) {
        event.preventDefault();
        event.stopPropagation();
        set(spec.value() + by * step);
        done();
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        event.stopPropagation();
        type();
      }
    });
    return { chip, refresh };
  };
  /**
   * A wobble's knobs, as a row of chips (docs/mockups/lane-controls.html):
   * each a number dragged sideways to change it, typed after a tap, or
   * stepped with the arrow keys. A drag is one change for Undo, kept as it
   * goes so the line and the scene follow it. The handles on the lane do the
   * same; the chips are the way in where a handle is hidden.
   */
  const wobbleKnobs = (word: string, index: number): HTMLElement => {
    const box = document.createElement("div");
    box.className = "wobble-knobs";
    const now = () => laneOf(levels(), word).points;
    for (const [knob, range] of Object.entries(WOBBLE_KNOBS) as [keyof Wobble, (typeof WOBBLE_KNOBS)[keyof Wobble]][]) {
      let pushed: Before | undefined;
      const { chip } = slideChip({
          ...range,
          className: "wobble-knob",
          spoken: `Wobble ${range.label.toLowerCase()}`,
          value: () => wobbleOf(now()[index] ?? { at: 0, value: 0 })[knob],
          set: (next) => {
            const points = now();
            if (points[index] === undefined) return;
            if (pushed === undefined) pushed = push(now_());
            saveLevels(withLane(levels(), word, setWobble(points, index, { [knob]: next })));
            updateUndo();
          },
          done: (shown) => {
            if (pushed === undefined) return;
            unpush(pushed);
            pushed = undefined;
            host.say(`${plainName(word)}'s wobble: ${range.label.toLowerCase()} ${shown}.`, undoAction());
          },
        });
      chip.dataset.knob = knob;
      box.append(chip);
    }
    return box;
  };
  /**
   * The chosen mark's callout, over it on its lane, as a level point's: its
   * name, its times in one line, its strength as a chip and a bin. Its length
   * shows on the lane already, so its times are a field only while an edge is
   * worked on, by a drag or a touch on it, or after the times are tapped
   * (the owner's report, step 152).
   */
  const markCallout = document.createElement("div");
  markCallout.className = "point-callout mark-callout";
  markCallout.setAttribute("role", "group");
  markCallout.hidden = true;
  $<HTMLElement>(".clip-grid").append(markCallout);
  let markKey = "";
  /** Which of the chosen mark's times is a field: the edge being worked on, or both; none, the one line. */
  let markEdge: "start" | "end" | "at" | "both" | undefined;
  const showMarkCallout = (index: number, mark: Mark) => {
    const it = record!;
    markCallout.hidden = false;
    const shape = isSpan(mark) ? "span" : "moment";
    const key = `mark:${it.id}:${index}:${shape}:${mark.word}:${markEdge ?? ""}`;
    if (key === markKey) {
      refreshers.forEach((refresh) => refresh());
      placeMarkCallout();
      return;
    }
    markKey = key;
    refreshers = [];
    markCallout.classList.toggle("both", markEdge === "both");
    const current = () => record!.marks[index] ?? mark;
    const apply = (changes: Parameters<typeof setMark>[2]) => {
      const marks = setMark(record!.marks, index, changes, record!.length);
      if (marks === undefined) {
        const tried = { ...current(), ...changes } as Mark;
        host.say(checkMarks([tried], record!.length)[0] ?? "That would overlap another mark.");
        markKey = "";
        showDetail();
        return;
      }
      change(marks);
    };
    markCallout.setAttribute("aria-label", plainName(mark.word));
    const parts: HTMLElement[] = [];
    // Its name only in the one line: a field takes its room.
    if (markEdge === undefined) {
      const name = Object.assign(document.createElement("span"), { className: "which", textContent: `${wordGlyph(mark.word)} ${labelOf(mark.word)}` });
      name.style.color = wordColour(mark.word);
      parts.push(name);
    }
    if (markEdge === undefined) {
      // Its times in one line: a tap makes them fields.
      const times = Object.assign(document.createElement("button"), { type: "button", className: "times" });
      const text = () => {
        const m = current();
        return isSpan(m) ? `${m.start.toFixed(2)}–${m.end.toFixed(2)} s` : `${m.at.toFixed(2)} s`;
      };
      const refresh = () => {
        times.textContent = text();
        times.setAttribute("aria-label", `${isSpan(current()) ? "From and to" : "At"}, ${text()}: tap to type`);
      };
      refresh();
      refreshers.push(refresh);
      times.addEventListener("click", () => {
        markEdge = isSpan(current()) ? "both" : "at";
        showDetail();
        markCallout.querySelector<HTMLInputElement>("input")?.focus();
      });
      parts.push(times);
    } else {
      const field = (label: "from" | "to" | "at", value: () => number, set: (v: number) => void) => {
        const input = Object.assign(document.createElement("input"), { type: "number", inputMode: "decimal", step: "0.01", min: "0", max: String(it.length), className: "time" });
        input.setAttribute("aria-label", `${label}, seconds`);
        const refresh = () => {
          if (document.activeElement !== input) input.value = value().toFixed(2);
        };
        refresh();
        refreshers.push(refresh);
        input.addEventListener("keydown", (event) => {
          event.stopPropagation();
          if (event.key === "Escape") {
            markEdge = undefined;
            showDetail();
            scroller.focus({ preventScroll: true });
          }
        });
        input.addEventListener("change", () => {
          // An emptied or unreadable field changes nothing: it shows the value again (46.M2).
          const v = input.value.trim() === "" ? NaN : Number(input.value);
          if (Number.isFinite(v)) set(v);
          else refresh();
        });
        const name = Object.assign(document.createElement("span"), { className: "unit", textContent: label, ariaHidden: "true" });
        parts.push(name, input);
        // One "s" after the last time.
        if (label !== "from" || markEdge === "start") parts.push(Object.assign(document.createElement("span"), { className: "unit", textContent: "s", ariaHidden: "true" }));
      };
      const m = current();
      if (isSpan(m)) {
        if (markEdge !== "end") field("from", () => (current() as SpanMark).start, (start) => apply({ start }));
        if (markEdge !== "start") field("to", () => (current() as SpanMark).end, (end) => apply({ end }));
      } else field("at", () => (current() as MomentMark).at, (at) => apply({ at }));
    }
    let pushed: Before | undefined;
    // A build-up and a drag have none: their rise and path are in the pane.
    if (has(mark.word, "strength")) parts.push(
      slideChip({
        className: "strength-chip",
        label: "strength",
        spoken: "Strength",
        min: 0,
        max: 1,
        step: 0.05,
        value: () => current().strength,
        set: (strength) => {
          const marks = setMark(record!.marks, index, { strength }, record!.length);
          if (marks === undefined) return;
          if (pushed === undefined) pushed = push(now_());
          drag(marks);
          updateUndo();
        },
        done: (shown) => {
          if (pushed === undefined) return;
          unpush(pushed);
          pushed = undefined;
          host.say(`${plainName(current().word)}'s strength ${shown}.`, undoAction());
        },
      }).chip,
    );
    const bin = Object.assign(document.createElement("button"), { type: "button", className: "delete", innerHTML: iconMarkup("trash") });
    bin.setAttribute("aria-label", `Delete this ${plainName(mark.word)}`);
    bin.title = "Delete";
    bin.addEventListener("click", () => {
      remove(index);
      scroller.focus({ preventScroll: true });
    });
    parts.push(bin);
    markCallout.replaceChildren(...parts);
    placeMarkCallout();
  };
  /** The mark's callout over the part of it in view: above its lane, over the wave. */
  const placeMarkCallout = () => {
    const mark = chosen !== undefined ? record?.marks[chosen] : undefined;
    if (markCallout.hidden || mark === undefined || record === undefined) return;
    const lane = (isSpan(mark) ? spanCanvas : momentCanvas).getBoundingClientRect();
    if (lane.height === 0) return;
    const left0 = track.getBoundingClientRect().left;
    const grid = $<HTMLElement>(".clip-grid").getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    const [a, b] = isSpan(mark) ? [mark.start, mark.end] : [mark.at, mark.at];
    const x0 = Math.max(view.left, left0 + xOf(a));
    const x1 = Math.min(view.right, left0 + xOf(b));
    markCallout.style.visibility = x1 < view.left - 1 || x0 > view.right + 1 ? "hidden" : "visible";
    const x = markEdge === "start" ? left0 + xOf(a) : markEdge === "end" ? left0 + xOf(b) : (x0 + x1) / 2;
    const w = markCallout.offsetWidth;
    const h = markCallout.offsetHeight;
    const left = Math.min(Math.max(view.left - grid.left, x - grid.left - w / 2), view.right - grid.left - w);
    const above = lane.top - grid.top - h - 6;
    markCallout.style.left = `${Math.max(0, left)}px`;
    // On a phone the lane is on the wave itself: at its top, off the pane under it.
    markCallout.style.top = `${above >= 0 ? above : phone.matches ? 4 : lane.bottom - grid.top + 6}px`;
  };
  const showDetail = () => {
    callout.hidden = true;
    markCallout.hidden = true;
    if (recording !== undefined) {
      detail.hidden = true;
      detail.replaceChildren();
      shownKey = "";
      return;
    }
    if (showPointDetail()) return;
    if (showManyDetail()) return;
    if (chosen === undefined && showFollowDetail()) return;
    const mark = record !== undefined && chosen !== undefined ? record.marks[chosen] : undefined;
    detail.hidden = true;
    detail.replaceChildren();
    shownKey = "";
    if (mark === undefined || record === undefined) {
      markKey = "";
      markEdge = undefined;
      return;
    }
    if (calloutOpen) showMarkCallout(chosen!, mark);
  };

  // ---- Drawing --------------------------------------------------------------

  const fit = (canvas: HTMLCanvasElement) => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    const g = canvas.getContext("2d")!;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, h);
    return { g, w, h };
  };
  /**
   * A lane's canvas is only as wide as what shows, and stays there as the
   * lanes scroll under it (CSS: sticky); it is drawn as if it were the whole
   * lane, moved along. So zoomed in, a drag redraws a screen, not a song.
   */
  const fitLane = (canvas: HTMLCanvasElement) => {
    const shown = `${scroller.clientWidth}px`;
    if (canvas.style.width !== shown) canvas.style.width = shown;
    const { g, h } = fit(canvas);
    g.translate(-scroller.scrollLeft, 0);
    return { g, w: width(), h };
  };
  /** What an empty lane takes, drawn in it dashed where it shows: a beat, a hold with its handles, or a line through points. */
  const ghost = (g: CanvasRenderingContext2D, h: number, what: "beat" | "hold" | "point", colour: string = SHAPE_COLOURS[what === "beat" ? "moment" : what === "hold" ? "span" : "level"]) => {
    const x = scroller.scrollLeft + scroller.clientWidth / 2;
    g.save();
    g.strokeStyle = g.fillStyle = colour;
    g.globalAlpha = 0.6;
    g.lineWidth = 1.5;
    g.setLineDash([4, 4]);
    g.beginPath();
    if (what === "beat") {
      g.moveTo(x, 6);
      g.lineTo(x, h - 16);
      g.moveTo(x - 7, h - 4);
      g.lineTo(x + 7, h - 4);
      g.lineTo(x, h - 16);
      g.closePath();
    } else if (what === "hold") {
      g.rect(x - 60, 6, 120, h - 12);
      g.fillRect(x - 60, 6, 3, h - 12);
      g.fillRect(x + 57, 6, 3, h - 12);
    } else {
      g.moveTo(x - 70, h * 0.75);
      g.lineTo(x, h * 0.3);
      g.lineTo(x + 70, h * 0.6);
    }
    g.stroke();
    g.setLineDash([]);
    // A plus on it: a touch adds one.
    const [px, py] = what === "beat" ? [x + 20, h / 2] : what === "hold" ? [x, h / 2] : [x, h * 0.3];
    g.beginPath();
    g.arc(px, py, 9, 0, 2 * Math.PI);
    g.globalAlpha = 1;
    g.fillStyle = "#1c1f30";
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(px - 4, py);
    g.lineTo(px + 4, py);
    g.moveTo(px, py - 4);
    g.lineTo(px, py + 4);
    g.stroke();
    g.restore();
  };
  /**
   * Scroll so `t` shows, when zoomed (46.L1): the cursor to the middle, the
   * playhead to near the left, as a page turns.
   */
  const keepInView = (t: number, head: boolean) => {
    const x = xOf(t);
    const { scrollLeft: left, clientWidth: w } = scroller;
    if (x >= left && x <= left + w) return;
    scroller.scrollLeft = head ? x - w * 0.1 : x - w / 2;
  };
  /** The play the playhead last followed, and whether it showed then: it is followed only while in view. */
  let followed: { play: object; shown: boolean } | undefined;
  /** The playhead and the cursor, over the part of the lanes in view. */
  const drawHead = () => {
    if (record === undefined || width() === 0) return;
    placeCallout();
    placeMarkCallout();
    fillEditor.place();
    drawPath();
    const playing = player.playing(record.id);
    if (playing !== undefined && recording !== undefined) {
      const grew = recording.down !== undefined && playing.position() > recording.heard;
      recording.heard = playing.position();
      // A hold grows to the playhead.
      if (grew) showTaken();
    }
    // A play of the selection stops at its end.
    if (playing !== undefined && playTo?.play === playing && playing.position() >= playTo.at) {
      playTo = undefined;
      host.stop(record);
      return;
    }
    const icon = playing === undefined ? "play" : "stop";
    if (playButton.querySelector<HTMLElement>(".icon")!.dataset.face !== icon) setTool(playButton, icon, playing === undefined ? "Play" : "Stop");
    if (playing !== undefined) {
      const at = playing.position();
      // A new play is brought into view; after that it is followed across the edge, unless scrolled away from.
      const inView = () => xOf(at) >= scroller.scrollLeft && xOf(at) <= scroller.scrollLeft + scroller.clientWidth;
      if (followed?.play !== playing || (followed.shown && !inView())) keepInView(at, true);
      followed = { play: playing, shown: inView() };
    }
    const [w, h] = [scroller.clientWidth, scroller.clientHeight];
    if (headCanvas.style.width !== `${w}px` || headCanvas.style.height !== `${h}px`) {
      headCanvas.style.width = `${w}px`;
      headCanvas.style.height = `${h}px`;
    }
    const { g } = fit(headCanvas);
    const left = scroller.scrollLeft;
    // While trimming, what is outside the handles: dimmed over every lane, there to widen into.
    if (retrimming) {
      g.fillStyle = "#07080fb8";
      const [a, b] = [xOf(edges().start) - left, xOf(edges().end) - left];
      if (a > 0) g.fillRect(0, 0, a, h);
      if (b < w) g.fillRect(b, 0, w - b, h);
    }
    if (playing !== undefined) {
      g.fillStyle = "#fff";
      g.fillRect(xOf(playing.position()) - left - 1, 0, 2, h);
    }
    if (document.activeElement === scroller) {
      g.fillStyle = "#ffffff80";
      for (let y = 0; y < h; y += 6) g.fillRect(xOf(cursor) - left - 0.5, y, 1, 3);
    }
    // The time markers: a dashed line through every lane, a flag at the top.
    for (const m of record.markers ?? []) {
      const x = xOf(m) - left;
      if (x < -8 || x > w + 8) continue;
      g.fillStyle = "#ffd35a90";
      for (let y = 0; y < h; y += 8) g.fillRect(x - 0.5, y, 1, 5);
      g.fillStyle = "#ffd35a";
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 8, 4);
      g.lineTo(x, 8);
      g.fill();
    }
    // The alignment guide: a dashed line through the wave and the lanes at the
    // chosen mark or point, with its time, so it can be lined up with the sound.
    const at = guideAt();
    if (at !== undefined) {
      const x = xOf(at) - left;
      g.fillStyle = "#ffffffb0";
      for (let y = 0; y < h; y += 7) g.fillRect(x - 0.75, y, 1.5, 4);
      // A point's height too, as it is dragged.
      const point = chosenPoint === undefined || chosenPoint.segment ? undefined : laneOf(levels(), chosenPoint.word).points[chosenPoint.index];
      const text = point === undefined ? seconds(at) : `${seconds(at)} · ${point.value.toFixed(2)}`;
      g.font = "500 10px ui-monospace, Menlo, monospace";
      const tw = g.measureText(text).width + 8;
      const tx = Math.min(Math.max(x + 4, 0), w - tw);
      g.fillStyle = "#000c";
      g.fillRect(tx, 1, tw, 14);
      g.fillStyle = "#fff";
      g.fillText(text, tx + 4, 11);
    }
  };
  /** The time of the chosen mark (a hold's edge in hand, or its start) or level point, if any. */
  const guideAt = (): number | undefined => {
    if (record === undefined) return undefined;
    if (chosenPoint !== undefined) return laneOf(levels(), chosenPoint.word).points[chosenPoint.index]?.at;
    const mark = chosen === undefined ? undefined : record.marks[chosen];
    return mark === undefined ? undefined : isSpan(mark) ? (markEdge === "end" ? mark.end : mark.start) : mark.at;
  };

  /**
   * Every lane previewed on the wave (the owner's ask: see where things line
   * up): beats as lines, holds as a band along the bottom, levels as a line.
   * With a lane in focus, the others are faint; recording, taps and holds are both being made.
   */
  const preview = (g: CanvasRenderingContext2D, h: number) => {
    if (record === undefined) return;
    const dim = (word: string) => (job === "lanes" && word !== focus && recording === undefined ? 0.3 : 0.8);
    for (const mark of record.marks) {
      g.globalAlpha = dim(mark.word);
      g.fillStyle = wordColour(mark.word);
      if (isSpan(mark) && mark.rise !== undefined) {
        g.strokeStyle = g.fillStyle;
        g.lineWidth = 1.6;
        trace(g, mark.word, riseLane(mark), h, [xOf(mark.start), xOf(mark.end)]);
        g.stroke();
      } else if (isSpan(mark)) g.fillRect(xOf(mark.start), h - (moves(mark.word) ? 16 : 8), xOf(mark.end) - xOf(mark.start), 6);
      else {
        const x = xOf(mark.at);
        g.fillRect(x - 1, 0, 2, h);
        g.beginPath();
        g.moveTo(x - 5, h);
        g.lineTo(x + 5, h);
        g.lineTo(x, h - 8);
        g.fill();
      }
    }
    for (const lane of record.levels ?? []) {
      if (lane.points.length === 0) continue;
      g.globalAlpha = dim(lane.word);
      g.strokeStyle = wordColour(lane.word);
      g.lineWidth = 1.6;
      trace(g, lane.word, lane.points, h);
      g.stroke();
    }
    g.globalAlpha = 1;
  };

  // ---- The phone's tools and lanes (docs/signals-plan.md, step 5) -----------

  const chips = [...container.querySelectorAll<HTMLButtonElement>(".chip:not(.more-chip)")];
  const moreChip = $<HTMLButtonElement>(".more-chip");
  moreChip.addEventListener("click", () => {
    allOf = record?.id;
    draw();
  });
  const heardLine = $<HTMLElement>(".heard-line");
  /** The inputs a sound uses: those it marks, and its drawn lanes. */
  const usedWords = (it: SoundRecord) => [...new Set([...it.marks.flatMap((m) => givenBy(m.word)), ...(it.levels ?? []).filter((l) => l.points.length > 0).map((l) => l.word)])];
  /** The chips as they are: the one in hand, how many marks each lane has, and who hears what is in hand. */
  const showChips = () => {
    const inHand = job === "wave" ? "" : focus;
    for (const chip of chips) {
      const word = chip.dataset.word!;
      chip.setAttribute("aria-checked", String(word === inHand));
      if (word === "" || record === undefined) continue;
      const marks = record.marks.filter((mark) => mark.word === word && inSight(mark)).length;
      chip.querySelector("em")!.textContent = marks > 0 ? `${marks}` : laneOf(levels(), word).points.length > 0 ? "✓" : "";
    }
    if (record === undefined) return;
    const words = job === "wave" ? usedWords(record) : givenBy(focus);
    const by = host.heardBy(words).map(({ label }) => label);
    // A lane with nothing on it says so over its Edit.
    const bareLane = inHand !== "" && !record.marks.some((mark) => mark.word === inHand) && laneOf(levels(), inHand).points.length === 0;
    heardLine.textContent = words.length === 0 ? "" : bareLane ? `No ${plainName(inHand)} in this sound yet`
      : by.length === 0 ? "Heard by nothing" : `Heard by ${by.join(", ")}`;
  };
  /** Put `word`'s lane in focus: the moment or span lane edits it, or its level lane shows. */
  const setFocus = (word: string) => {
    // A lane opens to be looked at: touching it changes nothing until Edit.
    if (editing && word !== focus) setEditing(false);
    focus = word;
    const shape = shapeOf(word);
    if (shape === "moment") laneMoment = word;
    else if (shape === "span") laneSpan = word;
    else {
      if (rises(word)) laneSpan = word;
      if (!levelsShown) showLevels(true);
    }
    container.dataset.shape = laneKind(word);
    showChips();
    for (const canvas of levelCanvases) canvas.classList.toggle("focus", canvas.dataset.word === word);
    $<HTMLElement>(".lane-name.moment-name").innerHTML = `${glyph(laneMoment)} ${labelOf(laneMoment)}`;
    $<HTMLElement>(".lane-name.span-name").innerHTML = `${glyph(laneSpan)} ${labelOf(laneSpan)}`;
    // A chosen mark or point of another input is let go of.
    const mark = chosen === undefined ? undefined : record?.marks[chosen];
    if (mark !== undefined && mark.word !== word) chosen = undefined;
    if (fillEditor.chosen() !== undefined && fillEditor.chosen()!.word !== word) fillEditor.choose(undefined);
    fillEditor.disarm();
    if (chosenPoint !== undefined && chosenPoint.word !== word) chosenPoint = undefined;
    showWand(word);
    showAdd(word);
    updateUndo();
    showDetail();
    draw();
  };
  for (const chip of chips) chip.addEventListener("click", () => {
    const word = chip.dataset.word!;
    // A recording plays along with its lane until it ends.
    if (word === "" && recording !== undefined) return;
    if (word === "") return setJob("wave");
    if (job === "wave") setJob("lanes");
    setFocus(word);
  });
  const setJob = (next: Job) => {
    if (editing) setEditing(false);
    setRetrimming(false);
    job = next;
    container.dataset.tool = next;
    if (next === "lanes") setFocus(focus);
    else if (next !== "") {
      letGo();
    }
    showChips();
    draw();
  };
  phone.addEventListener("change", () => setJob(phone.matches ? "wave" : ""));
  /**
   * The waveform to draw, and what it is over: the sound's own peaks, or, for
   * a part on its own, peaks read from its samples, as a few of a long
   * sound's would be coarse. The sound's own until those are read.
   */
  let partWave: { bytes: Blob; start: number; end: number; peaks?: readonly number[] } | undefined;
  const waveform = (): { peaks: readonly number[]; over: Part } => {
    const it = record!;
    const whole = { peaks: it.peaks, over: { start: 0, end: it.length } };
    if (retrimming || it.part === undefined) return whole;
    const { start, end } = it.part;
    if (partWave === undefined || partWave.bytes !== it.bytes || partWave.start !== start || partWave.end !== end) {
      const wanted: NonNullable<typeof partWave> = { bytes: it.bytes, start, end };
      partWave = wanted;
      host.buffer(it).then((buffer) => {
        if (partWave !== wanted) return;
        const rate = buffer.sampleRate;
        wanted.peaks = peaksOf(monoSamples(buffer, it.length).subarray(Math.round(start * rate), Math.round(end * rate)));
        draw();
      }, () => {});
    }
    return partWave.peaks?.length ? { peaks: partWave.peaks, over: { start, end } } : whole;
  };
  const draw = () => {
    if (record === undefined) return;
    showSurfaced();
    if (width() === 0) return;
    {
      const { g, w, h } = fitLane(waveCanvas);
      // A second's tick along the top, labelled where there is room.
      g.fillStyle = "#ffffff40";
      g.font = "10px system-ui, sans-serif";
      const seen = view();
      const long = seen.end - seen.start;
      const every = long / (w / 60) > 1 ? Math.ceil(long / (w / 60)) : long > 4 ? 1 : 0.5;
      const [from, to] = [scroller.scrollLeft, scroller.scrollLeft + scroller.clientWidth];
      for (let t = Math.ceil(seen.start / every) * every; t <= seen.end; t += every) {
        if (xOf(t) < from - 40 || xOf(t) > to) continue;
        g.fillRect(xOf(t), 0, 1, 5);
        g.fillText(`${+t.toFixed(1)}`, xOf(t) + 3, 10);
      }
      g.fillStyle = "#9aa3d6";
      const { peaks, over } = waveform();
      const x0 = xOf(over.start);
      const bar = (xOf(over.end) - x0) / peaks.length;
      const middle = h / 2 + 5;
      for (let i = Math.max(0, Math.floor((from - x0) / bar)); i < Math.min(peaks.length, (to - x0) / bar); i++) {
        const half = Math.max(0.5, peaks[i]! * (h / 2 - 8));
        g.fillRect(x0 + i * bar, middle - half, Math.max(1, bar - 0.5), half * 2);
      }
      preview(g, h);
      // What a trim would leave out is dimmed (while trimming, over every lane: drawHead); the selection is tinted; a handle at each of its ends.
      const { start, end } = edges();
      if (handled()) {
      const [a, b] = [xOf(start), xOf(end)];
      if (!retrimming) {
        g.fillStyle = "#0e0f18c0";
        g.fillRect(0, 0, a, h);
        g.fillRect(b, 0, w - b, h);
      }
      if (selection !== undefined) {
        g.fillStyle = "#8a9aff26";
        g.fillRect(a, 0, b - a, h);
      }
      g.fillStyle = "#ffd35a";
      for (const [x, inward] of [[a, 1], [b, -1]] as const) {
        const edge = Math.min(w - 3, Math.max(0, inward === 1 ? x : x - 3));
        g.fillRect(edge, 0, 3, h);
        // A tab to grab, pointing inward.
        g.beginPath();
        g.moveTo(edge + (inward === 1 ? 3 : 0), h / 2 - 12);
        g.lineTo(edge + (inward === 1 ? 11 : -8), h / 2);
        g.lineTo(edge + (inward === 1 ? 3 : 0), h / 2 + 12);
        g.fill();
      }
      }
    }
    {
      const { g, h } = fitLane(momentCanvas);
      fillEditor.drawLane(g, laneMoment, h);
      if (!record.marks.some((mark) => !isSpan(mark) && mark.word === laneMoment && inSight(mark)) && editable()) ghost(g, h, "beat");
      for (const [i, mark] of record.marks.entries()) {
        if (isSpan(mark)) continue;
        const x = xOf(mark.at);
        g.fillStyle = SHAPE_COLOURS.moment;
        // Another moment input's marks show faintly, to line up with; only the lane's own are edited.
        g.globalAlpha = (0.4 + 0.6 * mark.strength) * (mark.word === laneMoment ? 1 : 0.25);
        g.fillRect(x - 1, 0, 2, h);
        g.beginPath();
        g.moveTo(x - 7, h - 4);
        g.lineTo(x + 7, h - 4);
        g.lineTo(x, h - 16);
        g.fill();
        g.globalAlpha = 1;
        if (i === chosen) {
          g.strokeStyle = "#fff";
          g.lineWidth = 2;
          g.strokeRect(x - 9, 2, 18, h - 4);
        }
      }
    }
    {
      const { g, h } = fitLane(spanCanvas);
      fillEditor.drawLane(g, laneSpan, h);
      if (!record.marks.some((mark) => isSpan(mark) && mark.word === laneSpan && inSight(mark)) && opened === undefined && editable()) ghost(g, h, "hold", wordColour(laneSpan));
      for (const [i, mark] of record.marks.entries()) {
        if (!isSpan(mark)) continue;
        const [a, b] = [xOf(mark.start), xOf(mark.end)];
        const own = mark.word === laneSpan ? 1 : 0.25;
        // A build-up shows its rise on the wave, so its region is only tinted.
        g.fillStyle = wordColour(mark.word);
        g.globalAlpha = (mark.rise === undefined ? 0.25 + 0.35 * mark.strength : 0.14) * own;
        g.fillRect(a, 6, b - a, h - 12);
        g.globalAlpha = own;
        // Handles at both ends.
        g.fillRect(a, 6, 3, h - 12);
        g.fillRect(b - 3, 6, 3, h - 12);
        g.globalAlpha = 1;
        if (i === chosen) {
          g.strokeStyle = "#fff";
          g.lineWidth = 2;
          g.strokeRect(a + 1, 5, b - a - 2, h - 10);
        }
      }
      if (opened !== undefined) {
        g.fillStyle = wordColour(laneSpan) + "60";
        g.fillRect(Math.min(xOf(opened), xOf(cursor)), 10, Math.abs(xOf(cursor) - xOf(opened)), h - 20);
      }
    }
    if (!strengthCanvas.hidden) drawPane();
    if (!fillCanvas.hidden) fillEditor.drawPane();
    drawHead();
    if (!levelsShown) return;
    for (const canvas of levelCanvases) {
      const word = canvas.dataset.word!;
      const { g, w, h } = fitLane(canvas);
      const colour = wordColour(word);
      const { min } = rangeOfWord(word);
      // The resting line: 0, at the bottom of a level and the middle of a direction.
      g.fillStyle = "#ffffff20";
      g.fillRect(0, yOf(word, 0, h) - 0.5, w, 1);
      const points = laneOf(levels(), word).points;
      // The other build-ups, faint: a touch on one takes it in hand.
      const inHand = rises(word) ? riseIn(record.marks, word) : -1;
      g.strokeStyle = colour;
      g.globalAlpha = 0.45;
      g.lineWidth = 2;
      for (const [i, mark] of rises(word) ? record.marks.entries() : []) {
        if (i === inHand || mark.word !== word || !isSpan(mark) || !inSight(mark)) continue;
        trace(g, word, riseLane(mark), h, [xOf(mark.start), xOf(mark.end)]);
        g.stroke();
      }
      g.globalAlpha = 1;
      if (points.length === 0) {
        if (editable()) ghost(g, h, "point");
      } else {
        const chosenHere = chosenPoint?.word === word ? chosenPoint : undefined;
        const lit = chosenHere?.segment && points[chosenHere.index + 1] !== undefined ? [points[chosenHere.index]!, points[chosenHere.index + 1]!] : undefined;
        // While a handle is dragged, the line as it was, faint and dashed, to compare.
        if (shaping?.word === word && shaping.moved) {
          trace(g, word, laneOf(lanesOf(shaping.before), word).points, h);
          g.setLineDash([3, 3]);
          g.strokeStyle = "#ffffff50";
          g.lineWidth = 1.5;
          g.stroke();
          g.setLineDash([]);
        }
        // The chosen segment, lit behind the line, and the rest of the line dimmed, so the one being shaped stands out.
        if (lit !== undefined) {
          g.save();
          g.beginPath();
          g.rect(xOf(lit[0]!.at), 0, xOf(lit[1]!.at) - xOf(lit[0]!.at), h);
          g.clip();
          g.fillStyle = "#ffffff08";
          g.fillRect(0, 0, w, h);
          trace(g, word, points, h);
          g.strokeStyle = "#ffffff30";
          g.lineWidth = 7;
          g.stroke();
          trace(g, word, points, h);
          g.strokeStyle = colour;
          g.lineWidth = 2.5;
          g.stroke();
          g.restore();
        }
        trace(g, word, points, h);
        g.strokeStyle = colour;
        g.globalAlpha = lit === undefined ? 1 : 0.4;
        g.lineWidth = 2;
        g.stroke();
        g.globalAlpha = 1;
        // Under a level, filled down to its rest.
        const [left, right] = reachOf(word);
        g.lineTo(right, yOf(word, min < 0 ? 0 : min, h));
        g.lineTo(left, yOf(word, min < 0 ? 0 : min, h));
        g.closePath();
        g.fillStyle = colour + "30";
        g.fill();
        // A diamond half way along each segment, to choose its curve.
        for (let i = 0; i + 1 < points.length; i++) {
          const [mx, my] = middleOf(word, points[i]!, points[i + 1]!, h);
          const on = chosenHere?.segment === true && chosenHere.index === i;
          g.beginPath();
          g.moveTo(mx, my - 6);
          g.lineTo(mx + 6, my);
          g.lineTo(mx, my + 6);
          g.lineTo(mx - 6, my);
          g.closePath();
          g.fillStyle = on ? "#fff" : "#12131f";
          g.fill();
          g.strokeStyle = on ? "#fff" : colour;
          g.lineWidth = 1.5;
          g.stroke();
        }
        const group = manyNow()?.word === word ? manyNow()!.indexes : [];
        points.forEach((p, i) => {
          const on = (chosenHere !== undefined && !chosenHere.segment && chosenHere.index === i) || group.includes(i);
          g.beginPath();
          g.arc(xOf(p.at), yOf(word, p.value, h), on ? 7 : 5.5, 0, Math.PI * 2);
          g.fillStyle = on ? "#fff" : colour;
          g.fill();
          g.strokeStyle = "#12131f";
          g.lineWidth = 2;
          g.stroke();
        });
      }
      drawWobble(g, word, w, h, colour);
      // A box being dragged out, to choose the points inside it.
      if (box?.word === word) {
        g.setLineDash([4, 3]);
        g.strokeStyle = "#ffffffb0";
        g.lineWidth = 1;
        g.fillStyle = "#ffffff14";
        const [bx, by, bw, bh] = [Math.min(box.x0, box.x1), Math.min(box.y0, box.y1), Math.abs(box.x1 - box.x0), Math.abs(box.y1 - box.y0)];
        g.fillRect(bx, by, bw, bh);
        g.strokeRect(bx + 0.5, by + 0.5, bw, bh);
        g.setLineDash([]);
      }
    }
  };

  /**
   * The chosen wobble's envelope, dashed either side of its centre line, and its
   * two handles: the crest (◆, cycles and depth) and the tail (●, damping). While
   * one is dragged, its numbers float above it.
   */
  const drawWobble = (g: CanvasRenderingContext2D, word: string, w: number, h: number, colour: string) => {
    const it = wobbleAt(word, h);
    if (it === undefined) return;
    const { a, b } = it;
    const wob = wobbleOf(a);
    const { min, max } = rangeOfWord(word);
    const y = (v: number) => yOf(word, Math.min(max, Math.max(min, v)), h);
    g.setLineDash([4, 4]);
    g.strokeStyle = "#ffffff55";
    g.lineWidth = 1;
    for (const sign of [1, -1]) {
      g.beginPath();
      for (let k = 0; k <= 60; k++) {
        const f = k / 60;
        const centre = a.value + (b.value - a.value) * ease("wobble", f);
        const reach = wob.depth * Math.exp(-wob.damping * f) * (1 - f ** 6);
        const [px, py] = [xOf(a.at + (b.at - a.at) * f), y(centre + sign * reach)];
        if (k === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();
    }
    g.setLineDash([]);
    const held = shaping?.word === word ? shaping.handle : undefined;
    if (it.crest !== undefined) {
      const [cx, cy] = it.crest;
      const r = held === "crest" ? 10 : 8;
      g.beginPath();
      g.moveTo(cx, cy - r);
      g.lineTo(cx + r, cy);
      g.lineTo(cx, cy + r);
      g.lineTo(cx - r, cy);
      g.closePath();
      g.fillStyle = held === "crest" ? "#fff" : colour;
      g.fill();
      g.strokeStyle = "#12131f";
      g.lineWidth = 2;
      g.stroke();
    }
    if (it.tail !== undefined) {
      const [tx, ty] = it.tail;
      g.beginPath();
      g.arc(tx, ty, held === "tail" ? 9 : 7, 0, Math.PI * 2);
      g.fillStyle = held === "tail" ? "#fff" : "#12131f";
      g.fill();
      g.strokeStyle = colour;
      g.lineWidth = 2.5;
      g.stroke();
    }
    const at = held === undefined ? undefined : it[held];
    if (at === undefined) return;
    const text = held === "crest" ? `depth ${wob.depth.toFixed(2)} · ${wob.cycles} cycles` : `damping ${wob.damping.toFixed(1)}`;
    g.font = "600 12px ui-monospace, Menlo, monospace";
    const tw = g.measureText(text).width + 14;
    const bx = Math.min(Math.max(2, at[0] - tw / 2), w - tw - 2);
    // Above the handle, or below it near the top, clear of the finger.
    const by = at[1] - 46 >= 2 ? at[1] - 46 : at[1] + 22;
    g.fillStyle = "#e9ecf5";
    g.beginPath();
    g.roundRect(bx, by, tw, 22, 6);
    g.fill();
    g.fillStyle = "#10121c";
    g.fillText(text, bx + 7, by + 15);
  };

  const updateUndo = () => {
    const busy = record === undefined || recording !== undefined;
    undoButton.disabled = busy || (undos.get(record!.id)?.length ?? 0) === 0;
    redoButton.disabled = busy || (redos.get(record!.id)?.length ?? 0) === 0;
    trimButton.disabled = busy;
    silenceButton.disabled = busy;
    clearButton.disabled = busy || !hasEdits(record!);
    clearLaneButton.disabled = busy || !laneFilled();
    roving();
  };

  setJob(job);
  new ResizeObserver(() => draw()).observe(scroller);
  scroller.addEventListener("focus", () => drawHead());
  scroller.addEventListener("blur", () => drawHead());
  scroller.addEventListener("scroll", () => draw(), { passive: true });

  /** What "Heard by" and the hidden list last showed, so a drag does not rebuild them each move (46.L7). */
  let drivesShown = "";
  let listShown = "";
  let shownMarks: readonly Mark[] | undefined;
  let shownLevels: readonly LevelLane[] | undefined;

  return {
    titleTools,
    show(next) {
      const switched = next?.id !== record?.id;
      if (recording !== undefined && record !== undefined && (switched || (recording.started && player.playing(record.id) === undefined))) {
        // Another sound chosen, or this one stopped from the list: the recording ends here.
        const old = record;
        finish();
        // It was kept, and shown with what was played: `next` is from before.
        if (!switched && record !== old) return;
        if (switched) host.stop(old);
      }
      if (switched && record !== undefined) {
        // Leaving a sound: its cut audio goes for good, and the steps before the last trim with it.
        const stack = undos.get(record.id) ?? [];
        let last = stack.length - 1;
        while (last >= 0 && stack[last]!.audio === undefined) last--;
        stack.splice(0, last + 1);
        redos.delete(record.id);
      }
      // Another sound opens on what it plays.
      if (switched) setRetrimming(false);
      record = next;
      container.hidden = next === undefined;
      if (next === undefined) return;
      loopToggle.setAttribute("aria-pressed", String(next.loop ?? false));
      if (switched) {
        if (editing) setEditing(false);
        calloutOpen = false;
        stopGlide();
        selection = undefined;
        playTo = undefined;
        chosenPoint = undefined;
        if (((next.levels ?? []).length > 0 || next.marks.some((mark) => rises(mark.word))) && !levelsShown) showLevels(true);
        chosen = undefined;
        fillEditor.choose(undefined);
        opened = undefined;
        cursor = 0;
        resetView();
        // Another sound opens on its wave, nothing in hand.
        if (job !== "") setJob("wave");
      }
      // Trimmed, or a trim undone: another part shows, from its start to its end.
      else if (spanned !== `${view().start} ${view().end}`) {
        stopGlide();
        resetView();
      }
      if (chosen !== undefined && (next.marks[chosen] === undefined || !inSight(next.marks[chosen]!))) chosen = undefined;
      $<HTMLElement>(".wave-name").textContent = next.name;
      // A sound is broadcast: every entity that listens to its marks hears it (docs/signals-plan.md).
      const uses = usedWords(next);
      const heard = host.heardBy(uses).map(({ label }) => label);
      showChips();
      const drivesNow = uses.length === 0 ? "" : `Heard by ${heard.length === 0 ? "nothing" : heard.join(", ")}`;
      if (drivesNow !== drivesShown) {
        drivesShown = drivesNow;
        drives.textContent = drivesNow;
      }
      if (next.marks !== shownMarks || next.levels !== shownLevels) {
        shownMarks = next.marks;
        shownLevels = next.levels;
        const listNow = JSON.stringify([next.marks, next.levels]);
        if (listNow !== listShown) {
          listShown = listNow;
          list.replaceChildren(
            ...inOrder(next.marks).map((i) => {
              const item = document.createElement("li");
              item.textContent = describe(next.marks[i]!);
              return item;
            }),
            ...(next.levels ?? []).map((lane) => {
              const item = document.createElement("li");
              const range = `from ${lane.points.reduce((m, p) => Math.min(m, p.value), Infinity).toFixed(2)} to ${lane.points.reduce((m, p) => Math.max(m, p.value), -Infinity).toFixed(2)}`;
              // Each point, where there are few enough to read; a followed lane's many, as a range (50.L4).
              const points = lane.points.length <= 24 ? `: ${lane.points.map((p) => `${p.value.toFixed(2)} at ${p.at.toFixed(2)} s`).join(", ")}` : "";
              item.textContent = `${plainName(lane.word)}: ${lane.points.length} point${lane.points.length === 1 ? "" : "s"}, ${range}${points}`;
              return item;
            }),
          );
        }
      }
      // A sound trimmed elsewhere, or a selection outside it after an undo.
      if (selection !== undefined && !(within(selection.start) && within(selection.end))) selection = undefined;
      showSelection();
      updateUndo();
      showDetail();
      draw();
    },
    showLive(next) {
      if (next.id !== record?.id) return;
      record = next;
      showDetail();
      draw();
    },
    draw,
    drawHead,
  };
}
