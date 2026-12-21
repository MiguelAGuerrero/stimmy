// Even out (docs/mockups/even-out.html, screens 2 and 3): every sound, imported
// or made, made to feel like one set, on request. Each is measured as ears
// hear it (LUFS, web/sources/loudness.ts) and given one gain toward the level
// the set meets at: its middle, or lower where a sound's peak allows it no
// lift, so they truly match (`meetingOf`). A slider on each keeps a sound
// softer or louder than that, and no gain takes a peak past −1 dB.
//
// Before and after side by side (the owner: "a before and after that are side
// by side rather than viewed off from each other"): the overview is two
// columns of bars on one scale, Before and After, the level they meet at
// marked in both; each sound's row is two halves, each its own ▶ and bar; the
// set plays before or after; Tame shows the sound before over the sound after.
//
// A sound with a part far louder than the rest of it (rain with a thunder
// clap) offers Tame: its own page, where that part alone is brought down by a
// smooth dip (web/sources/tame.ts). Kept, the sound is measured again and the
// gains suggested again: with its peak lower, it may be lifted further.
//
// Apply keeps each gain and dip with its sound, applied as it plays: the file
// is never changed, and its marks, what the scene feels, stay as they were.
//
// It fills the screen on a phone and stands at the right on a larger one, as
// the synthesizer does, and is styled as it is: a sheet of two pages, each a
// sheet by the sheet contract (ui/shell.ts).

import type { SoundRecord } from "../audio/store.ts";
import { partOf } from "../sources/trim.ts";
import { headroomOf, LEAST, loudnessOf, meetingOf, MOST, peakOf, spreadOf, STEP, suggest, decibels, amplitude, type Measure } from "../sources/loudness.ts";
import { applyDip, dipAt, findDip, LONG_ENOUGH, partsOf, TAME, TAME_RANGE, type DipPoint, type Tame } from "../sources/tame.ts";
import { icon } from "./icons.ts";
import { sheet } from "./shell.ts";

export interface EvenOutHooks {
  /** The sounds to even out: all of them, imported and made, in the list's order. */
  sounds(): readonly SoundRecord[];
  /** A sound's name as the list shows it ("knock 2"). */
  label(id: string): string;
  /** A sound's audio, decoded and cut to its length: as in the file, without its dip. */
  buffer(record: SoundRecord): Promise<AudioBuffer>;
  /** Play `sound` once from its start, its gain and dip as given (in place of its own); `ended` is told when it ends by itself. */
  hear(sound: SoundRecord, ended: () => void): void;
  stop(record: SoundRecord): void;
  /** Where a sound's newest voice is, in the file's seconds, if one plays. */
  position(id: string): number | undefined;
  /** Keep these gains (dB) and dips, by sound. */
  apply(changes: ReadonlyMap<string, { gain: number; dip: readonly DipPoint[] | undefined }>): void;
  /** The sheet closed: focus goes back to the panel. */
  closed(): void;
}

export interface EvenOut {
  open(): void;
  close(): void;
  isOpen(): boolean;
}

/** Before, as each sound plays now; after, as it will. */
type Side = "before" | "after";

/** The longest stretch of each sound Play the set plays, in seconds: enough to hear it beside the next. */
const SET_TASTE = 1.8;
/** The gap between sounds in Play the set, in seconds. */
const SET_GAP = 0.15;
/** The tame page's waveforms: columns across, and each one's height, in its own units. */
const WAVE = { w: 300, h: 90, middle: 50, half: 36 };

/** A gain as said: "+5.5 dB", "−3.0 dB", "0.0 dB". */
const gainText = (gain: number) => `${gain > 0 ? "+" : gain < 0 ? "−" : ""}${Math.abs(gain).toFixed(1)} dB`;
/** A level as said, with a true minus sign. */
const dbText = (db: number) => `${db < 0 ? "−" : ""}${Math.abs(db).toFixed(1)}`;
const seconds = (t: number) => `${t.toFixed(1)} s`;
const sameDip = (a: readonly DipPoint[] | undefined, b: readonly DipPoint[] | undefined) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);

/** One sound in the sheet: as measured, as it plays now, and the gain and dip it will have. */
interface Row {
  readonly record: SoundRecord;
  /** As it plays now: with its own dip. */
  readonly measureNow: Measure;
  /** As it will play: with `dip`. */
  measure: Measure;
  /** Its gain now, in dB. */
  readonly now: number;
  /** Its gain after Apply. */
  gain: number;
  held: boolean;
  /** Whether its slider was moved here: a suggestion made again leaves it be. */
  moved: boolean;
  /** Its dip after Apply. */
  dip: readonly DipPoint[] | undefined;
  /** The settings its dip was last found with, here. */
  tame: Tame;
  /** How many parts Tame would bring down, found as the sheet opened; 0 when it is too short or even. */
  readonly loud: number;
  readonly element: HTMLLIElement;
}

/** A sound's gain as kept: a number from LEAST to MOST, or 0. */
export const gainOf = (record: Pick<SoundRecord, "gain">): number => {
  const gain = record.gain;
  return typeof gain === "number" && Number.isFinite(gain) ? Math.max(LEAST, Math.min(MOST, gain)) : 0;
};

/** The channels of `part` of `buffer`, from its start, as views. */
const channelsOf = (buffer: AudioBuffer, start: number, end: number) => {
  const from = Math.floor(start * buffer.sampleRate);
  const to = Math.min(buffer.length, Math.ceil(end * buffer.sampleRate));
  return Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c).subarray(from, to));
};

/** One side of a row: its ▶, its name, its bar and its level. */
const halfMarkup = (side: Side) => `
  <button type="button" class="half ${side}" data-side="${side}">
    <span class="half-top"><span class="half-icon"></span><span class="half-name">${side === "before" ? "Before" : "After"}</span><span class="half-level"></span></span>
    <span class="bar"><i></i><b class="meet"></b></span>
  </button>`;

export function createEvenOut(hooks: EvenOutHooks): EvenOut {
  const root = document.createElement("section");
  root.className = "synth even-out";
  root.hidden = true;
  root.setAttribute("aria-label", "Even out the sounds");
  root.innerHTML = `
    <div class="even-page set-page">
      <div class="synth-top">
        <button type="button" class="back">‹ Sounds</button>
        <span class="synth-title">Even out <small class="count"></small></span>
      </div>
      <div class="synth-body set-body">
        <h4>Loudness <span class="aside spread" aria-live="polite"></span></h4>
        <div class="even-overview" aria-hidden="true"></div>
        <div class="set-play">
          <button type="button" class="set-side" data-side="before" aria-pressed="false"><span class="set-icon"></span>Play the set before</button>
          <button type="button" class="set-side" data-side="after" aria-pressed="false"><span class="set-icon"></span>Play the set after</button>
        </div>
        <p class="synth-hint meet-note"></p>
        <h4>Each sound <span class="aside">tap Before, then After</span></h4>
        <ul class="even-rows"></ul>
        <p class="synth-hint">Only what you hear changes: the file stays as it is, and its marks move the scene as before. A gain never takes a sound's peak past −1 dB, so nothing clips: a sound held back by its peak can be tamed, then lifted further.</p>
      </div>
      <div class="even-foot">
        <button type="button" class="suggested">Suggested</button>
        <button type="button" class="apply">Apply</button>
      </div>
    </div>
    <div class="even-page tame-page" hidden>
      <div class="synth-top">
        <button type="button" class="back tame-back">‹ Even out</button>
        <span class="synth-title tame-title"></span>
      </div>
      <div class="synth-body tame-body">
        <div class="tame-side before">
          <button type="button" class="half-play" data-side="before"><span class="half-icon"></span>Before</button>
          <div class="tame-wave"><svg viewBox="0 0 ${WAVE.w} ${WAVE.h}" preserveAspectRatio="none" aria-hidden="true"></svg><span class="len"></span><span class="head" hidden></span></div>
        </div>
        <div class="tame-side after">
          <button type="button" class="half-play" data-side="after"><span class="half-icon"></span>After</button>
          <div class="tame-wave"><svg viewBox="0 0 ${WAVE.w} ${WAVE.h}" preserveAspectRatio="none" aria-hidden="true"></svg><span class="len"></span><span class="head" hidden></span></div>
        </div>
        <p class="synth-hint">Above, as it is; below, as it will play, the dip in amber: flat at the top where nothing changes. Both are drawn on one scale.</p>
        <h4>Tame loud parts <span class="aside">only where a part sticks out</span></h4>
        <label class="knob"><span>Louder than the rest by</span><input type="range" class="above" min="${TAME_RANGE.above.min}" max="${TAME_RANGE.above.max}" step="${TAME_RANGE.above.step}"><output class="above-out"></output></label>
        <label class="knob"><span>Bring it down</span><input type="range" class="amount" min="${TAME_RANGE.amount.min}" max="${TAME_RANGE.amount.max}" step="${TAME_RANGE.amount.step}"><output class="amount-out"></output></label>
        <ul class="tame-parts" aria-live="polite"></ul>
        <p class="synth-hint">Each dip ramps in and out over about a tenth of a second, so the part sounds calmer rather than cut. The quiet parts are never raised, so their noise is not either.</p>
      </div>
      <div class="even-foot">
        <button type="button" class="tame-none">Leave it</button>
        <button type="button" class="apply tame-keep">Keep</button>
      </div>
    </div>`;
  document.body.append(root);
  const $ = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  sheet(root, null);
  const setPage = $<HTMLElement>(".set-page");
  const tamePage = $<HTMLElement>(".tame-page");
  sheet(setPage, $<HTMLElement>(".set-body"));
  sheet(tamePage, $<HTMLElement>(".tame-body"));
  const list = $<HTMLUListElement>(".even-rows");
  const overview = $<HTMLElement>(".even-overview");
  const applyButton = $<HTMLButtonElement>(".set-page .apply");

  /** Measures kept while a sound's audio, part and dip are the same, so opening again is quick. */
  const measured = new Map<string, { bytes: Blob; start: number; end: number; dip: readonly DipPoint[] | undefined; measure: Measure; loud: number }>();
  let rows: Row[] = [];
  /** The level the set meets at, in LUFS. */
  let meeting: number | undefined;
  /** Each time the sheet opens, so a measuring still going for an earlier opening stops. */
  let opening = 0;

  /** `record` measured with `dip` (its own unless said), and how many parts Tame would find in it as it is in the file. */
  const measure = async (record: SoundRecord, dip = record.dip): Promise<{ measure: Measure; loud: number }> => {
    const { start, end } = partOf(record);
    const kept = measured.get(record.id);
    const same = kept !== undefined && kept.bytes === record.bytes && kept.start === start && kept.end === end;
    if (same && sameDip(kept.dip, dip)) return kept;
    const buffer = await hooks.buffer(record);
    const raw = channelsOf(buffer, start, end);
    const channels = dip === undefined ? raw : applyDip(raw, buffer.sampleRate, dip, start);
    const fresh = {
      measure: { loudness: loudnessOf(channels, buffer.sampleRate), peak: peakOf(channels) },
      loud: same ? kept.loud : partsOf(findDip(raw, buffer.sampleRate, TAME, start)).length,
    };
    measured.set(record.id, { bytes: record.bytes, start, end, dip, ...fresh });
    return fresh;
  };

  /** A row's level on one side, in LUFS: as it plays now, or as it will. */
  const levelOf = (row: Row, side: Side) => (side === "before" ? row.measureNow.loudness + row.now : row.measure.loudness + row.gain);
  const audible = () => rows.filter((row) => Number.isFinite(row.measure.loudness) && Number.isFinite(row.measureNow.loudness));
  /** The scale every bar is drawn on: a few dB past the quietest and the loudest of either side. */
  const scale = () => {
    const levels = audible().flatMap((row) => [levelOf(row, "before"), levelOf(row, "after")]);
    if (meeting !== undefined) levels.push(meeting);
    const lo = Math.floor((Math.min(...levels) - 6) / 6) * 6;
    const hi = Math.ceil((Math.max(...levels) + 1) / 6) * 6;
    return (v: number) => Math.max(0, Math.min(100, ((v - lo) / Math.max(hi - lo, 1)) * 100));
  };

  // ---- Hearing ------------------------------------------------------------

  /** What plays: one sound on one side, or the set on one side, one after another. */
  let heard: { row: Row; side: Side; timer?: number } | undefined;
  let setSide: Side | undefined;
  let setTimer: number | undefined;
  const stopHearing = () => {
    window.clearTimeout(setTimer);
    setTimer = undefined;
    setSide = undefined;
    if (heard !== undefined) {
      window.clearTimeout(heard.timer);
      hooks.stop(heard.row.record);
      heard = undefined;
    }
    showPlaying();
  };
  /** Play `row` once, as it is (`before`) or as it will be (`after`), or as `as` says (a dip being tried). */
  const hearOne = (row: Row, side: Side, then?: () => void, taste?: number, as?: { gain: number; dip: readonly DipPoint[] | undefined }) => {
    if (heard !== undefined) {
      window.clearTimeout(heard.timer);
      hooks.stop(heard.row.record);
    }
    const now: { row: Row; side: Side; timer?: number } = { row, side };
    heard = now;
    const done = () => {
      if (heard !== now) return;
      heard = undefined;
      showPlaying();
      then?.();
    };
    const sound = as ?? (side === "after" ? { gain: row.gain, dip: row.dip } : { gain: row.now, dip: row.record.dip });
    const { dip: _dip, ...plain } = row.record;
    hooks.hear({ ...plain, gain: sound.gain, ...(sound.dip === undefined ? {} : { dip: sound.dip }) }, done);
    if (taste !== undefined) {
      now.timer = window.setTimeout(() => {
        if (heard !== now) return;
        hooks.stop(row.record);
        done();
      }, taste * 1000);
    }
    showPlaying();
  };
  for (const button of root.querySelectorAll<HTMLButtonElement>(".set-side")) {
    button.addEventListener("click", () => {
      const side = button.dataset.side as Side;
      if (setSide === side) return stopHearing();
      stopHearing();
      const playable = audible();
      if (playable.length === 0) return;
      setSide = side;
      const next = (i: number) => {
        if (setSide !== side) return;
        if (i >= playable.length) return stopHearing();
        hearOne(playable[i]!, side, () => (setTimer = window.setTimeout(() => next(i + 1), SET_GAP * 1000)), SET_TASTE);
      };
      next(0);
    });
  }
  const playIcon = (holder: Element, on: boolean) => {
    const slot = holder.querySelector(".half-icon, .set-icon")!;
    if ((slot as HTMLElement).dataset.on === String(on)) return;
    (slot as HTMLElement).dataset.on = String(on);
    slot.replaceChildren(icon(on ? "stop" : "play"));
  };
  const showPlaying = () => {
    for (const row of rows) {
      for (const half of row.element.querySelectorAll<HTMLButtonElement>(".half")) {
        const side = half.dataset.side as Side;
        const on = heard?.row === row && heard.side === side && tamed === undefined;
        playIcon(half, on);
        half.classList.toggle("on", on);
        half.setAttribute("aria-label", `${on ? "Stop" : "Play"} ${hooks.label(row.record.id)} ${side === "before" ? "as it is" : "as it will be"}`);
        half.setAttribute("aria-pressed", String(on));
      }
    }
    for (const button of root.querySelectorAll<HTMLButtonElement>(".set-side")) {
      const on = setSide === button.dataset.side;
      playIcon(button, on);
      button.setAttribute("aria-pressed", String(on));
    }
    for (const button of root.querySelectorAll<HTMLButtonElement>(".tame-page .half-play")) {
      const on = tamed !== undefined && heard?.row === tamed.row && heard.side === button.dataset.side;
      playIcon(button, on);
      button.setAttribute("aria-pressed", String(on));
    }
    if (tamed !== undefined && heard?.row === tamed.row) followHead();
  };

  // ---- The set ------------------------------------------------------------

  /** The overview: Before and After side by side, a bar per sound on one scale, the meeting level dashed in both. */
  const drawOverview = () => {
    const playable = audible();
    if (meeting === undefined || playable.length === 0) {
      overview.replaceChildren();
      return;
    }
    const x = scale();
    const column = (side: Side) => {
      const box = document.createElement("div");
      box.className = `column ${side}`;
      box.innerHTML = `<span class="column-name">${side === "before" ? "Before" : "After"}</span>`;
      for (const row of playable) {
        const line = document.createElement("div");
        line.className = "line";
        line.innerHTML = `<span class="line-name"></span><span class="bar"><i style="width:${x(levelOf(row, side)).toFixed(1)}%"></i><b class="meet" style="left:${x(meeting!).toFixed(1)}%"></b></span>`;
        line.querySelector(".line-name")!.textContent = hooks.label(row.record.id);
        box.append(line);
      }
      return box;
    };
    overview.replaceChildren(column("before"), column("after"));
    const before = spreadOf(playable.map((row) => levelOf(row, "before")));
    const after = spreadOf(playable.map((row) => levelOf(row, "after")));
    $<HTMLElement>(".spread").textContent = `apart by ${before.toFixed(0)} dB → ${after.toFixed(1)} dB`;
    const note = $<HTMLElement>(".meet-note");
    note.textContent = `The dashed line is where they meet: ${dbText(meeting)} LUFS. ${playable.some((row) => row.measure.peak > 0 && headroomOf(row.measure.peak) < 3) ? "Some sounds are already as loud as a file goes, so the rest come down to meet them: the set plays quieter, and matches." : ""}`;
  };

  const rowText = (row: Row): string => {
    if (!Number.isFinite(row.measure.loudness) || meeting === undefined) return "nothing to hear: left as it is";
    return `${row.record.made === undefined ? "imported" : "made"}${row.dip === undefined ? "" : " · tamed"} · peak ${dbText(decibels(row.measure.peak))} dB`;
  };
  const showRow = (row: Row, x = scale()) => {
    row.element.querySelector(".about")!.textContent = rowText(row);
    row.element.querySelector<HTMLElement>(".held")!.hidden = !row.held;
    for (const side of ["before", "after"] as const) {
      const half = row.element.querySelector<HTMLElement>(`.half.${side}`)!;
      const level = levelOf(row, side);
      half.querySelector<HTMLElement>(".half-level")!.textContent = Number.isFinite(level) ? `${dbText(level)}` : "–";
      half.querySelector<HTMLElement>(".bar i")!.style.width = `${Number.isFinite(level) ? x(level).toFixed(1) : 0}%`;
      const meet = half.querySelector<HTMLElement>(".bar .meet")!;
      meet.hidden = meeting === undefined;
      if (meeting !== undefined) meet.style.left = `${x(meeting).toFixed(1)}%`;
    }
    const output = row.element.querySelector<HTMLOutputElement>("output")!;
    output.textContent = gainText(row.gain);
    output.dataset.way = row.gain > 0 ? "up" : row.gain < 0 ? "down" : "";
    const input = row.element.querySelector<HTMLInputElement>("input")!;
    // As far as its peak allows, and no further.
    input.max = String(Math.max(LEAST, Math.min(MOST, headroomOf(row.measure.peak))));
    input.value = String(row.gain);
    const tame = row.element.querySelector<HTMLButtonElement>(".tame-open")!;
    const parts = row.dip === undefined ? 0 : partsOf(row.dip).length;
    tame.hidden = row.loud === 0 && parts === 0;
    tame.textContent = parts > 0 ? `Tamed: ${parts} part${parts === 1 ? "" : "s"} · Change` : `${row.loud} loud part${row.loud === 1 ? "" : "s"} · Tame`;
    tame.classList.toggle("done", parts > 0);
  };
  const changes = () => rows.filter((row) => row.gain !== row.now || !sameDip(row.dip, row.record.dip));
  const showChanged = () => {
    const changed = changes().length;
    applyButton.disabled = changed === 0;
    applyButton.textContent = changed === 0 ? "Nothing to change" : `Apply to ${changed} sound${changed === 1 ? "" : "s"}`;
  };
  /** Every row's bars, the overview and Apply: after any change, as each bar shares one scale. */
  const showAll = () => {
    const x = scale();
    rows.forEach((row) => showRow(row, x));
    drawOverview();
    showChanged();
    showPlaying();
  };

  /** Every gain not set by hand suggested again toward the meeting level, found again from what the sounds now measure. */
  const suggestAll = (all: boolean) => {
    meeting = meetingOf(rows.map((row) => row.measure));
    if (meeting === undefined) return;
    const suggestions = suggest(rows.map((row) => row.measure), meeting);
    rows.forEach((row, i) => {
      if (all || !row.moved) Object.assign(row, suggestions[i]!);
      if (all) row.moved = false;
    });
  };

  const makeRow = (record: SoundRecord, found: { measure: Measure; loud: number }): Row => {
    const element = document.createElement("li");
    element.innerHTML = `
      <div class="even-head"><span class="title"></span><small class="about"></small><small class="held" hidden>held by its peak</small></div>
      <div class="halves">${halfMarkup("before")}${halfMarkup("after")}</div>
      <div class="even-gain"><span class="gain-label">Gain</span><input type="range" min="${LEAST}" step="${STEP}"><output></output></div>
      <button type="button" class="tame-open" hidden></button>`;
    element.querySelector(".title")!.textContent = hooks.label(record.id);
    const length = partOf(record).end - partOf(record).start;
    const row: Row = { record, measureNow: found.measure, measure: found.measure, now: gainOf(record), gain: gainOf(record), held: false, moved: false, dip: record.dip, tame: TAME, loud: length >= LONG_ENOUGH ? found.loud : 0, element };
    const input = element.querySelector<HTMLInputElement>("input")!;
    input.setAttribute("aria-label", `Gain of ${hooks.label(record.id)}`);
    const silent = !Number.isFinite(found.measure.loudness);
    input.disabled = silent;
    for (const half of element.querySelectorAll<HTMLButtonElement>(".half")) {
      half.disabled = silent;
      half.addEventListener("click", () => {
        const side = half.dataset.side as Side;
        if (heard?.row === row && heard.side === side && setSide === undefined) return stopHearing();
        window.clearTimeout(setTimer);
        setSide = undefined;
        hearOne(row, side);
      });
    }
    input.addEventListener("input", () => {
      row.gain = Number(input.value);
      row.held = false;
      row.moved = true;
      showAll();
    });
    // Let go: heard as it will be, so the change is heard at once.
    input.addEventListener("change", () => hearOne(row, "after"));
    element.querySelector<HTMLButtonElement>(".tame-open")!.addEventListener("click", () => void openTame(row));
    return row;
  };

  /** Each sound measured, one after another, saying how far it has got; then the suggestions. */
  const fill = async () => {
    const mine = ++opening;
    const sounds = hooks.sounds();
    rows = [];
    meeting = undefined;
    list.replaceChildren();
    overview.replaceChildren();
    $<HTMLElement>(".meet-note").textContent = "";
    $<HTMLElement>(".count").textContent = `${sounds.length} sound${sounds.length === 1 ? "" : "s"}`;
    applyButton.disabled = true;
    applyButton.textContent = "Measuring…";
    const found: { measure: Measure; loud: number }[] = [];
    for (const [i, record] of sounds.entries()) {
      $<HTMLElement>(".spread").textContent = `measuring ${i + 1} of ${sounds.length}…`;
      let one: { measure: Measure; loud: number };
      try {
        one = await measure(record);
      } catch {
        // A sound that cannot be read is left out, as one with nothing to hear.
        one = { measure: { loudness: -Infinity, peak: 0 }, loud: 0 };
      }
      if (mine !== opening) return;
      found.push(one);
    }
    rows = sounds.map((record, i) => makeRow(record, found[i]!));
    suggestAll(true);
    list.replaceChildren(...rows.map((row) => row.element));
    showAll();
  };

  $<HTMLButtonElement>(".suggested").addEventListener("click", () => {
    suggestAll(true);
    showAll();
  });
  applyButton.addEventListener("click", () => {
    const changed = changes();
    if (changed.length === 0) return;
    hooks.apply(new Map(changed.map((row) => [row.record.id, { gain: row.gain, dip: row.dip }])));
    close();
  });

  // ---- Taming a sound (screen 3) -------------------------------------------

  /** The sound being tamed: its row, its audio as it is in the file (the part that plays), and the dip as the sliders find it. */
  let tamed: { row: Row; raw: Float32Array[]; rate: number; start: number; dip: DipPoint[] } | undefined;
  const above = $<HTMLInputElement>(".above");
  const amount = $<HTMLInputElement>(".amount");

  const openTame = async (row: Row) => {
    stopHearing();
    let buffer: AudioBuffer;
    try {
      buffer = await hooks.buffer(row.record);
    } catch {
      return;
    }
    const { start, end } = partOf(row.record);
    tamed = { row, raw: channelsOf(buffer, start, end), rate: buffer.sampleRate, start, dip: row.dip === undefined ? [] : [...row.dip] };
    above.value = String(row.tame.above);
    amount.value = String(row.tame.amount);
    // A sound not tamed yet opens with the dip the settings find; one tamed opens with its own.
    if (row.dip === undefined) tamed.dip = findDip(tamed.raw, tamed.rate, row.tame, start);
    $<HTMLElement>(".tame-title").textContent = hooks.label(row.record.id);
    for (const len of root.querySelectorAll<HTMLElement>(".tame-wave .len")) len.textContent = seconds(end - start);
    setPage.hidden = true;
    tamePage.hidden = false;
    showTame();
    $<HTMLButtonElement>(".tame-back").focus();
  };
  const closeTame = () => {
    if (tamed === undefined) return;
    const row = tamed.row;
    stopHearing();
    tamed = undefined;
    tamePage.hidden = true;
    setPage.hidden = false;
    showAll();
    row.element.querySelector<HTMLButtonElement>(".tame-open")!.focus();
  };

  /** The sound before, above, and after, below, on one scale: the dip drawn along the top of the after. */
  const drawTame = () => {
    if (tamed === undefined) return;
    const { raw, rate, start, dip } = tamed;
    const { w, middle: mid, half } = WAVE;
    const length = raw[0]?.length ?? 0;
    const per = Math.max(1, Math.floor(length / w));
    const peaks: number[] = [];
    let loudest = 1e-6;
    for (let x = 0; x < w; x++) {
      let top = 0;
      for (const channel of raw) for (let i = x * per; i < Math.min(length, (x + 1) * per); i++) top = Math.max(top, Math.abs(channel[i]!));
      peaks.push(top);
      loudest = Math.max(loudest, top);
    }
    const dipOf = (x: number) => dipAt(dip, start + ((x + 0.5) * per) / rate);
    const shape = (scaleAt: (x: number) => number) => {
      const up = peaks.map((p, x) => `${x} ${(mid - (p / loudest) * scaleAt(x) * half).toFixed(1)}`);
      const down = peaks.map((p, x) => `${x} ${(mid + (p / loudest) * scaleAt(x) * half).toFixed(1)}`).reverse();
      return `M${up.join(" L")} L${down.join(" L")} Z`;
    };
    let line = "";
    for (let x = 0; x < w; x += 2) line += `${x === 0 ? "M" : "L"}${x} ${(5 + Math.min(18, -dipOf(x)) * 0.5).toFixed(1)}`;
    const [beforeSvg, afterSvg] = root.querySelectorAll<SVGSVGElement>(".tame-wave svg");
    beforeSvg!.innerHTML = `<path d="${shape(() => 1)}" class="raw"/>`;
    afterSvg!.innerHTML = `<path d="${shape(() => 1)}" class="ghost"/><path d="${shape((x) => amplitude(dipOf(x)))}" class="tamed"/><line x1="0" x2="${w}" y1="5" y2="5" class="zero"/><path d="${line}" class="dip"/>`;
  };
  const showTame = () => {
    if (tamed === undefined) return;
    $<HTMLOutputElement>(".above-out").textContent = `${Number(above.value).toFixed(1)} dB`;
    $<HTMLOutputElement>(".amount-out").textContent = `${Math.round(Number(amount.value) * 100)}%`;
    const parts = partsOf(tamed.dip);
    const listed = $<HTMLUListElement>(".tame-parts");
    listed.replaceChildren();
    if (parts.length === 0) {
      const none = document.createElement("li");
      none.className = "none";
      none.textContent = "Nothing sticks out by that much: the sound is left as it is.";
      listed.append(none);
    }
    for (const part of parts) {
      const item = document.createElement("li");
      item.innerHTML = `<span></span><em></em>`;
      item.querySelector("span")!.textContent = `${seconds(part.start)} to ${seconds(part.end)}`;
      item.querySelector("em")!.textContent = `down ${Math.abs(part.deepest).toFixed(1)} dB`;
      listed.append(item);
    }
    $<HTMLButtonElement>(".tame-keep").textContent = parts.length === 0 ? "Keep as it is" : `Keep ${parts.length === 1 ? "the dip" : `${parts.length} dips`}`;
    drawTame();
  };
  const retame = () => {
    if (tamed === undefined) return;
    tamed.dip = findDip(tamed.raw, tamed.rate, { above: Number(above.value), amount: Number(amount.value) }, tamed.start);
    showTame();
  };
  above.addEventListener("input", retame);
  amount.addEventListener("input", retame);
  // Let go of a slider: heard as tamed, so the change is heard at once.
  for (const input of [above, amount]) input.addEventListener("change", () => {
    if (tamed !== undefined) hearOne(tamed.row, "after", undefined, undefined, { gain: 0, dip: tamed.dip });
  });

  // Each wave's ▶ plays the sound with only the dip, or none: the change heard is the tame alone, at the sound's own level.
  for (const button of root.querySelectorAll<HTMLButtonElement>(".tame-page .half-play")) {
    button.addEventListener("click", () => {
      if (tamed === undefined) return;
      const side = button.dataset.side as Side;
      if (heard?.row === tamed.row && heard.side === side) return stopHearing();
      hearOne(tamed.row, side, undefined, undefined, { gain: 0, dip: side === "after" ? tamed.dip : undefined });
    });
  }
  /** The playhead follows the sound being tamed, on the wave of the side that plays. */
  let following = false;
  const followHead = () => {
    if (following) return;
    following = true;
    const heads = [...root.querySelectorAll<HTMLElement>(".tame-wave .head")];
    const tick = () => {
      const side = tamed !== undefined && heard?.row === tamed.row ? heard.side : undefined;
      const position = side === undefined ? undefined : hooks.position(tamed!.row.record.id);
      if (tamed === undefined || side === undefined || position === undefined) {
        for (const head of heads) head.hidden = true;
        following = false;
        return;
      }
      const { start, end } = partOf(tamed.row.record);
      heads.forEach((head, i) => {
        head.hidden = (i === 0) !== (side === "before");
        head.style.left = `${((position - start) / Math.max(end - start, 1e-6)) * 100}%`;
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  /** Keep (or leave) the dip: the sound is measured again with it, and the gains not set by hand suggested again. */
  const keepDip = async (dip: readonly DipPoint[] | undefined) => {
    if (tamed === undefined) return;
    const row = tamed.row;
    row.dip = dip === undefined || dip.length === 0 ? undefined : dip;
    row.tame = { above: Number(above.value), amount: Number(amount.value) };
    try {
      row.measure = (await measure(row.record, row.dip)).measure;
    } catch {
      // Measured as it was: the gain stays.
    }
    // Tamed, it is quieter and its peak lower: where the set meets moves, as opening again would give.
    row.moved = false;
    suggestAll(false);
    closeTame();
  };
  $<HTMLButtonElement>(".tame-keep").addEventListener("click", () => void keepDip(tamed?.dip));
  $<HTMLButtonElement>(".tame-none").addEventListener("click", () => void keepDip(undefined));
  $<HTMLButtonElement>(".tame-back").addEventListener("click", closeTame);

  // ---- Opening and closing --------------------------------------------------

  const close = () => {
    if (root.hidden) return;
    opening++;
    stopHearing();
    tamed = undefined;
    tamePage.hidden = true;
    setPage.hidden = false;
    root.hidden = true;
    hooks.closed();
  };
  $<HTMLButtonElement>(".set-page .back").addEventListener("click", close);
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (tamed !== undefined) closeTame();
    else close();
  });

  return {
    open() {
      root.hidden = false;
      void fill();
      $<HTMLButtonElement>(".set-page .back").focus();
    },
    close,
    isOpen: () => !root.hidden,
  };
}
