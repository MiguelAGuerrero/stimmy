// The Timeline: the selected entity's last seconds as lanes, after a DAW's
// automation lanes and Unity's Animation window and Profiler.
//
//   properties   one lane each, its value over time, scaled to its range (a
//                property with no range, such as hue, to what it did in the
//                window), and its value now at the right
//   events       a lane of markers: every event in the scene, and what its
//                routes did ("excited tap → ring 2")
//   states       a lane for each state machine, a block per phase, each
//                phase keeping the colour it was first seen in
//   time         along the bottom, seconds of scene time before now. A
//                settled scene does not step, so its idle stretches are not
//                in the window
//
// When the dock is too short for every lane at a readable height, property
// lanes are left out from the last, before the events and states.
//
// It records every frame it is given, so opening it shows what just
// happened; it draws only while it shows. Selecting another entity starts it
// afresh (`reset`); new racks on the same one keep the lanes that survive
// (`relane`). For assistive technology a text summary, `summary`, is written
// about once a second while it draws.

import type { Range } from "../../src/core/index.ts";

/** A property's lane: `label` is the word a person uses, `group` its component (lanes are grouped under it), `colour` a colour's three oklch channels, drawn as the colour it was. */
export interface TimelineProperty {
  readonly name: string;
  readonly label?: string;
  readonly group?: string;
  readonly range?: Range;
  readonly colour?: readonly string[];
}

export interface TimelineLanes {
  readonly properties: readonly TimelineProperty[];
  /** The state machines' node ids. */
  readonly machines: readonly string[];
}

export interface Timeline {
  /** Start afresh, with these lanes. */
  reset(lanes: TimelineLanes): void;
  /** The same entity with other lanes: keep the history of those whose names survive. */
  relane(lanes: TimelineLanes): void;
  /** One sample of every lane at the scene's `time`. */
  record(time: number, value: (property: string) => number, phase: (machine: string) => string | undefined): void;
  /** An event marker. */
  mark(time: number, label: string): void;
  /** Draw the window ending now. Call while it shows. */
  draw(): void;
}

/** Seconds the Timeline shows. */
export const WINDOW = 8;
const COLOURS = ["#7fb0ff", "#ffc46b", "#b08cff", "#6bdfb0", "#ff8c9a"];
const LABEL = 76;
/** The time axis along the bottom. */
const AXIS = 14;
/** The least height a lane is drawn at before property lanes are left out. */
const MIN_LANE = 14;
const PANEL = "rgba(13, 13, 21, 0.85)";

/**
 * Consecutive runs of the same phase: where each starts, and where it ends,
 * at the next sample (so one block meets the next). Undefined phases are left
 * out. Samples before `from` are skipped.
 */
export function phaseSpans(times: readonly number[], phases: readonly (string | undefined)[], from = 0): { from: number; to: number; phase: string }[] {
  const spans: { from: number; to: number; phase: string }[] = [];
  for (let i = from; i < times.length; i++) {
    const phase = phases[i];
    if (phase === undefined) continue;
    const to = times[i + 1] ?? times[i]!;
    const last = spans[spans.length - 1];
    if (last !== undefined && last.phase === phase && last.to === times[i]) last.to = to;
    else spans.push({ from: times[i]!, to, phase });
  }
  return spans;
}

/** What a lane is scaled to: the property's range, or if it has none the span of what it did (from `from` on, NaN skipped), at least 1 wide. */
export function bounds(range: Range | undefined, seen: readonly number[], from = 0): Range {
  if (range !== undefined) return range;
  let min = Infinity;
  let max = -Infinity;
  for (let i = from; i < seen.length; i++) {
    const v = seen[i]!;
    if (Number.isNaN(v)) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (!(max - min >= 1)) {
    const mid = Number.isFinite(min) ? (min + max) / 2 : 0;
    return { min: mid - 0.5, max: mid + 0.5 };
  }
  return { min, max };
}

/** Where `value` sits within `range`, 0 to 1. */
export function scale(value: number, range: Range): number {
  return Math.min(Math.max((value - range.min) / (range.max - range.min), 0), 1);
}

/** How many property lanes fit in `height`, after the events lane and `machines` state lanes, at `least` each. */
export function lanesThatFit(height: number, properties: number, machines: number, least = MIN_LANE): number {
  return Math.min(properties, Math.max(Math.floor(height / least) - 1 - machines, 0));
}

/** A number as the lanes show it: as many digits as it needs. */
export const format = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));

/** `summary`: an element the text summary is written into, for assistive technology. */
export function createTimeline(canvas: HTMLCanvasElement, summary?: HTMLElement): Timeline {
  const context = canvas.getContext("2d")!;
  let lanes: TimelineLanes = { properties: [], machines: [] };
  // Samples are appended; those older than the window are skipped by `start`,
  // and spliced away only now and then, so a frame rarely allocates.
  let times: number[] = [];
  let values: number[][] = [];
  let phases: (string | undefined)[][] = [];
  /** A colour lane's colours, as CSS, beside its lightness in `values`. */
  let tints: string[][] = [];
  let start = 0;
  let marks: { time: number; label: string }[] = [];
  /** Each machine's phases, by the colour each was first seen in. */
  let colours = new Map<string, Map<string, number>>();
  let now = 0;
  // The canvas's size in CSS pixels, from a ResizeObserver, so drawing never reads layout.
  let size = { width: canvas.clientWidth, height: canvas.clientHeight };
  new ResizeObserver(([entry]) => {
    if (entry !== undefined) size = { width: entry.contentRect.width, height: entry.contentRect.height };
  }).observe(canvas);
  let summarised = -Infinity;
  /** Texts cut to a width with an ellipsis, by width and text. */
  const fitted = new Map<string, string>();
  const fit = (text: string, width: number): string => {
    if (width <= 0) return "";
    const key = `${Math.round(width)} ${text}`;
    let cut = fitted.get(key);
    if (cut !== undefined) return cut;
    cut = text;
    if (context.measureText(text).width > width) {
      let n = text.length;
      while (n > 0 && context.measureText(text.slice(0, n) + "…").width > width) n--;
      cut = n === 0 ? "" : text.slice(0, n) + "…";
    }
    if (fitted.size > 500) fitted.clear();
    fitted.set(key, cut);
    return cut;
  };

  const forget = () => {
    while (start < times.length && times[start]! < now - WINDOW) start++;
    if (start > 256 && start * 2 > times.length) {
      times.splice(0, start);
      for (const lane of values) lane.splice(0, start);
      for (const lane of phases) lane.splice(0, start);
      for (const lane of tints) lane.splice(0, start);
      start = 0;
    }
    while (marks.length > 0 && marks[0]!.time < now - WINDOW) marks.shift();
  };

  const colourOf = (machine: string, phase: string): string => {
    let seen = colours.get(machine);
    if (seen === undefined) colours.set(machine, (seen = new Map()));
    let k = seen.get(phase);
    if (k === undefined) seen.set(phase, (k = seen.size));
    return COLOURS[(k + 2) % COLOURS.length]!;
  };

  const describe = (): string => {
    const parts = [`The last ${WINDOW} seconds of scene time.`];
    lanes.properties.forEach((property, i) => {
      const v = values[i]![times.length - 1];
      if (v !== undefined && !Number.isNaN(v)) parts.push(`${property.group === undefined ? "" : `${property.group} `}${property.label ?? property.name} ${property.colour === undefined ? format(v) : tints[i]![times.length - 1]}.`);
    });
    lanes.machines.forEach((machine, i) => {
      const phase = phases[i]![times.length - 1];
      if (phase !== undefined) parts.push(`${machine}: ${phase}.`);
    });
    const last = marks[marks.length - 1];
    parts.push(last === undefined ? "No events in the window." : `Last event ${(now - last.time).toFixed(1)} s ago: ${last.label}.`);
    return parts.join(" ");
  };

  return {
    reset(next) {
      lanes = next;
      times = [];
      start = 0;
      values = next.properties.map(() => []);
      tints = next.properties.map(() => []);
      phases = next.machines.map(() => []);
      marks = [];
      colours = new Map();
      summarised = -Infinity;
    },
    relane(next) {
      const was = lanes;
      // A lane that is new has no history: NaN draws nothing, undefined no phase.
      values = next.properties.map((p) => {
        const i = was.properties.findIndex((q) => q.name === p.name);
        return i < 0 ? times.map(() => NaN) : values[i]!;
      });
      tints = next.properties.map((p) => {
        const i = was.properties.findIndex((q) => q.name === p.name);
        return i < 0 || tints[i] === undefined ? times.map(() => "") : tints[i]!;
      });
      phases = next.machines.map((m) => {
        const i = was.machines.indexOf(m);
        return i < 0 ? times.map(() => undefined) : phases[i]!;
      });
      lanes = next;
      summarised = -Infinity;
    },
    record(time, value, phase) {
      // A scene whose time did not move (paused) adds nothing.
      if (times.length > 0 && time <= times[times.length - 1]!) return;
      now = time;
      times.push(time);
      for (let i = 0; i < lanes.properties.length; i++) {
        const property = lanes.properties[i]!;
        if (property.colour === undefined) {
          values[i]!.push(value(property.name));
          continue;
        }
        const [l, c, h] = property.colour.map(value) as [number, number, number];
        values[i]!.push(l);
        tints[i]!.push(`oklch(${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)})`);
      }
      for (let i = 0; i < lanes.machines.length; i++) phases[i]!.push(phase(lanes.machines[i]!));
      forget();
    },
    mark(time, label) {
      marks.push({ time, label });
    },
    draw() {
      const { width, height } = size;
      if (width === 0 || height === 0) return;
      const ratio = Math.min(window.devicePixelRatio, 2);
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      const g = context;
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.clearRect(0, 0, width, height);
      g.font = "11px system-ui, sans-serif";
      g.textBaseline = "middle";
      const plot = Math.max(height - AXIS, 0);
      // Lanes under their component's heading: as many as fit, headings counted.
      const headed = (n: number) => n + lanes.properties.slice(0, n).filter((p, i, all) => p.group !== undefined && p.group !== all[i - 1]?.group).length;
      let shown = lanesThatFit(plot, lanes.properties.length, lanes.machines.length);
      while (shown > 0 && headed(shown) > lanesThatFit(plot, Infinity, lanes.machines.length)) shown--;
      const count = headed(shown) + 1 + lanes.machines.length;
      const laneHeight = plot / count;
      const pad = Math.min(3, laneHeight / 6);
      const x = (t: number) => LABEL + ((t - (now - WINDOW)) / WINDOW) * (width - LABEL);
      const middle = (row: number) => row * laneHeight + laneHeight / 2;
      const label = (text: string, row: number, indent = false) => {
        g.fillStyle = "rgba(216, 216, 224, 0.65)";
        g.fillText(fit(text, LABEL - (indent ? 16 : 8)), indent ? 12 : 4, middle(row));
      };
      const rule = (row: number) => {
        g.fillStyle = "#1c1f30";
        g.fillRect(LABEL, row * laneHeight + laneHeight - 1, width - LABEL, 1);
      };
      /** Text on a small background, so what is under it does not show through. */
      const tag = (text: string, left: number, row: number, colour: string) => {
        const w = g.measureText(text).width;
        g.fillStyle = PANEL;
        g.fillRect(left - 2, middle(row) - 7, w + 4, 14);
        g.fillStyle = colour;
        g.fillText(text, left, middle(row));
        return w;
      };

      // A faint line each second before now, and along the bottom how long ago.
      g.fillStyle = "rgba(216, 216, 224, 0.15)";
      for (let s = 1; s < WINDOW; s++) g.fillRect(x(now - s), 0, 1, plot);
      g.fillStyle = "rgba(216, 216, 224, 0.5)";
      g.font = "10px system-ui, sans-serif";
      const axis = plot + AXIS / 2;
      g.textAlign = "center";
      for (let s = WINDOW; s >= 2; s -= 2) g.fillText(`−${s} s`, x(now - s) + (s === WINDOW ? 10 : 0), axis);
      g.textAlign = "right";
      g.fillText("now", width - 2, axis);
      g.textAlign = "left";
      g.font = "11px system-ui, sans-serif";

      let row = 0;
      for (let i = 0; i < shown; i++) {
        const property = lanes.properties[i]!;
        if (property.group !== undefined && property.group !== lanes.properties[i - 1]?.group) {
          g.fillStyle = "rgba(216, 216, 224, 0.4)";
          g.font = "600 10px system-ui, sans-serif";
          g.fillText(fit(property.group.toUpperCase(), LABEL - 8), 4, middle(row));
          g.font = "11px system-ui, sans-serif";
          row++;
        }
        label(property.label ?? property.name, row, property.group !== undefined);
        rule(row);
        const lane = values[i]!;
        if (property.colour !== undefined) {
          // A colour is one band, drawn in the colour it was.
          const tint = tints[i]!;
          const top = row * laneHeight + laneHeight * 0.35;
          for (let k = start; k < tint.length; k++) {
            if (tint[k] === "") continue;
            let to = k;
            while (to + 1 < tint.length && tint[to + 1] === tint[k]) to++;
            g.fillStyle = tint[k]!;
            const left = x(times[k]!);
            g.fillRect(left, top, Math.max(x(times[to + 1] ?? times[to]!) - left, 1), laneHeight * 0.3);
            k = to;
          }
          const last = tint[tint.length - 1];
          if (last !== undefined && last !== "" && laneHeight >= 10) {
            g.fillStyle = PANEL;
            g.fillRect(width - 22, middle(row) - 7, 20, 14);
            g.fillStyle = last;
            g.fillRect(width - 18, middle(row) - 5, 14, 10);
          }
          row++;
          continue;
        }
        if (lane.length - start > 1) {
          const top = row * laneHeight + pad;
          const span = laneHeight - 2 * pad;
          const within = bounds(property.range, lane, start);
          g.beginPath();
          let drawing = false;
          for (let k = start; k < lane.length; k++) {
            const v = lane[k]!;
            if (Number.isNaN(v)) {
              drawing = false;
              continue;
            }
            const y = top + span * (1 - scale(v, within));
            if (drawing) g.lineTo(x(times[k]!), y);
            else g.moveTo(x(times[k]!), y);
            drawing = true;
          }
          g.strokeStyle = COLOURS[i % COLOURS.length]!;
          g.lineWidth = 1.5;
          g.stroke();
        }
        const last = lane[lane.length - 1];
        if (last !== undefined && !Number.isNaN(last) && laneHeight >= 10) {
          g.textAlign = "right";
          const text = format(last);
          const w = g.measureText(text).width;
          g.fillStyle = PANEL;
          g.fillRect(width - w - 6, middle(row) - 7, w + 4, 14);
          g.fillStyle = "rgba(216, 216, 224, 0.85)";
          g.fillText(text, width - 4, middle(row));
          g.textAlign = "left";
        }
        row++;
      }

      label("events", row);
      rule(row);
      // Every tick first, then the labels over them. A label that would run
      // into the one before is left out; its tick stays, and the Console has
      // every event in full.
      g.fillStyle = "#ff8c9a";
      for (const m of marks) g.fillRect(x(m.time), row * laneHeight + pad, 2, laneHeight - 2 * pad);
      let written = -Infinity;
      for (const m of marks) {
        const left = x(m.time) + 4;
        if (left < written) continue;
        const w = tag(fit(m.label, 140), left, row, "rgba(216, 216, 224, 0.85)");
        written = left + w + 6;
      }
      row++;

      lanes.machines.forEach((machine, i) => {
        label(machine.split(".")[0]!, row);
        for (const span of phaseSpans(times, phases[i]!, start)) {
          const left = x(span.from);
          const right = x(span.to);
          g.fillStyle = colourOf(machine, span.phase);
          g.globalAlpha = 0.35;
          g.fillRect(left, row * laneHeight + pad, Math.max(right - left, 1), laneHeight - 2 * pad);
          g.globalAlpha = 1;
          const from = Math.max(left, LABEL) + 4;
          g.fillStyle = "rgba(216, 216, 224, 0.9)";
          g.fillText(fit(span.phase, right - from - 2), from, middle(row));
        }
        row++;
      });

      // About once a second, the summary for assistive technology.
      const clock = performance.now();
      if (summary !== undefined && clock - summarised >= 1000) {
        summarised = clock;
        const text = describe();
        if (summary.textContent !== text) summary.textContent = text;
      }
    },
  };
}
