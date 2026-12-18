// The Timeline: the selected entity's last seconds as lanes, after a DAW's
// automation lanes and Unity's Animation window and Profiler.
//
//   properties   one lane each, its value over time, scaled to its range (a
//                property with no range, such as hue, to what it did in the
//                window)
//   events       a lane of markers: every event in the scene, and what its
//                routes did ("excited tap → ring 2")
//   states       a lane for each state machine, a block per phase
//
// It records every frame whether or not it shows, so opening it shows what
// just happened; it draws only while it shows. Selecting another entity starts
// it afresh.

import type { Range } from "../../src/core/index.ts";

export interface TimelineLanes {
  readonly properties: readonly { name: string; range?: Range }[];
  /** The state machines' node ids. */
  readonly machines: readonly string[];
}

export interface Timeline {
  /** Start afresh, with these lanes. */
  reset(lanes: TimelineLanes): void;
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

/** Consecutive runs of the same phase: where each starts and ends. Undefined phases are left out. */
export function phaseSpans(times: readonly number[], phases: readonly (string | undefined)[]): { from: number; to: number; phase: string }[] {
  const spans: { from: number; to: number; phase: string }[] = [];
  for (let i = 0; i < times.length; i++) {
    const phase = phases[i];
    const last = spans[spans.length - 1];
    if (phase === undefined) continue;
    if (last !== undefined && last.phase === phase && last.to === times[i - 1]) last.to = times[i]!;
    else spans.push({ from: times[i]!, to: times[i]!, phase });
  }
  return spans;
}

/** What a lane is scaled to: the property's range, or if it has none the span of what it did, at least 1 wide. */
export function bounds(range: Range | undefined, seen: readonly number[]): Range {
  if (range !== undefined) return range;
  let min = Infinity;
  let max = -Infinity;
  for (const v of seen) [min, max] = [Math.min(min, v), Math.max(max, v)];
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

export function createTimeline(canvas: HTMLCanvasElement): Timeline {
  const context = canvas.getContext("2d")!;
  let lanes: TimelineLanes = { properties: [], machines: [] };
  let times: number[] = [];
  let values: number[][] = [];
  let phases: (string | undefined)[][] = [];
  let marks: { time: number; label: string }[] = [];
  let now = 0;

  const forget = () => {
    let drop = 0;
    while (drop < times.length && times[drop]! < now - WINDOW) drop++;
    if (drop === 0) return;
    times.splice(0, drop);
    for (const lane of values) lane.splice(0, drop);
    for (const lane of phases) lane.splice(0, drop);
    marks = marks.filter((m) => m.time >= now - WINDOW);
  };

  return {
    reset(next) {
      lanes = next;
      times = [];
      values = next.properties.map(() => []);
      phases = next.machines.map(() => []);
      marks = [];
    },
    record(time, value, phase) {
      // A scene whose time did not move (paused) adds nothing.
      if (times.length > 0 && time <= times[times.length - 1]!) return;
      now = time;
      times.push(time);
      lanes.properties.forEach((p, i) => values[i]!.push(value(p.name)));
      lanes.machines.forEach((m, i) => phases[i]!.push(phase(m)));
      forget();
    },
    mark(time, label) {
      marks.push({ time, label });
    },
    draw() {
      const ratio = Math.min(window.devicePixelRatio, 2);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width === 0 || height === 0) return;
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      const g = context;
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.clearRect(0, 0, width, height);
      g.font = "11px system-ui, sans-serif";
      g.textBaseline = "middle";
      const count = lanes.properties.length + 1 + lanes.machines.length;
      const laneHeight = height / Math.max(count, 1);
      const x = (t: number) => LABEL + ((t - (now - WINDOW)) / WINDOW) * (width - LABEL);
      const label = (text: string, row: number) => {
        g.fillStyle = "rgba(216, 216, 224, 0.65)";
        g.fillText(text, 4, row * laneHeight + laneHeight / 2, LABEL - 8);
      };
      const rule = (row: number) => {
        g.fillStyle = "#1c1f30";
        g.fillRect(LABEL, row * laneHeight + laneHeight - 1, width - LABEL, 1);
      };
      // Seconds ago, along the top.
      g.fillStyle = "rgba(216, 216, 224, 0.15)";
      for (let s = 1; s < WINDOW; s++) g.fillRect(x(now - s), 0, 1, height);

      let row = 0;
      lanes.properties.forEach((property, i) => {
        label(property.name, row);
        rule(row);
        const lane = values[i]!;
        if (lane.length > 1) {
          const top = row * laneHeight + 3;
          const span = laneHeight - 6;
          const within = bounds(property.range, lane);
          g.beginPath();
          lane.forEach((v, k) => {
            const y = top + span * (1 - scale(v, within));
            if (k === 0) g.moveTo(x(times[k]!), y);
            else g.lineTo(x(times[k]!), y);
          });
          g.strokeStyle = COLOURS[i % COLOURS.length]!;
          g.lineWidth = 1.5;
          g.stroke();
        }
        row++;
      });

      label("events", row);
      rule(row);
      // A label that would run into the one before is left out; its tick
      // stays, and the Console has every event in full.
      let written = -Infinity;
      for (const m of marks) {
        const left = x(m.time);
        g.fillStyle = "#ff8c9a";
        g.fillRect(left, row * laneHeight + 2, 2, laneHeight - 4);
        if (left < written) continue;
        const width = Math.min(g.measureText(m.label).width, 140);
        g.fillStyle = "rgba(216, 216, 224, 0.85)";
        g.fillText(m.label, left + 4, row * laneHeight + laneHeight / 2, 140);
        written = left + 4 + width + 6;
      }
      row++;

      lanes.machines.forEach((machine, i) => {
        label(machine, row);
        const names: string[] = [];
        for (const span of phaseSpans(times, phases[i]!)) {
          let k = names.indexOf(span.phase);
          if (k < 0) k = names.push(span.phase) - 1;
          const left = x(span.from);
          const right = x(span.to);
          g.fillStyle = COLOURS[(k + 2) % COLOURS.length]!;
          g.globalAlpha = 0.35;
          g.fillRect(left, row * laneHeight + 3, Math.max(right - left, 1), laneHeight - 6);
          g.globalAlpha = 1;
          g.fillStyle = "rgba(216, 216, 224, 0.9)";
          g.fillText(span.phase, Math.max(left, LABEL) + 4, row * laneHeight + laneHeight / 2, Math.max(right - Math.max(left, LABEL) - 6, 0));
        }
        row++;
      });
    },
  };
}
