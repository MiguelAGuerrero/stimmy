// Even out (docs/mockups/even-out.html, screens 2 and 3): the imported sounds
// made to feel like one set, on request. Each is measured as ears hear it
// (LUFS, web/sources/loudness.ts) and given one gain toward the set's middle;
// a slider on each keeps a sound softer or louder than that, and no gain takes
// a peak past −1 dB. Before plays the sounds as they are now, After as they
// will be; Play the set plays them one after another.
//
// A sound with a part far louder than the rest of it (rain with a thunder
// clap) offers Tame: its own page, where that part alone is brought down by a
// smooth dip (web/sources/tame.ts), heard before and after, the dip drawn over
// the waveform. Kept, the sound is measured again and its gain suggested
// again: with its peak lower, it may be lifted further.
//
// Apply keeps each gain and dip with its sound, applied as it plays: the file
// is never changed, and its marks, what the scene feels, stay as they were.
//
// It fills the screen on a phone and stands at the right on a larger one, as
// the synthesizer does, and is styled as it is: a sheet of two pages, each a
// sheet by the sheet contract (ui/shell.ts).

import type { SoundRecord } from "../audio/store.ts";
import { partOf } from "../sources/trim.ts";
import { headroomOf, loudnessOf, middleOf, MOST, peakOf, spreadOf, STEP, suggest, decibels, amplitude, type Measure } from "../sources/loudness.ts";
import { applyDip, dipAt, findDip, LONG_ENOUGH, partsOf, TAME, TAME_RANGE, type DipPoint, type Tame } from "../sources/tame.ts";
import { icon } from "./icons.ts";
import { sheet } from "./shell.ts";

export interface EvenOutHooks {
  /** The sounds to even out: the imported ones, in the list's order. */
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

/** The longest stretch of each sound Play the set plays, in seconds: enough to hear it beside the next. */
const SET_TASTE = 1.8;
/** The gap between sounds in Play the set, in seconds. */
const SET_GAP = 0.15;
/** The tame page's waveform: columns across, and its height in its own units. */
const WAVE = { w: 300, h: 120, middle: 70, half: 46 };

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
  /** Its dip after Apply. */
  dip: readonly DipPoint[] | undefined;
  /** The settings its dip was last found with, here. */
  tame: Tame;
  /** Whether its slider was moved here: a suggestion made again leaves it be. */
  moved: boolean;
  /** How many parts Tame would bring down, found as the sheet opened; 0 when it is too short or even. */
  readonly loud: number;
  readonly element: HTMLLIElement;
}

/** A sound's gain as kept: a number within ±MOST, or 0. */
export const gainOf = (record: Pick<SoundRecord, "gain">): number => {
  const gain = record.gain;
  return typeof gain === "number" && Number.isFinite(gain) ? Math.max(-MOST, Math.min(MOST, gain)) : 0;
};

/** The channels of `part` of `buffer`, from its start, as views. */
const channelsOf = (buffer: AudioBuffer, start: number, end: number) => {
  const from = Math.floor(start * buffer.sampleRate);
  const to = Math.min(buffer.length, Math.ceil(end * buffer.sampleRate));
  return Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c).subarray(from, to));
};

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
        <button type="button" class="play-set" aria-pressed="false">Play the set</button>
      </div>
      <div class="synth-body set-body">
        <div class="seg when" role="radiogroup" aria-label="Hear them">
          <button type="button" role="radio" data-when="before">Before</button>
          <button type="button" role="radio" data-when="after">After</button>
        </div>
        <h4>Loudness <span class="aside spread" aria-live="polite"></span></h4>
        <svg class="even-chart" aria-hidden="true"></svg>
        <p class="synth-hint">Hollow: as it plays now. Filled: as it will play. The dashed line is the set's middle, the level every sound moves toward.</p>
        <h4>Each sound <span class="aside">drag to keep one softer or louder</span></h4>
        <ul class="even-rows"></ul>
        <p class="synth-hint">Only what you hear changes: the file stays as imported, and its marks move the scene as before. A gain never takes a sound's peak past −1 dB, so nothing clips: a sound held back by its peak can be tamed, then lifted further.</p>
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
        <button type="button" class="play tame-play icon-button" aria-label="Play"></button>
      </div>
      <div class="synth-body tame-body">
        <div class="seg tame-when" role="radiogroup" aria-label="Hear it">
          <button type="button" role="radio" data-tame-when="before">Before</button>
          <button type="button" role="radio" data-tame-when="after">After</button>
        </div>
        <div class="tame-wave"><svg viewBox="0 0 ${WAVE.w} ${WAVE.h}" preserveAspectRatio="none" aria-hidden="true"></svg><span class="len"></span><span class="head" hidden></span></div>
        <p class="synth-hint">Faint: as imported. Bright: as it will play. The amber line is the dip: flat at the top where nothing changes.</p>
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
  const chart = $<SVGSVGElement>(".even-chart");
  const playSet = $<HTMLButtonElement>(".play-set");
  playSet.prepend(icon("play"));
  const applyButton = $<HTMLButtonElement>(".set-page .apply");

  /** Measures kept while a sound's audio, part and dip are the same, so opening again is quick. */
  const measured = new Map<string, { bytes: Blob; start: number; end: number; dip: readonly DipPoint[] | undefined; measure: Measure; loud: number }>();
  let rows: Row[] = [];
  let middle: number | undefined;
  let when: "before" | "after" = "after";
  /** Each time the sheet opens, so a measuring still going for an earlier opening stops. */
  let opening = 0;

  /** `record` measured with `dip` (its own unless said), and how many parts Tame would find in it as imported. */
  const measure = async (record: SoundRecord, dip = record.dip): Promise<{ measure: Measure; loud: number }> => {
    const { start, end } = partOf(record);
    const kept = measured.get(record.id);
    if (kept !== undefined && kept.bytes === record.bytes && kept.start === start && kept.end === end && sameDip(kept.dip, dip)) return kept;
    const buffer = await hooks.buffer(record);
    const raw = channelsOf(buffer, start, end);
    const channels = dip === undefined ? raw : applyDip(raw, buffer.sampleRate, dip, start);
    const fresh = {
      measure: { loudness: loudnessOf(channels, buffer.sampleRate), peak: peakOf(channels) },
      loud: kept?.bytes === record.bytes && kept.start === start && kept.end === end ? kept.loud : partsOf(findDip(raw, buffer.sampleRate, TAME, start)).length,
    };
    measured.set(record.id, { bytes: record.bytes, start, end, dip, ...fresh });
    return fresh;
  };

  // ---- Hearing ------------------------------------------------------------

  /** What plays: one sound, or the set one after another. */
  let heard: { row: Row; timer?: number } | undefined;
  let setTimer: number | undefined;
  const stopHearing = () => {
    window.clearTimeout(setTimer);
    setTimer = undefined;
    if (heard !== undefined) {
      window.clearTimeout(heard.timer);
      hooks.stop(heard.row.record);
      heard = undefined;
    }
    playSet.setAttribute("aria-pressed", "false");
    showPlaying();
  };
  /** Play `row` once, at `gain` with `dip`: what Before or After says unless given. */
  const hearOne = (row: Row, then?: () => void, taste?: number, as?: { gain: number; dip: readonly DipPoint[] | undefined }) => {
    if (heard !== undefined) {
      window.clearTimeout(heard.timer);
      hooks.stop(heard.row.record);
    }
    const now: { row: Row; timer?: number } = { row };
    heard = now;
    const done = () => {
      if (heard !== now) return;
      heard = undefined;
      showPlaying();
      then?.();
    };
    const sound = as ?? (when === "after" ? { gain: row.gain, dip: row.dip } : { gain: row.now, dip: row.record.dip });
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
  playSet.addEventListener("click", () => {
    if (playSet.getAttribute("aria-pressed") === "true") return stopHearing();
    const audible = rows.filter((row) => Number.isFinite(row.measure.loudness));
    if (audible.length === 0) return;
    playSet.setAttribute("aria-pressed", "true");
    const next = (i: number) => {
      if (i >= audible.length) return stopHearing();
      hearOne(audible[i]!, () => (setTimer = window.setTimeout(() => next(i + 1), SET_GAP * 1000)), SET_TASTE);
    };
    next(0);
  });
  const showPlaying = () => {
    for (const row of rows) {
      const on = heard?.row === row && tamed === undefined;
      const button = row.element.querySelector<HTMLButtonElement>(".hear")!;
      if (button.dataset.on === String(on)) continue;
      button.dataset.on = String(on);
      button.replaceChildren(icon(on ? "stop" : "play"));
      button.setAttribute("aria-label", `${on ? "Stop" : "Play"} ${hooks.label(row.record.id)}`);
    }
    const tamePlay = $<HTMLButtonElement>(".tame-play");
    const on = tamed !== undefined && heard?.row === tamed.row;
    if (tamePlay.dataset.on !== String(on)) {
      tamePlay.dataset.on = String(on);
      tamePlay.replaceChildren(icon(on ? "stop" : "play"));
      tamePlay.setAttribute("aria-label", on ? "Stop" : "Play");
      tamePlay.setAttribute("aria-pressed", String(on));
    }
    if (on) followHead();
  };

  // ---- The set ------------------------------------------------------------

  const setWhen = (next: typeof when) => {
    when = next;
    for (const button of root.querySelectorAll<HTMLButtonElement>("[data-when]")) button.setAttribute("aria-checked", String(button.dataset.when === when));
    drawChart();
  };
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-when]")) button.addEventListener("click", () => setWhen(button.dataset.when as typeof when));

  /** The chart: a lane per sound, hollow where it plays now, filled where it will, the middle dashed. */
  const drawChart = () => {
    const audible = rows.filter((row) => Number.isFinite(row.measure.loudness) && Number.isFinite(row.measureNow.loudness));
    if (middle === undefined || audible.length === 0) {
      chart.innerHTML = "";
      chart.setAttribute("viewBox", "0 0 328 0");
      return;
    }
    const W = 328, left = 96, right = 12, top = 18, lane = 24;
    const H = top + audible.length * lane + 16;
    const nowOf = (row: Row) => row.measureNow.loudness + row.now;
    const thenOf = (row: Row) => row.measure.loudness + row.gain;
    const levels = audible.flatMap((row) => [nowOf(row), thenOf(row)]).concat(middle);
    const lo = Math.floor((Math.min(...levels) - 3) / 6) * 6;
    const hi = Math.ceil((Math.max(...levels) + 3) / 6) * 6;
    const x = (v: number) => +(left + ((v - lo) / Math.max(hi - lo, 1)) * (W - left - right)).toFixed(1);
    const parts: string[] = [];
    for (let v = lo; v <= hi; v += 6) parts.push(`<line x1="${x(v)}" x2="${x(v)}" y1="${top - 4}" y2="${H - 14}" class="grid"/><text x="${x(v)}" y="${H - 3}" class="tick">${dbText(v).replace(".0", "")}</text>`);
    parts.push(`<line x1="${x(middle)}" x2="${x(middle)}" y1="${top - 10}" y2="${H - 14}" class="middle"/><text x="${Math.min(x(middle) + 4, W - 110)}" y="${top - 6}" class="middle-label">middle ${dbText(middle)} LUFS</text>`);
    audible.forEach((row, i) => {
      const y = top + 8 + i * lane;
      const a = x(nowOf(row)), b = x(thenOf(row));
      parts.push(`<text x="4" y="${y + 3.5}" class="name"></text>`);
      parts.push(`<line x1="${a}" x2="${b}" y1="${y}" y2="${y}" class="move" opacity="${when === "after" ? 0.8 : 0.3}"/>`);
      parts.push(`<circle cx="${a}" cy="${y}" r="4.5" class="now" opacity="${when === "before" ? 1 : 0.5}"/>`);
      parts.push(`<circle cx="${b}" cy="${y}" r="4.5" class="then" opacity="${when === "after" ? 1 : 0.3}"/>`);
    });
    chart.setAttribute("viewBox", `0 0 ${W} ${H}`);
    chart.style.aspectRatio = `${W} / ${H}`;
    chart.innerHTML = parts.join("");
    // Names go in as text, never as markup.
    chart.querySelectorAll<SVGTextElement>("text.name").forEach((text, i) => {
      const name = hooks.label(audible[i]!.record.id);
      text.textContent = name.length > 14 ? `${name.slice(0, 13)}…` : name;
    });
    $<HTMLElement>(".spread").textContent = `spread ${spreadOf(audible.map(nowOf)).toFixed(0)} dB → ${spreadOf(audible.map(thenOf)).toFixed(1)} dB`;
  };

  const rowText = (row: Row): string => {
    if (!Number.isFinite(row.measure.loudness) || middle === undefined) return "nothing to hear: left as it is";
    const off = row.measure.loudness - middle;
    const where = Math.abs(off) < 0.5 ? "at the middle" : `${Math.abs(off).toFixed(1)} dB ${off > 0 ? "over" : "under"} the middle`;
    return `${where}${row.dip === undefined ? " as imported" : " once tamed"} · peak ${dbText(decibels(row.measure.peak))} dB${row.now !== 0 ? ` · now ${gainText(row.now)}` : ""}`;
  };
  const showRow = (row: Row) => {
    row.element.querySelector(".about")!.textContent = rowText(row);
    row.element.querySelector<HTMLElement>(".held")!.hidden = !row.held;
    const output = row.element.querySelector<HTMLOutputElement>("output")!;
    output.textContent = gainText(row.gain);
    output.dataset.way = row.gain > 0 ? "up" : row.gain < 0 ? "down" : "";
    const input = row.element.querySelector<HTMLInputElement>("input")!;
    // As far as its peak allows, and no further.
    input.max = String(Math.max(-MOST, Math.min(MOST, headroomOf(row.measure.peak))));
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
  const showAll = () => {
    rows.forEach(showRow);
    drawChart();
    showChanged();
    showPlaying();
  };

  /** A row's gain suggested again, for what it now measures. */
  const suggestFor = (row: Row) => {
    if (middle === undefined) return;
    Object.assign(row, suggest([row.measure], middle)[0]!);
  };

  const makeRow = (record: SoundRecord, found: { measure: Measure; loud: number }, suggestion: { gain: number; held: boolean }): Row => {
    const element = document.createElement("li");
    element.innerHTML = `
      <div class="even-head"><span class="even-name"><span class="title"></span><small class="about"></small><small class="held" hidden>held by its peak</small></span><button type="button" class="hear icon-button"></button></div>
      <div class="even-gain"><input type="range" min="${-MOST}" step="${STEP}"><output></output></div>
      <button type="button" class="tame-open" hidden></button>`;
    element.querySelector(".title")!.textContent = hooks.label(record.id);
    const row: Row = { record, measureNow: found.measure, measure: found.measure, now: gainOf(record), gain: suggestion.gain, held: suggestion.held, moved: false, dip: record.dip, tame: TAME, loud: partOf(record).end - partOf(record).start >= LONG_ENOUGH ? found.loud : 0, element };
    const input = element.querySelector<HTMLInputElement>("input")!;
    input.setAttribute("aria-label", `Gain of ${hooks.label(record.id)}`);
    const silent = !Number.isFinite(found.measure.loudness);
    input.disabled = silent;
    element.querySelector<HTMLButtonElement>(".hear")!.disabled = silent;
    input.addEventListener("input", () => {
      row.gain = Number(input.value);
      row.held = false;
      row.moved = true;
      showRow(row);
      drawChart();
      showChanged();
    });
    // Let go: heard at its new gain, so the change is heard at once.
    input.addEventListener("change", () => hearOne(row, undefined, undefined, { gain: row.gain, dip: row.dip }));
    element.querySelector<HTMLButtonElement>(".hear")!.addEventListener("click", () => {
      if (heard?.row === row) return stopHearing();
      playSet.setAttribute("aria-pressed", "false");
      window.clearTimeout(setTimer);
      hearOne(row);
    });
    element.querySelector<HTMLButtonElement>(".tame-open")!.addEventListener("click", () => void openTame(row));
    return row;
  };

  /** Each sound measured, one after another, saying how far it has got; then the suggestions. */
  const fill = async () => {
    const mine = ++opening;
    const sounds = hooks.sounds();
    rows = [];
    middle = undefined;
    list.replaceChildren();
    chart.innerHTML = "";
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
    middle = middleOf(found.map((one) => one.measure));
    const suggestions = middle === undefined ? found.map(() => ({ gain: 0, held: false })) : suggest(found.map((one) => one.measure), middle);
    rows = sounds.map((record, i) => makeRow(record, found[i]!, suggestions[i]!));
    list.replaceChildren(...rows.map((row) => row.element));
    showAll();
  };

  $<HTMLButtonElement>(".suggested").addEventListener("click", () => {
    for (const row of rows) row.moved = false;
    rows.forEach(suggestFor);
    showAll();
  });
  applyButton.addEventListener("click", () => {
    const changed = changes();
    if (changed.length === 0) return;
    hooks.apply(new Map(changed.map((row) => [row.record.id, { gain: row.gain, dip: row.dip }])));
    close();
  });

  // ---- Taming a sound (screen 3) -------------------------------------------

  /** The sound being tamed: its row, its audio as imported (the part that plays), and the dip as the sliders find it. */
  let tamed: { row: Row; raw: Float32Array[]; rate: number; start: number; dip: DipPoint[]; when: "before" | "after" } | undefined;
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
    tamed = { row, raw: channelsOf(buffer, start, end), rate: buffer.sampleRate, start, dip: row.dip === undefined ? [] : [...row.dip], when: "after" };
    above.value = String(row.tame.above);
    amount.value = String(row.tame.amount);
    // A sound not tamed yet opens with the dip the settings find; one tamed opens with its own.
    if (row.dip === undefined) tamed.dip = findDip(tamed.raw, tamed.rate, row.tame, start);
    $<HTMLElement>(".tame-title").textContent = hooks.label(row.record.id);
    $<HTMLElement>(".tame-wave .len").textContent = seconds(end - start);
    setPage.hidden = true;
    tamePage.hidden = false;
    setTameWhen("after");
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
  const setTameWhen = (next: "before" | "after") => {
    if (tamed === undefined) return;
    tamed.when = next;
    for (const button of root.querySelectorAll<HTMLButtonElement>("[data-tame-when]")) button.setAttribute("aria-checked", String(button.dataset.tameWhen === next));
    drawTame();
  };
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-tame-when]")) button.addEventListener("click", () => setTameWhen(button.dataset.tameWhen as "before" | "after"));

  /** The waveform, faint as imported and bright as tamed, with the dip drawn along the top. */
  const drawTame = () => {
    if (tamed === undefined) return;
    const { raw, rate, start, dip, when: heardAs } = tamed;
    const { w, h, middle: mid, half } = WAVE;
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
    const shape = (scale: (x: number) => number) => {
      const up = peaks.map((p, x) => `${x} ${(mid - (p / loudest) * scale(x) * half).toFixed(1)}`);
      const down = peaks.map((p, x) => `${x} ${(mid + (p / loudest) * scale(x) * half).toFixed(1)}`).reverse();
      return `M${up.join(" L")} L${down.join(" L")} Z`;
    };
    const after = heardAs === "after";
    let line = "";
    for (let x = 0; x < w; x += 2) line += `${x === 0 ? "M" : "L"}${x} ${(6 + Math.min(18, -dipOf(x)) * 0.9).toFixed(1)}`;
    $<SVGSVGElement>(".tame-wave svg").innerHTML =
      `<path d="${shape(() => 1)}" class="raw" opacity="${after ? 0.2 : 0.75}"/>` +
      (after ? `<path d="${shape((x) => amplitude(dipOf(x)))}" class="tamed"/>` : "") +
      `<line x1="0" x2="${w}" y1="6" y2="6" class="zero"/><path d="${line}" class="dip"/>`;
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
    if (tamed !== undefined) hearOne(tamed.row, undefined, undefined, { gain: 0, dip: tamed.dip });
  });

  // ▶ on the tame page plays the sound with only the dip: the change heard is the tame alone, at the sound's own level.
  $<HTMLButtonElement>(".tame-play").addEventListener("click", () => {
    if (tamed === undefined) return;
    if (heard?.row === tamed.row) return stopHearing();
    hearOne(tamed.row, undefined, undefined, { gain: 0, dip: tamed.when === "after" ? tamed.dip : undefined });
  });
  /** The playhead follows the sound being tamed while it plays. */
  let following = false;
  const followHead = () => {
    if (following) return;
    following = true;
    const head = $<HTMLElement>(".tame-wave .head");
    const tick = () => {
      const position = tamed === undefined || heard?.row !== tamed.row ? undefined : hooks.position(tamed.row.record.id);
      if (tamed === undefined || position === undefined) {
        head.hidden = true;
        following = false;
        return;
      }
      const { start, end } = partOf(tamed.row.record);
      head.hidden = false;
      head.style.left = `${((position - start) / Math.max(end - start, 1e-6)) * 100}%`;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  /** Keep (or leave) the dip: the sound is measured again with it and its gain suggested again. */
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
    // Tamed, it is quieter: the set's middle moves with it, and so does every gain not set by hand, as opening again would give.
    middle = middleOf(rows.map((one) => one.measure));
    for (const one of rows) if (!one.moved || one === row) suggestFor(one);
    row.moved = false;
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
      setWhen("after");
      void fill();
      $<HTMLButtonElement>(".set-page .back").focus();
    },
    close,
    isOpen: () => !root.hidden,
  };
}
