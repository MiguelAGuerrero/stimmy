// Spans in the sound editor: many events of one kind made from one stretch of
// the wave (web/sources/fill.ts, where one is called a fill, as a mark with a
// length is a span there; mockup docs/mockups/fill-spans.html).
//
//   Span       the toolbar's button, then a drag across the lane, makes one.
//              With a hold or a build-up chosen it reads Steps, and cuts it
//              into a run of them
//   the lane   a touch chooses a span, its edges stretch it, its middle
//              moves it; a touch outside lets it go. It takes the place of
//              what was marked under it, and stops at another span
//   over it    how many it makes, how long it is, and a bin
//   the pane   its strength as a curve, or its sizes: dots to drag, diamonds
//              to choose a piece's curve, a touch between them adds a dot
//   the panel  its settings, a row each
//
// The clip editor owns the sound, its Undo and its lanes; this asks it for
// them (`FillHost`).

import type { SoundRecord } from "../audio/store.ts";
import type { Mark, SpanMark } from "../sources/clip.ts";
import { apart, denser, everyText, fillable, fillFrom, fillsOf, flipped, keeping, laidOver, newFill, putFill, roomOf, stepsOf, wholeOf, withFill, type Fill, type Shaped, type Size, type Spacing } from "../sources/fill.ts";
import { CURVES, curveOf, levelAt, NEW_CURVE, segmentValue, type Curve, type LevelPoint } from "../sources/levels.ts";
import { strengthThere } from "../sources/marks.ts";
import { eventOf, plainName, rises, wordColour, wordGlyph } from "../vocabulary.ts";
import { iconMarkup } from "./icons.ts";

/** What a change to a span leaves: the sound's marks and its spans. */
export interface Filled {
  readonly marks: readonly Mark[];
  readonly fills: readonly Fill[];
}

export interface FillHost {
  record(): SoundRecord | undefined;
  /** Whether a touch on the lanes changes them now. */
  editable(): boolean;
  /** The input the moments' lane, or the spans' lane, edits. */
  laneWord(span: boolean): string;
  /** Whether a mark made by hand is under `clientX`. */
  handMark(clientX: number, span: boolean): boolean;
  /** The hold or build-up chosen by hand, if one is. */
  chosenMark(): SpanMark | undefined;
  /** A span is chosen (its input comes into focus, any mark is let go), or let go. */
  chose(fill: Fill | undefined): void;
  /** Choose the mark at `index`. */
  chooseMark(index: number): void;
  cursor(): number;
  /** Seconds a beat lasts. */
  period(): number;
  /** Where the sound hits, in its seconds. */
  hits(): Promise<readonly number[]>;
  /** One change, one Undo step. */
  commit(next: Filled): void;
  /** A drag's changes: one Undo step from `begin` to `end`, shown as they come. */
  begin(): void;
  live(next: Filled): void;
  end(): void;
  /** `undo`: whether it offers to take back the last change. */
  say(text: string, undo?: boolean): void;
  draw(): void;
  // The lanes: where a time is, a time under a finger, and scrolling along.
  xOf(t: number): number;
  timeAt(clientX: number): number;
  snapped(t: number): number;
  sideways(clientX: number, startX: number): boolean;
  onFrame(work: () => void): void;
  runFrame(): void;
  panFrom(event: PointerEvent): void;
  panTo(event: PointerEvent): void;
  panEnd(event: PointerEvent): void;
  fitLane(canvas: HTMLCanvasElement): { g: CanvasRenderingContext2D; w: number; h: number };
}

export interface FillEditor {
  chosen(): Fill | undefined;
  choose(id: number | undefined): void;
  /** Take the chosen span away; whether there was one. */
  remove(): boolean;
  /** Choose the span under `clientX` in `word`'s lane, if there is one. */
  pick(clientX: number, word: string): boolean;
  /** The next touch no longer draws a span. */
  disarm(): void;
  /** The button, the panel and the count over the span, as things are now. */
  show(focus: string): void;
  /** `word`'s spans over its lane, `h` high. */
  drawLane(g: CanvasRenderingContext2D, word: string, h: number): void;
  drawPane(): void;
  place(): void;
}

/** Pixels: a touch this near an edge or a dot takes it; a drag must go this far to count. */
const EDGE = 18, GRAB = 24, MOVED = 8;
/** The shortest a span is drawn, in seconds. */
const LEAST = 0.1;
/** More dots than this are a traced line: no diamonds, and a curve is for all of it. */
const DOTS = 8;
const TOP = 12, FOOT = 8;
const yOf = (value: number, h: number) => TOP + (1 - value) * (h - TOP - FOOT);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const CURVE_NAMES: Record<Curve, string> = { linear: "Linear", in: "Ease in", out: "Ease out", smooth: "Smooth", step: "Step", wobble: "Wobble" };
const SPACING_NAMES: Record<Exclude<Spacing, "hits">, string> = { linear: "Even", in: "Speeds up", out: "Slows down", smooth: "Fastest in the middle" };
/** A curve's picture, drawn from the curve itself. */
const picture = (curve: Curve) => {
  const [a, b]: LevelPoint[] = [{ at: 0, value: 0, curve, wobble: { cycles: 3, depth: 0.3, damping: 1.6 } }, { at: 1, value: 1 }];
  let d = "";
  for (let k = 0; k <= 36; k++) d += `${k === 0 ? "M" : "L"}${4 + k} ${(24 - 20 * clamp(segmentValue(a!, b!, k / 36), 0, 1.1)).toFixed(1)}`;
  return `<svg viewBox="0 0 44 28" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
};
const PICTURES = Object.fromEntries(CURVES.map((curve) => [curve, picture(curve)])) as Record<Curve, string>;

const count = (n: number, word: string) => `${n} ${plainName(word)}${n === 1 ? "" : "s"}`;
const continuous = (word: string) => eventOf(word)?.kind === "continuous";

export function createFillEditor(at: { grid: HTMLElement; scroller: HTMLElement; track: HTMLElement; moments: HTMLCanvasElement; spans: HTMLCanvasElement; pane: HTMLCanvasElement; panel: HTMLElement; button: HTMLButtonElement; face(icon: string, label: string): void }, host: FillHost): FillEditor {
  const { grid, scroller, track, pane, panel, button } = at;
  let id: number | undefined;
  /** The curve in the pane, and the dot and the piece in hand. */
  let shaped: Shaped = "strength";
  let dot: number | undefined;
  let piece = 0;
  /** Whether the next drag across a lane draws a span. */
  let armed = false;
  let dragging = false;

  const fills = () => {
    const record = host.record();
    return record === undefined ? [] : fillsOf(record);
  };
  const chosen = () => (id === undefined ? undefined : fills().find((fill) => fill.id === id));
  const choose = (next: number | undefined) => {
    if (next !== id) {
      shaped = "strength";
      dot = undefined;
      piece = 0;
    }
    id = next;
    armed = false;
    host.chose(chosen());
  };
  const nextId = () => Math.max(0, ...(host.record()?.fills ?? []).map((fill) => fill.id)) + 1;
  /** The sound with `fill` as it is now, or undefined where that cannot be. */
  const filled = (fill: Fill, among = host.record()?.marks): Filled | undefined => {
    const record = host.record();
    const marks = record === undefined || among === undefined ? undefined : withFill(among, fill, record.length);
    return marks === undefined ? undefined : { marks, fills: putFill(fills(), fill) };
  };
  /** Change the chosen span, as one Undo step. */
  const change = (fill: Fill) => {
    const next = filled(fill);
    if (next === undefined) return host.say(`No ${plainName(fill.word)}s fit there.`);
    host.commit(next);
  };
  /** The same while dragging. */
  const live = (fill: Fill, among?: readonly Mark[]) => {
    const next = filled(fill, among);
    if (next !== undefined) host.live(next);
    return next !== undefined;
  };

  /** `fill` laid where it now is over `marks`: what it covers goes. */
  const laid = (marks: readonly Mark[], fill: Fill) => filled(fill, laidOver(marks, fill));

  const remove = () => {
    const fill = chosen();
    const record = host.record();
    if (fill === undefined || record === undefined) return false;
    const n = record.marks.filter((mark) => mark.fill === fill.id).length;
    choose(undefined);
    host.commit({ marks: record.marks.filter((mark) => mark.fill !== fill.id), fills: fills().filter((f) => f.id !== fill.id) });
    host.say(`${count(n, fill.word)} removed.`, true);
    return true;
  };

  const under = (clientX: number, word: string) => {
    const t = host.timeAt(clientX);
    return fills().find((fill) => fill.word === word && fill.start <= t && t <= fill.end);
  };

  // ---- Making one -----------------------------------------------------------

  let focus = "";
  button.addEventListener("click", (event) => {
    const record = host.record();
    if (record === undefined || !fillable(focus)) return;
    const mark = host.chosenMark();
    if (mark !== undefined) {
      // A hold or a build-up, cut into steps.
      const fill = fillFrom(nextId(), mark, host.period());
      const marks = withFill(record.marks.filter((m) => m !== mark), fill, record.length);
      if (marks === undefined) return host.say(`Too short for ${plainName(mark.word)}s.`);
      host.commit({ marks, fills: putFill(fills(), fill) });
      choose(fill.id);
      return;
    }
    choose(undefined);
    if (event.detail === 0) {
      // From the keyboard there is no drag: a bar of them from the cursor.
      const start = host.cursor();
      const fill = newFill(nextId(), focus, start, start + LEAST, host.period());
      const { lo, hi } = roomOf(fills(), fill, record.length);
      const next = start < lo || hi - start < LEAST ? undefined : laid(record.marks, { ...fill, end: Math.min(hi, start + 4 * host.period()) });
      if (next === undefined) return host.say("There is no room there.");
      host.commit(next);
      choose(fill.id);
      return;
    }
    armed = true;
    host.draw();
  });

  // ---- Touches on the lanes ---------------------------------------------------

  const attach = (canvas: HTMLCanvasElement, span: boolean) => {
    type Does = "new" | "start" | "end" | "move" | "pick" | "away";
    let gesture: { id: number; x: number; t: number; does: Does; fill?: Fill; marks: readonly Mark[]; off: number; moved: boolean; made: boolean } | undefined;
    canvas.addEventListener("pointerdown", (event) => {
      const record = host.record();
      if (record === undefined || !host.editable() || event.button !== 0) return;
      // A second finger waits for the first, whoever has it.
      if (gesture !== undefined) return event.stopImmediatePropagation();
      const word = host.laneWord(span);
      const x = event.clientX - track.getBoundingClientRect().left;
      const own = chosen()?.word === word ? chosen() : undefined;
      let does: Does;
      let fill = own;
      const [toStart, toEnd] = own === undefined ? [Infinity, Infinity] : [Math.abs(host.xOf(own.start) - x), Math.abs(host.xOf(own.end) - x)];
      if (armed && word === focus) does = "new";
      else if (Math.min(toStart, toEnd) <= EDGE) does = toStart < toEnd ? "start" : "end";
      else if (host.handMark(event.clientX, span)) {
        if (id !== undefined) choose(undefined);
        return;
      } else {
        fill = under(event.clientX, word);
        if (fill !== undefined) does = fill === own ? "move" : "pick";
        else if (chosen() === undefined) return;
        // Off the span, a touch lets it go; in the spans' lane a drag there goes on to draw one.
        else if (span) return choose(undefined);
        else does = "away";
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      canvas.setPointerCapture(event.pointerId);
      scroller.focus({ preventScroll: true });
      gesture = { id: event.pointerId, x: event.clientX, t: host.timeAt(event.clientX), does, ...(fill === undefined ? {} : { fill }), marks: record.marks, off: 0, moved: false, made: false };
    });
    const dragTo = (clientX: number) => {
      const it = gesture;
      const record = host.record();
      if (it === undefined || record === undefined) return;
      const along = host.sideways(clientX, it.x);
      const t = host.snapped(host.timeAt(clientX + it.off));
      // Always over the sound as it was: what a drag passes over and leaves is back.
      const lay = (fill: Fill) => live(fill, laidOver(it.marks, fill));
      if (it.does === "new") {
        const from = host.snapped(it.t);
        const drawn = it.fill ?? newFill(nextId(), host.laneWord(span), from, from, host.period());
        const { lo, hi } = roomOf(fills(), { ...drawn, start: from, end: from }, record.length);
        const [start, end] = [clamp(Math.min(from, t), lo, hi), clamp(Math.max(from, t), lo, hi)];
        if (end - start >= LEAST) {
          it.fill = { ...drawn, start, end };
          if (lay(it.fill)) {
            it.made = true;
            id = it.fill.id;
          }
        }
      } else if (it.fill !== undefined) {
        const { start, end } = it.fill;
        const { lo, hi } = roomOf(fills(), it.fill, record.length);
        if (it.does === "start") lay({ ...it.fill, start: clamp(t, lo, end - LEAST) });
        else if (it.does === "end") lay({ ...it.fill, end: clamp(t, start + LEAST, hi) });
        else {
          const to = clamp(t, lo, Math.max(lo, hi - (end - start)));
          lay({ ...it.fill, start: to, end: to + end - start });
        }
      }
      if (along) host.onFrame(() => dragTo(clientX));
    };
    canvas.addEventListener("pointermove", (event) => {
      const it = gesture;
      if (it?.id !== event.pointerId) return;
      const pans = it.does === "pick" || it.does === "away";
      if (!it.moved) {
        if (Math.abs(event.clientX - it.x) < MOVED) return;
        it.moved = true;
        if (pans) host.panFrom(event);
        else {
          if (it.does === "new") host.chose(undefined);
          else it.off = track.getBoundingClientRect().left + host.xOf(it.does === "end" ? it.fill!.end : it.fill!.start) - event.clientX;
          dragging = true;
          host.begin();
        }
      }
      if (pans) return host.panTo(event);
      const { clientX } = event;
      host.onFrame(() => dragTo(clientX));
    });
    const end = (event: PointerEvent) => {
      const it = gesture;
      if (it?.id !== event.pointerId) return;
      if (dragging) host.runFrame();
      gesture = undefined;
      host.panEnd(event);
      if (dragging) {
        dragging = false;
        // A side reached by the last move does not go on scrolling.
        host.onFrame(() => {});
        host.end();
        if (it.does === "new" && it.made) {
          choose(it.fill!.id);
          host.say(`${count(stepsOf(it.fill!).length, it.fill!.word)} added.`, true);
        }
        host.draw();
        return;
      }
      if (it.moved || event.type !== "pointerup") return;
      if (it.does === "pick") choose(it.fill!.id);
      else if (it.does === "away") choose(undefined);
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
  };
  attach(at.moments, false);
  attach(at.spans, true);

  // ---- The pane: a curve across the span --------------------------------------

  const xAt = (fill: Fill, share: number) => host.xOf(fill.start + share * (fill.end - fill.start));
  const middle = (points: readonly LevelPoint[], i: number) => (points[i]!.at + points[i + 1]!.at) / 2;
  const valueAt = (points: readonly LevelPoint[], share: number) => clamp(levelAt(points, share) ?? 0, 0, 1);
  {
    let gesture: number | undefined;
    pane.addEventListener("pointerdown", (event) => {
      const fill = chosen();
      if (fill === undefined || gesture !== undefined || event.button !== 0 || !host.editable()) return;
      event.preventDefault();
      scroller.focus({ preventScroll: true });
      const rect = pane.getBoundingClientRect();
      const x = event.clientX - track.getBoundingClientRect().left;
      const y = event.clientY - rect.top;
      const points = fill[shaped];
      if (x < host.xOf(fill.start) - GRAB || x > host.xOf(fill.end) + GRAB) return choose(undefined);
      const near = (share: number, value: number) => Math.hypot(xAt(fill, share) - x, yOf(value, rect.height) - y);
      const dots = points.map((p, i) => ({ i, d: near(p.at, p.value) })).sort((a, b) => a.d - b.d)[0]!;
      const gems = points.length > DOTS ? undefined : points.slice(1).map((_, i) => ({ i, d: near(middle(points, i), valueAt(points, middle(points, i))) })).sort((a, b) => a.d - b.d)[0];
      if (gems !== undefined && gems.d < GRAB && gems.d < dots.d) {
        piece = gems.i;
        dot = undefined;
        return host.draw();
      }
      const share = (host.timeAt(event.clientX) - fill.start) / (fill.end - fill.start);
      if (dots.d >= GRAB && (share < 0.02 || share > 0.98)) return;
      pane.setPointerCapture(event.pointerId);
      gesture = event.pointerId;
      dragging = true;
      host.begin();
      if (dots.d < GRAB) dot = dots.i;
      else {
        dot = points.findIndex((p) => p.at > share);
        piece = dot;
        live({ ...fill, [shaped]: [...points.slice(0, dot), { at: share, value: clamp(1 - (y - TOP) / (rect.height - TOP - FOOT), 0, 1), curve: NEW_CURVE }, ...points.slice(dot)] });
      }
      host.draw();
    });
    pane.addEventListener("pointermove", (event) => {
      if (gesture !== event.pointerId) return;
      const { clientX, clientY } = event;
      host.onFrame(() => {
        const fill = chosen();
        if (fill === undefined || dot === undefined) return;
        const rect = pane.getBoundingClientRect();
        const points = fill[shaped];
        const [before, after] = [points[dot - 1], points[dot + 1]];
        const value = Math.round(clamp(1 - (clientY - rect.top - TOP) / (rect.height - TOP - FOOT), 0, 1) * 100) / 100;
        const share = (host.timeAt(clientX) - fill.start) / (fill.end - fill.start);
        // The ends stay at the ends.
        const at = before === undefined || after === undefined ? points[dot]!.at : clamp(share, before.at + 0.01, Math.max(before.at + 0.01, after.at - 0.01));
        live({ ...fill, [shaped]: points.map((p, i) => (i === dot ? { ...p, at, value } : p)) });
      });
    });
    const end = (event: PointerEvent) => {
      if (gesture !== event.pointerId) return;
      host.runFrame();
      gesture = undefined;
      dragging = false;
      host.end();
      host.draw();
    };
    pane.addEventListener("pointerup", end);
    pane.addEventListener("pointercancel", end);
  }

  const drawPane = () => {
    const fill = chosen();
    const record = host.record();
    if (fill === undefined || record === undefined) return;
    const { g, w, h } = host.fitLane(pane);
    const colour = wordColour(fill.word);
    g.fillStyle = "#1d2032";
    for (const v of [0, 0.5, 1]) g.fillRect(0, yOf(v, h) - 0.5, w, 1);
    g.fillStyle = "#8a8fa8";
    g.font = "500 11px system-ui, sans-serif";
    g.textAlign = "right";
    g.fillText(shaped === "sizes" ? "size" : "strength", scroller.scrollLeft + scroller.clientWidth - 8, h - 14);
    g.textAlign = "left";
    const foot = yOf(0, h);
    const rooms = new Map(stepsOf(fill));
    for (const mark of record.marks) {
      if (mark.fill !== fill.id) continue;
      g.fillStyle = g.strokeStyle = colour;
      if (!("start" in mark)) {
        const y = yOf(mark.strength, h);
        g.fillRect(host.xOf(mark.at) - 1.25, y, 2.5, foot - y);
        g.beginPath();
        g.arc(host.xOf(mark.at), y, 4, 0, 2 * Math.PI);
        g.fill();
        continue;
      }
      const [a, b] = [host.xOf(mark.start), host.xOf(mark.end)];
      const high = shaped === "sizes" ? (mark.end - mark.start) / Math.max(1e-6, (rooms.get(mark.start) ?? mark.end) - mark.start) : (mark.rise?.at(-1)?.value ?? mark.strength);
      g.beginPath();
      if (mark.rise === undefined) g.rect(a, yOf(high, h), b - a, foot - yOf(high, h));
      else {
        const top = mark.rise.at(-1)!.value;
        g.moveTo(a, foot);
        for (let k = 0; k <= 24; k++) g.lineTo(a + ((b - a) * k) / 24, yOf(clamp(((levelAt(mark.rise, k / 24) ?? 0) / top) * high, 0, 1), h));
        g.lineTo(b, foot);
        g.closePath();
      }
      g.globalAlpha = 0.28;
      g.fill();
      g.globalAlpha = 1;
      if (mark.rise === undefined) g.fillRect(a, yOf(high, h) - 1, b - a, 2.5);
      else {
        g.lineWidth = 1.5;
        g.stroke();
      }
    }
    // The curve they follow, over them.
    const points = fill[shaped];
    const many = points.length > DOTS;
    for (let i = 0; i + 1 < points.length; i++) {
      const [p, q] = [points[i]!, points[i + 1]!];
      g.beginPath();
      for (let k = 0; k <= 40; k++) {
        const [x, y] = [xAt(fill, p.at + ((q.at - p.at) * k) / 40), yOf(clamp(segmentValue(p, q, k / 40), 0, 1), h)];
        if (k === 0) g.moveTo(x, y);
        else {
          // A step goes straight up at its end.
          if (k === 40 && curveOf(p) === "step") g.lineTo(x, yOf(p.value, h));
          g.lineTo(x, y);
        }
      }
      g.strokeStyle = !many && i === piece && points.length > 2 ? "#fff" : "#ffffffa0";
      g.lineWidth = 1.5;
      g.setLineDash([4, 3]);
      g.stroke();
      g.setLineDash([]);
      if (many) continue;
      const [x, y] = [xAt(fill, middle(points, i)), yOf(valueAt(points, middle(points, i)), h)];
      g.beginPath();
      g.moveTo(x, y - 6);
      g.lineTo(x + 6, y);
      g.lineTo(x, y + 6);
      g.lineTo(x - 6, y);
      g.closePath();
      g.fillStyle = i === piece ? "#fff" : "#12131f";
      g.fill();
      g.strokeStyle = "#fff";
      g.stroke();
    }
    points.forEach((p, i) => {
      g.beginPath();
      // Whole at either end of the sound.
      g.arc(clamp(xAt(fill, p.at), 8, w - 8), yOf(p.value, h), many ? 3.5 : i === dot ? 7 : 5.5, 0, 2 * Math.PI);
      g.fillStyle = i === dot ? "#fff" : "#12131f";
      g.fill();
      g.strokeStyle = "#fff";
      g.lineWidth = 2;
      g.stroke();
    });
  };

  const drawLane = (g: CanvasRenderingContext2D, word: string, h: number) => {
    for (const fill of fills()) {
      if (fill.word !== word) continue;
      const [a, b] = [host.xOf(fill.start), host.xOf(fill.end)];
      const on = fill.id === id;
      g.fillStyle = wordColour(word);
      g.globalAlpha = on ? 0.14 : 0.07;
      g.fillRect(a, 0, b - a, h);
      g.globalAlpha = 1;
      if (on) g.fillStyle = "#fff";
      g.fillRect(a, 0, b - a, 2);
      if (!on) continue;
      for (const [x, inward] of [[a, 0], [b, -3]] as const) {
        g.fillRect(x + inward, 0, 3, h);
        g.beginPath();
        g.roundRect(clamp(x - 5, scroller.scrollLeft, scroller.scrollLeft + scroller.clientWidth - 10), h / 2 - 13, 10, 26, 4);
        g.fill();
      }
    }
  };

  // ---- Over the span: what it makes, and a bin -------------------------------

  const callout = document.createElement("div");
  callout.className = "point-callout mark-callout fill-callout";
  callout.setAttribute("role", "group");
  callout.setAttribute("aria-label", "Span");
  callout.hidden = true;
  callout.innerHTML = `<span class="which"></span><span class="times"></span><button type="button" class="delete" title="Delete span" aria-label="Delete span">${iconMarkup("trash")}</button>`;
  grid.append(callout);
  callout.querySelector("button")!.addEventListener("click", () => {
    remove();
    scroller.focus({ preventScroll: true });
  });
  const place = () => {
    const fill = chosen();
    if (callout.hidden || fill === undefined) return;
    const lane = (continuous(fill.word) ? at.spans : at.moments).getBoundingClientRect();
    if (lane.height === 0) return;
    const [box, view] = [grid.getBoundingClientRect(), scroller.getBoundingClientRect()];
    const left = track.getBoundingClientRect().left;
    const [a, b] = [Math.max(view.left, left + host.xOf(fill.start)), Math.min(view.right, left + host.xOf(fill.end))];
    callout.style.visibility = b < view.left || a > view.right ? "hidden" : "visible";
    const [w, h] = [callout.offsetWidth, callout.offsetHeight];
    callout.style.left = `${clamp((a + b) / 2 - box.left - w / 2, view.left - box.left, Math.max(0, view.right - box.left - w))}px`;
    // Over its lane, on the wave; on a phone the lane is the wave, and it sits at its top.
    callout.style.top = `${Math.max(4, lane.top - box.top - h - 6)}px`;
  };

  // ---- Its settings -----------------------------------------------------------

  const row = (label: string, body: string) => `<div class="fill-row" role="group" aria-label="${label}"><span aria-hidden="true">${label}</span><div>${body}</div></div>`;
  const choice = (does: string, now: string, all: readonly (readonly [string, string])[]) =>
    `<div class="fill-choice">${all.map(([value, label]) => `<button type="button" data-do="${does}" data-value="${value}" aria-pressed="${value === now}">${label}</button>`).join("")}</div>`;
  const curveRow = (does: string, now: string, all: readonly (readonly [Curve, string])[], more = "") =>
    `<div class="fill-curves">${all.map(([value, label]) => `<button type="button" data-do="${does}" data-value="${value}" aria-pressed="${value === now}" aria-label="${label}" title="${label}">${PICTURES[value]}</button>`).join("")}${more}</div>`;
  const ALL = CURVES.map((curve) => [curve, CURVE_NAMES[curve]] as const);
  // A step rises only as it ends, so a build-up with one is never heard.
  const RISES = ALL.filter(([curve]) => curve !== "step");
  const SPACED = Object.entries(SPACING_NAMES) as [Exclude<Spacing, "hits">, string][];

  const html = (fill: Fill) => {
    const long = continuous(fill.word);
    const points = fill[shaped];
    const inside = dot !== undefined && dot > 0 && dot < points.length - 1;
    return [
      rises(fill.word) ? row("Event", choice("whole", "steps", [["whole", "Whole"], ["steps", "Steps"]])) : "",
      long ? row("Size", choice("size", fill.size, [["same", "Same"], ["gap", "Fit gap"], ["curve", "Curve"]]) + (fill.size === "curve" ? "" : `<input type="range" class="share" min="0.1" max="1" step="0.05" aria-label="Size">`)) : "",
      long && fill.size === "curve" ? row("Curve of", choice("shaped", shaped, [["strength", "Strength"], ["sizes", "Size"]])) : "",
      row(long && fill.size === "curve" ? "Shape" : "Strength", curveRow("curve", points.length > DOTS ? "" : curveOf(points[Math.min(piece, points.length - 2)]!), ALL) +
        `<div class="fill-choice"><button type="button" data-do="flip">Flip</button><button type="button" data-do="trace">Trace loudness</button>${inside ? `<button type="button" data-do="undot">Remove point</button>` : ""}</div>`),
      rises(fill.word) ? row("Rise", curveRow("rise", fill.rise, RISES)) : "",
      row("Spacing", curveRow("spacing", fill.spacing, SPACED, `<button type="button" class="wide" data-do="spacing" data-value="hits" aria-pressed="${fill.spacing === "hits"}">On hits</button>`)),
      fill.spacing === "hits" ? "" :
        row("How many", `<div class="fill-number"><button type="button" data-do="fewer" aria-label="Fewer">−</button><output></output><button type="button" data-do="more" aria-label="More">＋</button></div>`) +
        row("Stretched", choice("keep", fill.keep, [["spacing", "Keep spacing"], ["count", "Keep count"]])),
      row("Time", `<div class="fill-times"><label>from <input type="number" inputmode="decimal" step="0.01" min="0" data-edge="start"></label><label>to <input type="number" inputmode="decimal" step="0.01" min="0" data-edge="end"></label><span>s</span></div>`),
      `<div class="fill-choice"><button type="button" data-do="apart">Break apart</button></div>`,
    ].join("");
  };
  let shown = "";
  const show = (word: string) => {
    focus = word;
    const fill = chosen();
    if (id !== undefined && fill === undefined) id = undefined;
    const record = host.record();
    const mark = host.chosenMark();
    button.hidden = !fillable(word);
    button.setAttribute("aria-pressed", String(armed));
    at.face("run", mark === undefined ? "Span" : "Steps");
    grid.toggleAttribute("data-armed", armed);
    callout.hidden = fill === undefined || dragging;
    panel.hidden = fill === undefined;
    if (fill === undefined || record === undefined) {
      shown = "";
      return;
    }
    const n = record.marks.filter((m) => m.fill === fill.id).length;
    const which = callout.querySelector<HTMLElement>(".which")!;
    which.style.color = wordColour(fill.word);
    which.textContent = `${wordGlyph(fill.word)} ${count(n, fill.word)}`;
    callout.querySelector(".times")!.textContent = `${(fill.end - fill.start).toFixed(2)} s`;
    place();
    if (dot !== undefined && fill[shaped][dot] === undefined) dot = undefined;
    piece = Math.min(piece, fill[shaped].length - 2);
    const next = html(fill);
    if (next !== shown) {
      // Rebuilt, what had the focus keeps it.
      const had = document.activeElement instanceof HTMLElement && panel.contains(document.activeElement) ? document.activeElement.dataset : undefined;
      shown = next;
      panel.innerHTML = next;
      if (had?.do !== undefined) panel.querySelector<HTMLElement>(`[data-do="${had.do}"]${had.value === undefined ? "" : `[data-value="${had.value}"]`}`)?.focus({ preventScroll: true });
    }
    const output = panel.querySelector("output");
    if (output !== null) output.textContent = fill.keep === "count" ? count(fill.count, fill.word) : `${fill.spacing === "linear" ? "Every" : "About every"} ${everyText(fill.every, host.period())}`;
    const share = panel.querySelector<HTMLInputElement>(".share");
    if (share !== null && document.activeElement !== share) share.value = String(fill.share);
    for (const input of panel.querySelectorAll<HTMLInputElement>("[data-edge]")) if (document.activeElement !== input) input.value = fill[input.dataset.edge as "start" | "end"].toFixed(2);
  };

  /** `points` read off how loud the sound is, at each of the span's steps. */
  const traced = (fill: Fill, record: SoundRecord): LevelPoint[] => {
    const long = fill.end - fill.start;
    const all = stepsOf(fill).map(([t]): LevelPoint => ({ at: (t - fill.start) / long, value: strengthThere(record.peaks, record.length, t), curve: "linear" }));
    const last: LevelPoint = { at: 1, value: strengthThere(record.peaks, record.length, Math.max(fill.start, fill.end - 0.05), fill.end) };
    // One at the very start, wherever the first step is.
    return [...(all[0] !== undefined && all[0].at > 0 ? [{ ...all[0], at: 0 }] : []), ...all, last];
  };
  panel.addEventListener("click", (event) => {
    const pressed = (event.target as Element).closest<HTMLElement>("[data-do]");
    const fill = chosen();
    const record = host.record();
    if (pressed === null || fill === undefined || record === undefined) return;
    const value = pressed.dataset.value ?? "";
    const points = fill[shaped];
    const reshape = (next: readonly LevelPoint[]) => change({ ...fill, [shaped]: next });
    const shape = (next: Shaped) => {
      shaped = next;
      dot = undefined;
      piece = 0;
    };
    switch (pressed.dataset.do) {
      case "whole": {
        if (value !== "whole") return;
        const others = record.marks.filter((mark) => mark.fill !== fill.id);
        const rest = fills().filter((f) => f.id !== fill.id);
        choose(undefined);
        host.commit({ marks: [...others, wholeOf(fill)], fills: rest });
        host.chooseMark(others.length);
        scroller.focus({ preventScroll: true });
        return;
      }
      case "size":
        shape(value === "curve" ? "sizes" : "strength");
        return change({ ...fill, size: value as Size });
      case "shaped":
        shape(value as Shaped);
        return host.draw();
      case "curve":
        return reshape(points.map((p, i) => (points.length > DOTS || i === piece ? { ...p, curve: value as Curve } : p)));
      case "flip":
        dot = undefined;
        piece = Math.max(0, points.length - 2 - piece);
        return reshape(flipped(points));
      case "trace":
        dot = undefined;
        piece = 0;
        return reshape(traced(fill, record));
      case "undot": {
        const index = dot;
        dot = undefined;
        return reshape(points.filter((_, i) => i !== index));
      }
      case "rise": return change({ ...fill, rise: value as Curve });
      case "spacing": {
        if (value !== "hits") return change({ ...fill, spacing: value as Spacing });
        const sound = record.id;
        void host.hits().then((hits) => {
          // Another sound or span chosen while this one was listened to.
          const now = chosen();
          if (host.record()?.id !== sound || now?.id !== fill.id) return;
          if (!hits.some((t) => t >= now.start && t < now.end)) return host.say("No hits heard in this span.");
          change({ ...now, spacing: "hits", hits });
        }, () => host.say("Couldn't read the sound."));
        return;
      }
      case "fewer": return change(denser(fill, -1, host.period()));
      case "more": return change(denser(fill, 1, host.period()));
      case "keep": return change(keeping(fill, value as Fill["keep"]));
      case "apart": {
        const rest = fills().filter((f) => f.id !== fill.id);
        choose(undefined);
        host.commit({ marks: apart(record.marks, (one) => one === fill.id), fills: rest });
        host.say("Broken apart.", true);
        scroller.focus({ preventScroll: true });
        return;
      }
    }
  });
  let sliding = false;
  panel.addEventListener("input", (event) => {
    const input = event.target as HTMLInputElement;
    const fill = chosen();
    if (!input.classList.contains("share") || fill === undefined) return;
    if (!sliding) host.begin();
    sliding = true;
    live({ ...fill, share: Number(input.value) });
  });
  panel.addEventListener("change", (event) => {
    const input = event.target as HTMLInputElement;
    if (sliding) {
      sliding = false;
      return host.end();
    }
    const fill = chosen();
    const record = host.record();
    const edge = input.dataset.edge as "start" | "end" | undefined;
    if (edge === undefined || fill === undefined || record === undefined) return;
    const v = input.value.trim() === "" ? NaN : Number(input.value);
    const { lo, hi } = roomOf(fills(), fill, record.length);
    if (Number.isFinite(v)) {
      const next = laid(record.marks, { ...fill, [edge]: edge === "start" ? clamp(v, lo, fill.end - LEAST) : clamp(v, fill.start + LEAST, hi) });
      if (next !== undefined) host.commit(next);
    }
    input.value = (chosen() ?? fill)[edge].toFixed(2);
  });

  return {
    chosen,
    choose,
    remove,
    pick(clientX, word) {
      const fill = under(clientX, word);
      if (fill === undefined) return false;
      choose(fill.id);
      return true;
    },
    disarm: () => (armed = false),
    show,
    drawLane,
    drawPane,
    place,
  };
}
