// Even out (docs/mockups/even-out.html, screen 2): the imported sounds made
// to feel like one set, on request. Each is measured as ears hear it (LUFS,
// web/sources/loudness.ts) and given one gain toward the set's middle; a
// slider on each keeps a sound softer or louder than that, and no gain takes a
// peak past −1 dB. Before plays the sounds as they are now, After as they
// will be; Play the set plays them one after another. Apply keeps each gain
// with its sound, applied as it plays: the file is never changed, and its
// marks, what the scene feels, stay as they were.
//
// It fills the screen on a phone and stands at the right on a larger one, as
// the synthesizer does, and is styled as it is: a sheet by the sheet contract.

import type { SoundRecord } from "../audio/store.ts";
import { partOf } from "../sources/trim.ts";
import { headroomOf, loudnessOf, middleOf, MOST, peakOf, spreadOf, STEP, suggest, decibels, type Measure } from "../sources/loudness.ts";
import { icon } from "./icons.ts";
import { sheet } from "./shell.ts";

export interface EvenOutHooks {
  /** The sounds to even out: the imported ones, in the list's order. */
  sounds(): readonly SoundRecord[];
  /** A sound's name as the list shows it ("knock 2"). */
  label(id: string): string;
  /** A sound's audio, decoded and cut to its length. */
  buffer(record: SoundRecord): Promise<AudioBuffer>;
  /** Play a sound once from its start at `gain` dB, in place of its own; `ended` is told when it ends by itself. */
  hear(record: SoundRecord, gain: number, ended: () => void): void;
  stop(record: SoundRecord): void;
  /** Keep these gains, in dB, by sound. */
  apply(gains: ReadonlyMap<string, number>): void;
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

/** A gain as said: "+5.5 dB", "−3.0 dB", "0.0 dB". */
const gainText = (gain: number) => `${gain > 0 ? "+" : gain < 0 ? "−" : ""}${Math.abs(gain).toFixed(1)} dB`;
/** A level as said, with a true minus sign. */
const dbText = (db: number) => `${db < 0 ? "−" : ""}${Math.abs(db).toFixed(1)}`;

/** One sound in the sheet: as measured, as it plays now, and the gain it will have. */
interface Row {
  readonly record: SoundRecord;
  readonly measure: Measure;
  /** Its gain now, in dB. */
  readonly now: number;
  /** Its gain after Apply. */
  gain: number;
  held: boolean;
  readonly element: HTMLLIElement;
}

/** A sound's gain as kept: a number within ±MOST, or 0. */
export const gainOf = (record: Pick<SoundRecord, "gain">): number => {
  const gain = record.gain;
  return typeof gain === "number" && Number.isFinite(gain) ? Math.max(-MOST, Math.min(MOST, gain)) : 0;
};

export function createEvenOut(hooks: EvenOutHooks): EvenOut {
  const root = document.createElement("section");
  root.className = "synth even-out";
  root.hidden = true;
  root.setAttribute("aria-label", "Even out the sounds");
  root.innerHTML = `
    <div class="synth-top">
      <button type="button" class="back">‹ Sounds</button>
      <span class="synth-title">Even out <small class="count"></small></span>
      <button type="button" class="play-set" aria-pressed="false">Play the set</button>
    </div>
    <div class="synth-body">
      <div class="seg when" role="radiogroup" aria-label="Hear them">
        <button type="button" role="radio" data-when="before">Before</button>
        <button type="button" role="radio" data-when="after">After</button>
      </div>
      <h4>Loudness <span class="aside spread" aria-live="polite"></span></h4>
      <svg class="even-chart" aria-hidden="true"></svg>
      <p class="synth-hint">Hollow: as it plays now. Filled: as it will play. The dashed line is the set's middle, the level every sound moves toward.</p>
      <h4>Each sound <span class="aside">drag to keep one softer or louder</span></h4>
      <ul class="even-rows"></ul>
      <p class="synth-hint">Only what you hear changes: the file stays as imported, and its marks move the scene as before. A gain never takes a sound's peak past −1 dB, so nothing clips.</p>
    </div>
    <div class="even-foot">
      <button type="button" class="suggested">Suggested</button>
      <button type="button" class="apply">Apply</button>
    </div>`;
  document.body.append(root);
  const $ = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  sheet(root, $<HTMLElement>(".synth-body"));
  const list = $<HTMLUListElement>(".even-rows");
  const chart = $<SVGSVGElement>(".even-chart");
  const playSet = $<HTMLButtonElement>(".play-set");
  playSet.prepend(icon("play"));
  const applyButton = $<HTMLButtonElement>(".apply");

  /** Measures kept while a sound's audio and part are the same, so opening again is quick. */
  const measured = new Map<string, { bytes: Blob; start: number; end: number; measure: Measure }>();
  let rows: Row[] = [];
  let middle: number | undefined;
  let when: "before" | "after" = "after";
  /** Each time the sheet opens, so a measuring still going for an earlier opening stops. */
  let opening = 0;

  const measure = async (record: SoundRecord): Promise<Measure> => {
    const { start, end } = partOf(record);
    const kept = measured.get(record.id);
    if (kept !== undefined && kept.bytes === record.bytes && kept.start === start && kept.end === end) return kept.measure;
    const buffer = await hooks.buffer(record);
    const from = Math.floor(start * buffer.sampleRate);
    const to = Math.min(buffer.length, Math.ceil(end * buffer.sampleRate));
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c).subarray(from, to));
    const fresh = { loudness: loudnessOf(channels, buffer.sampleRate), peak: peakOf(channels) };
    measured.set(record.id, { bytes: record.bytes, start, end, measure: fresh });
    return fresh;
  };

  // ---- Hearing ------------------------------------------------------------

  const gainHeard = (row: Row) => (when === "after" ? row.gain : row.now);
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
  const hearOne = (row: Row, then?: () => void, taste?: number) => {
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
    hooks.hear(row.record, gainHeard(row), done);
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
      const on = heard?.row === row;
      const button = row.element.querySelector<HTMLButtonElement>(".hear")!;
      if (button.dataset.on === String(on)) continue;
      button.dataset.on = String(on);
      button.replaceChildren(icon(on ? "stop" : "play"));
      button.setAttribute("aria-label", `${on ? "Stop" : "Play"} ${hooks.label(row.record.id)}`);
    }
  };

  // ---- Showing ------------------------------------------------------------

  const setWhen = (next: typeof when) => {
    when = next;
    for (const button of root.querySelectorAll<HTMLButtonElement>("[data-when]")) button.setAttribute("aria-checked", String(button.dataset.when === when));
    drawChart();
  };
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-when]")) button.addEventListener("click", () => setWhen(button.dataset.when as typeof when));

  /** The chart: a lane per sound, hollow where it plays now, filled where it will, the middle dashed. */
  const drawChart = () => {
    const audible = rows.filter((row) => Number.isFinite(row.measure.loudness));
    if (middle === undefined || audible.length === 0) {
      chart.innerHTML = "";
      chart.setAttribute("viewBox", "0 0 328 0");
      return;
    }
    const W = 328, left = 96, right = 12, top = 18, lane = 24;
    const H = top + audible.length * lane + 16;
    const levels = audible.flatMap((row) => [row.measure.loudness + row.now, row.measure.loudness + row.gain]).concat(middle);
    const lo = Math.floor((Math.min(...levels) - 3) / 6) * 6;
    const hi = Math.ceil((Math.max(...levels) + 3) / 6) * 6;
    const x = (v: number) => +(left + ((v - lo) / Math.max(hi - lo, 1)) * (W - left - right)).toFixed(1);
    const parts: string[] = [];
    for (let v = lo; v <= hi; v += 6) parts.push(`<line x1="${x(v)}" x2="${x(v)}" y1="${top - 4}" y2="${H - 14}" class="grid"/><text x="${x(v)}" y="${H - 3}" class="tick">${dbText(v).replace(".0", "")}</text>`);
    parts.push(`<line x1="${x(middle)}" x2="${x(middle)}" y1="${top - 10}" y2="${H - 14}" class="middle"/><text x="${Math.min(x(middle) + 4, W - 110)}" y="${top - 6}" class="middle-label">middle ${dbText(middle)} LUFS</text>`);
    audible.forEach((row, i) => {
      const y = top + 8 + i * lane;
      const a = x(row.measure.loudness + row.now), b = x(row.measure.loudness + row.gain);
      const name = hooks.label(row.record.id);
      const short = name.length > 14 ? `${name.slice(0, 13)}…` : name;
      parts.push(`<text x="4" y="${y + 3.5}" class="name"></text>`);
      parts.push(`<line x1="${a}" x2="${b}" y1="${y}" y2="${y}" class="move" opacity="${when === "after" ? 0.8 : 0.3}"/>`);
      parts.push(`<circle cx="${a}" cy="${y}" r="4.5" class="now" opacity="${when === "before" ? 1 : 0.5}"/>`);
      parts.push(`<circle cx="${b}" cy="${y}" r="4.5" class="then" opacity="${when === "after" ? 1 : 0.3}"/>`);
      row.element.dataset.short = short;
    });
    chart.setAttribute("viewBox", `0 0 ${W} ${H}`);
    chart.style.aspectRatio = `${W} / ${H}`;
    chart.innerHTML = parts.join("");
    // Names go in as text, never as markup.
    chart.querySelectorAll<SVGTextElement>("text.name").forEach((text, i) => (text.textContent = audible[i]!.element.dataset.short ?? ""));
    $<HTMLElement>(".spread").textContent = `spread ${spreadOf(audible.map((row) => row.measure.loudness + row.now)).toFixed(0)} dB → ${spreadOf(audible.map((row) => row.measure.loudness + row.gain)).toFixed(1)} dB`;
  };

  const rowText = (row: Row): string => {
    if (!Number.isFinite(row.measure.loudness) || middle === undefined) return "nothing to hear: left as it is";
    const off = row.measure.loudness - middle;
    const where = Math.abs(off) < 0.5 ? "at the middle" : `${Math.abs(off).toFixed(1)} dB ${off > 0 ? "over" : "under"} the middle`;
    return `${where} as imported · peak ${dbText(decibels(row.measure.peak))} dB${row.now !== 0 ? ` · now ${gainText(row.now)}` : ""}`;
  };
  const showRow = (row: Row) => {
    row.element.querySelector(".about")!.textContent = rowText(row);
    const held = row.element.querySelector<HTMLElement>(".held")!;
    held.hidden = !row.held;
    const output = row.element.querySelector<HTMLOutputElement>("output")!;
    output.textContent = gainText(row.gain);
    output.dataset.way = row.gain > 0 ? "up" : row.gain < 0 ? "down" : "";
    row.element.querySelector<HTMLInputElement>("input")!.value = String(row.gain);
  };
  const showChanged = () => {
    const changed = rows.filter((row) => row.gain !== row.now).length;
    applyButton.disabled = changed === 0;
    applyButton.textContent = changed === 0 ? "Nothing to change" : `Apply to ${changed} sound${changed === 1 ? "" : "s"}`;
  };

  const makeRow = (record: SoundRecord, measure: Measure, suggestion: { gain: number; held: boolean }): Row => {
    const element = document.createElement("li");
    element.innerHTML = `
      <div class="even-head"><span class="even-name"><span class="title"></span><small class="about"></small><small class="held" hidden>held by its peak</small></span><button type="button" class="hear icon-button"></button></div>
      <div class="even-gain"><input type="range" min="${-MOST}" step="${STEP}"><output></output></div>`;
    element.querySelector(".title")!.textContent = hooks.label(record.id);
    const row: Row = { record, measure, now: gainOf(record), gain: suggestion.gain, held: suggestion.held, element };
    const input = element.querySelector<HTMLInputElement>("input")!;
    // As far as its peak allows, and no further.
    input.max = String(Math.max(-MOST, Math.min(MOST, headroomOf(measure.peak))));
    input.setAttribute("aria-label", `Gain of ${hooks.label(record.id)}`);
    const silent = !Number.isFinite(measure.loudness);
    input.disabled = silent;
    element.querySelector<HTMLButtonElement>(".hear")!.disabled = silent;
    input.addEventListener("input", () => {
      row.gain = Number(input.value);
      row.held = false;
      showRow(row);
      drawChart();
      showChanged();
    });
    // Let go: heard at its new gain, so the change is heard at once.
    input.addEventListener("change", () => hearOne(row));
    element.querySelector<HTMLButtonElement>(".hear")!.addEventListener("click", () => {
      if (heard?.row === row) return stopHearing();
      playSet.setAttribute("aria-pressed", "false");
      window.clearTimeout(setTimer);
      hearOne(row);
    });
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
    const measures: Measure[] = [];
    for (const [i, record] of sounds.entries()) {
      $<HTMLElement>(".spread").textContent = `measuring ${i + 1} of ${sounds.length}…`;
      let found: Measure;
      try {
        found = await measure(record);
      } catch {
        // A sound that cannot be read is left out, as one with nothing to hear.
        found = { loudness: -Infinity, peak: 0 };
      }
      if (mine !== opening) return;
      measures.push(found);
    }
    middle = middleOf(measures);
    const suggestions = middle === undefined ? measures.map(() => ({ gain: 0, held: false })) : suggest(measures, middle);
    rows = sounds.map((record, i) => makeRow(record, measures[i]!, suggestions[i]!));
    list.replaceChildren(...rows.map((row) => row.element));
    rows.forEach(showRow);
    drawChart();
    showChanged();
    showPlaying();
  };

  $<HTMLButtonElement>(".suggested").addEventListener("click", () => {
    if (middle === undefined) return;
    suggest(rows.map((row) => row.measure), middle).forEach((suggestion, i) => Object.assign(rows[i]!, suggestion));
    rows.forEach(showRow);
    drawChart();
    showChanged();
  });
  applyButton.addEventListener("click", () => {
    const gains = new Map(rows.filter((row) => row.gain !== row.now).map((row) => [row.record.id, row.gain]));
    if (gains.size === 0) return;
    hooks.apply(gains);
    close();
  });

  const close = () => {
    if (root.hidden) return;
    opening++;
    stopHearing();
    root.hidden = true;
    hooks.closed();
  };
  $<HTMLButtonElement>(".back").addEventListener("click", close);
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });

  return {
    open() {
      root.hidden = false;
      setWhen("after");
      void fill();
      $<HTMLButtonElement>(".back").focus();
    },
    close,
    isOpen: () => !root.hidden,
  };
}
