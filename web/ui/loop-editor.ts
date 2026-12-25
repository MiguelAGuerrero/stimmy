// The loop editor: a piano roll of the loops playing, after FL Studio
// (docs/loop-editor-plan.md, mockup docs/mockups/loop-editor.html). Opened by
// a long press on a loop's ring, or Edit in Mix, as a sheet over the pad with
// the scene live above; the loops keep playing, so each change is heard on
// the next pass.
//
//   a row        a loop (each zone loops on its own), drawn where it plays on
//                the shared clock, so loops line up against each other. A
//                loop shorter than the longest shows again, faintly, after itself
//   a block      a hit: a tap short, a hold as long as it was held, a sound a
//                dot. Dragged, it moves on the snap grid; a hold's right edge
//                dragged, it lasts longer or shorter. A finger near a hit
//                takes it, so a small one is easy to catch. Tapped, it joins
//                the selection or leaves it: Delete, Duplicate (one) and its
//                trig. An empty step tapped clears the selection, or with
//                nothing selected makes a copy of the row's nearest hit there
//   Strength     the row in hand's hits, each a bar dragged up and down
//   the toolbar  Snap (1/8, 1/16, 1/3, off), Quantize by an amount, the
//                row's length in bars, Select all or none, and nudge ◂ ▸ a
//                snap step. Nudge and Quantize act on the selection, or on
//                every hit of every loop when nothing (or everything) is
//                selected; a whole loop nudged moves on the clock, nothing wrapping
//
// Every change is applied at once and can be undone in the sheet, back to how
// the loops were when it opened; one press is one step back, however many
// loops it moved. Keys: ← and → nudge, Delete removes the selection.

import { emptyView } from "./empty-view.ts";
import { backButton, backCloses } from "./sheet-back.ts";
import type { Target } from "../acts.ts";
import { copy, editable, hitsOf, move, quantize, remove, slide, snapped, strengthen, stretch, type Hit } from "../sources/edit.ts";
import { CONDITIONS, cut, type Condition, type Loop, type LoopPlay } from "../sources/loop.ts";
import { BEATS_PER_BAR } from "../sources/tempo.ts";

/** A loop the editor shows: a ring on the pad. */
export interface EditRow {
  /** Its number, as its owner's ("loop 2 "): stays while it plays. */
  readonly id: number;
  readonly name: string;
  readonly play: LoopPlay;
  /** Rolling: what it plays is a roll, not its loop, so it is shown and not edited. */
  readonly locked: boolean;
}

export interface LoopEditorHooks {
  /** The loops playing, in the pad's order. */
  readonly rows: () => readonly EditRow[];
  /** Play `loop` on a row in step with the clock, its marks' trigs as given. */
  readonly set: (row: EditRow, loop: Loop, conditions: ReadonlyMap<number, Condition>) => void;
  /** Whether a target is held (a span) rather than tapped. */
  readonly holds: (target: Target) => boolean;
  /** A hit's colour, by what it plays. */
  readonly colour: (target: Target) => string;
  /** The sheet closed. */
  readonly closed: () => void;
  /** Begin a new loop on the pad. */
  readonly record: () => void;
}

export interface LoopEditor {
  readonly element: HTMLElement;
  open(id: number): void;
  close(): void;
  readonly isOpen: () => boolean;
  /** Each frame while open: the playheads, and the rows if the loops changed. */
  update(): void;
}

/** Milliseconds a finger rests on a ring, still, to open its loop here. */
export const LONG_PRESS = 450;
const SNAPS = [
  { name: "1/8", step: 0.5 },
  { name: "1/16", step: 0.25 },
  { name: "1/3", step: 1 / 3 },
  { name: "off", step: 0 },
] as const;
const AMOUNTS = [0.5, 0.75, 1] as const;
/** CSS pixels a finger moves on a lane before it is a drag. */
const DRAG_FROM = 6;
/** CSS pixels at a hold's right end that stretch it rather than move it. */
const EDGE = 16;
/** CSS pixels from a hit that a finger still takes it. */
const GRAB = 22;
/** Beats a nudge moves with Snap off: a fine step. */
const FINE = 1 / 24;
const wrap = (x: number, m: number) => ((x % m) + m) % m;

export function createLoopEditor(hooks: LoopEditorHooks): LoopEditor {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
    const it = document.createElement(tag);
    it.className = className;
    if (text !== undefined) it.textContent = text;
    if (it instanceof HTMLButtonElement) it.type = "button";
    return it;
  };
  const element = el("section", "mix sheet loop-editor");
  element.hidden = true;
  element.tabIndex = -1;
  element.setAttribute("aria-label", "Loop editor");
  const grab = el("div", "mix-grab");
  grab.setAttribute("aria-hidden", "true");
  const head = el("div", "mix-head");
  const title = el("b", "mix-title", "Edit loops");
  const undoButton = el("button", "mix-chip le-undo", "↶");
  undoButton.setAttribute("aria-label", "Undo the last change");
  const done = backButton();
  head.append(done, title, el("span", "le-grow"), undoButton);
  const tools = el("div", "le-tools");
  const snapChip = el("button", "mix-chip le-snap");
  const quantizeChip = el("button", "mix-chip le-quantize");
  const amountChip = el("button", "mix-chip le-amount");
  const lengthBox = el("span", "le-length");
  const shorter = el("button", "mix-chip", "−");
  const lengthText = el("span", "le-length-text");
  const longer = el("button", "mix-chip", "+");
  shorter.setAttribute("aria-label", "A bar shorter: what starts past the new end goes");
  longer.setAttribute("aria-label", "A bar longer: the end is silent");
  lengthBox.append(shorter, lengthText, longer);
  const selectChip = el("button", "mix-chip le-select");
  const nudgeBox = el("span", "le-nudge");
  const earlier = el("button", "mix-chip le-slide", "◂");
  const later = el("button", "mix-chip le-slide", "▸");
  nudgeBox.append(earlier, later);
  tools.append(nudgeBox, selectChip, lengthBox, snapChip, quantizeChip, amountChip);
  const body = el("div", "le-body sheet-scroll");
  const roll = el("div", "le-roll");
  const strengthLabel = el("p", "mix-label le-strength-label");
  const strength = el("div", "le-lane le-strength");
  body.append(roll, strengthLabel, strength);
  const foot = el("div", "le-foot");
  const deleteButton = el("button", "le-delete", "Delete");
  const duplicateButton = el("button", "le-duplicate", "Duplicate");
  const trigButton = el("button", "le-trig");
  const chosenText = el("span", "le-chosen");
  foot.append(deleteButton, duplicateButton, trigButton, chosenText);
  element.append(grab, head, tools, body, foot);

  let snap: (typeof SNAPS)[number] = SNAPS[1];
  let amount: number = 1;
  /** The row in hand: the length, slide and strength act on it. */
  let current: number | undefined;
  /** The selected hits: each its row and its marks. */
  let selected: { row: number; marks: readonly number[] }[] = [];
  /** Loops made editable here, so a loop that changes underneath (halved in Mix, a new ring) is made so again. */
  const ready = new WeakSet<Loop>();
  /** Undo: the loops as they were before each change, one entry a change however many loops it touched. */
  const undo: { id: number; loop: Loop; conditions: Map<number, Condition> }[][] = [];
  /** A drag's picture of a row before it is applied. */
  let preview: { id: number; loop: Loop } | undefined;

  const rowOf = (id: number | undefined) => (id === undefined ? undefined : hooks.rows().find((r) => r.id === id));
  const loopOf = (row: EditRow) => (preview?.id === row.id ? preview.loop : row.play.loop);
  /** Make every row's loop editable: each mark its own, its trigs carried across. */
  const prepare = () => {
    for (const row of hooks.rows()) {
      if (row.locked || ready.has(row.play.loop)) continue;
      const { loop, was } = editable(row.play.loop);
      const conditions = new Map<number, Condition>();
      for (const [mark, old] of was) {
        const condition = old === undefined ? undefined : row.play.conditions.get(old);
        if (condition !== undefined) conditions.set(mark, condition);
      }
      ready.add(loop);
      hooks.set(row, loop, conditions);
    }
  };
  /** Apply changes to rows as one, keeping how they were for one Undo. */
  const changeAll = (changes: readonly { row: EditRow; loop: Loop; conditions?: ReadonlyMap<number, Condition> }[]) => {
    preview = undefined;
    const real = changes.filter((c) => c.loop !== c.row.play.loop || c.conditions !== undefined);
    if (real.length > 0) undo.push(real.map(({ row }) => ({ id: row.id, loop: row.play.loop, conditions: new Map(row.play.conditions) })));
    for (const { row, loop, conditions } of real) {
      ready.add(loop);
      hooks.set(row, loop, conditions ?? row.play.conditions);
    }
    draw();
  };
  const change = (row: EditRow, loop: Loop, conditions?: ReadonlyMap<number, Condition>) => changeAll([{ row, loop, ...(conditions ? { conditions } : {}) }]);
  const hitsIn = (row: EditRow) => hitsOf(loopOf(row), hooks.holds);
  const nudgeStep = () => (snap.step > 0 ? snap.step : FINE);
  const isSelected = (id: number, hit: Hit) => selected.some((s) => s.row === id && hit.marks.some((m) => s.marks.includes(m)));
  /** The selected hits as they are now, those of one loop with the same row: the hook makes its rows afresh each time it is asked. */
  const picks = (): { row: EditRow; hit: Hit }[] => {
    const out: { row: EditRow; hit: Hit }[] = [];
    const rows = new Map(hooks.rows().map((row) => [row.id, row]));
    for (const s of selected) {
      const row = rows.get(s.row);
      const hit = row === undefined || row.locked ? undefined : hitsIn(row).find((h) => h.marks.some((m) => s.marks.includes(m)));
      if (row !== undefined && hit !== undefined) out.push({ row, hit });
    }
    return out;
  };
  const toggle = (id: number, hit: Hit) => {
    selected = isSelected(id, hit) ? selected.filter((s) => !(s.row === id && hit.marks.some((m) => s.marks.includes(m)))) : [...selected, { row: id, marks: hit.marks }];
  };
  const editableRows = () => hooks.rows().filter((r) => !r.locked);
  const hitCount = () => editableRows().reduce((n, row) => n + hitsIn(row).length, 0);
  /** What nudge and Quantize act on: the selection, or every hit when nothing or everything is selected. */
  const acted = (): { row: EditRow; hits: Hit[]; whole: boolean }[] => {
    const chosen = picks();
    const everything = chosen.length === 0 || chosen.length >= hitCount();
    return editableRows()
      .map((row) => {
        const all = hitsIn(row);
        const hits = everything ? all : chosen.filter((p) => p.row.id === row.id).map((p) => p.hit);
        return { row, hits, whole: hits.length === all.length && all.length > 0 };
      })
      .filter((it) => it.hits.length > 0);
  };
  /** The view's span: the longest loop, at least a bar. */
  const span = () => Math.max(BEATS_PER_BAR, ...hooks.rows().map((r) => r.play.loop.length));
  /** Where a loop's own time is drawn: its place on the clock, round its length. */
  const shown = (loop: Loop, at: number) => wrap(loop.origin + at, loop.length);
  const pct = (beats: number, of: number) => `${((beats / of) * 100).toFixed(4)}%`;

  // ---- Drawing ----
  const lanes = new Map<number, { lane: HTMLElement; head: HTMLElement }>();
  let look = "";
  const draw = () => {
    const rows = hooks.rows();
    if (current === undefined || rowOf(current) === undefined) current = rows.find((r) => !r.locked)?.id;
    if (selected.length > 0) {
      const live = picks();
      selected = selected.filter((s) => live.some((p) => p.row.id === s.row && p.hit.marks.some((m) => s.marks.includes(m))));
    }
    const v = span();
    roll.replaceChildren();
    lanes.clear();
    // The ruler: bars and beats over the longest loop.
    const ruler = el("div", "le-ruler");
    const rulerTrack = el("div", "le-track");
    for (let beat = 0; beat < v; beat++) {
      if (v > 16 && beat % BEATS_PER_BAR !== 0) continue;
      const label = el("span", beat % BEATS_PER_BAR === 0 ? "bar" : "", beat % BEATS_PER_BAR === 0 ? String(beat / BEATS_PER_BAR + 1) : `.${(beat % BEATS_PER_BAR) + 1}`);
      label.style.left = pct(beat, v);
      rulerTrack.append(label);
    }
    ruler.append(el("span", "le-name"), rulerTrack);
    roll.append(ruler);
    if (rows.length === 0) roll.append(emptyView("No loops yet", { label: "Record a loop", icon: "record", run: () => {
      close();
      hooks.record();
    } }));
    for (const row of rows) {
      const loop = loopOf(row);
      const line = el("div", "le-row");
      line.classList.toggle("current", row.id === current);
      line.classList.toggle("locked", row.locked);
      const name = el("button", "le-name");
      name.append(row.name, el("small", "", `${+(loop.length / BEATS_PER_BAR).toFixed(2)} bar${loop.length === BEATS_PER_BAR ? "" : "s"}${row.locked ? " · rolling" : ""}`));
      name.setAttribute("aria-label", `${row.name}'s loop${row.id === current ? ", in hand" : ""}: tap to work on it`);
      name.addEventListener("click", () => {
        current = row.id;
        draw();
      });
      const lane = el("div", "le-lane le-track");
      lane.dataset.row = String(row.id);
      const playhead = el("i", "le-head");
      lanes.set(row.id, { lane, head: playhead });
      fillLane(row, v);
      if (!row.locked) laneGestures(lane, row.id);
      line.append(name, lane);
      roll.append(line);
    }
    drawStrength(v);
    drawTools();
    look = rows.map((r) => `${r.id}:${r.locked}`).join() + `|${v}`;
  };
  /** A lane's grid, hits and playhead, drawn again in place: a drag keeps its lane, and its finger. */
  const fillLane = (row: EditRow, v: number) => {
    const it = lanes.get(row.id);
    if (it === undefined) return;
    const { lane, head: playhead } = it;
    const loop = loopOf(row);
    lane.replaceChildren();
    // Grid lines: beats and bars, and the snap's lines between when they fit.
    const step = snap.step > 0 && v <= 16 ? snap.step : 1;
    for (let t = 0; t < v - 1e-9; t += step) {
      const g = el("i", Math.abs(t % BEATS_PER_BAR) < 1e-6 ? "gl bar" : Math.abs(t - Math.round(t)) < 1e-6 ? "gl beat" : "gl");
      g.style.left = pct(t, v);
      lane.append(g);
    }
    // Its end, when shorter than the view: past it, it plays again.
    if (loop.length < v - 1e-9) {
      const again = el("i", "le-again");
      again.style.left = pct(loop.length, v);
      lane.append(again);
    }
    hitsIn(row).forEach((hit, index) => {
      const isChosen = isSelected(row.id, hit);
      const length = hit.to === undefined ? 0 : hit.to - hit.from;
      for (let k = 0; k * loop.length < v - 1e-9; k++) {
        const start = shown(loop, hit.from) + k * loop.length;
        // A hold that crosses the loop's place on the clock is drawn in two.
        const pieces: [number, number, boolean][] = [];
        const end = start + length;
        const fold = (k + 1) * loop.length;
        if (end > fold + 1e-9) pieces.push([start, fold, false], [k * loop.length, k * loop.length + end - fold, true]);
        else pieces.push([start, end, true]);
        for (const [a, b, last] of pieces) {
          if (a >= v - 1e-9) continue;
          const block = el("i", `le-hit${hit.hold ? " hold" : hit.to === undefined ? " sound" : ""}${k > 0 ? " echo" : ""}${isChosen ? " sel" : ""}`);
          block.style.left = pct(a, v);
          if (hit.to !== undefined) block.style.width = `max(${pct(Math.min(b, v) - a, v)}, 8px)`;
          block.style.setProperty("--hit", hooks.colour(hit.target));
          block.style.opacity = String(k > 0 ? 0.3 : 0.45 + 0.55 * hit.value);
          if (k === 0) {
            block.dataset.hit = String(index);
            if (hit.hold && last) block.dataset.edge = "1";
          }
          lane.append(block);
        }
      }
    });
    lane.append(playhead);
  };
  const drawStrength = (v: number) => {
    strength.replaceChildren();
    const row = rowOf(current);
    strengthLabel.textContent = row === undefined ? "Strength" : `Strength · ${row.name}`;
    if (row === undefined) return;
    const loop = loopOf(row);
    hitsIn(row).forEach((hit, index) => {
      const bar = el("i", "le-bar");
      bar.style.left = pct(shown(loop, hit.from), v);
      bar.style.height = `${(hit.value * 100).toFixed(1)}%`;
      bar.style.setProperty("--hit", hooks.colour(hit.target));
      bar.classList.toggle("sel", isSelected(row.id, hit));
      bar.dataset.hit = String(index);
      strength.append(bar);
    });
  };
  const drawTools = () => {
    snapChip.innerHTML = `Snap <b>${snap.name}</b>`;
    snapChip.setAttribute("aria-label", `Snap to ${snap.name === "off" ? "nothing" : snap.name}: tap for ${SNAPS[(SNAPS.indexOf(snap) + 1) % SNAPS.length]!.name}`);
    const chosen = picks();
    const all = hitCount();
    const everything = chosen.length === 0 || chosen.length >= all;
    const what = everything ? "every hit of every loop" : chosen.length === 1 ? "the selected hit" : `the ${chosen.length} selected hits`;
    quantizeChip.textContent = everything ? "Quantize all" : `Quantize ${chosen.length === 1 ? "hit" : chosen.length}`;
    quantizeChip.disabled = snap.step === 0 || all === 0;
    quantizeChip.setAttribute("aria-label", `Move ${what} ${Math.round(amount * 100)}% of the way onto the ${snap.name} grid`);
    amountChip.textContent = `${Math.round(amount * 100)}%`;
    amountChip.setAttribute("aria-label", `How far Quantize moves: ${Math.round(amount * 100)}%. Tap to change`);
    const row = rowOf(current);
    const bars = row === undefined ? 0 : row.play.loop.length / BEATS_PER_BAR;
    lengthText.textContent = row === undefined ? "–" : `${+bars.toFixed(2)} bar${bars === 1 ? "" : "s"}`;
    shorter.disabled = row === undefined || row.play.loop.length <= BEATS_PER_BAR + 1e-9;
    longer.disabled = row === undefined || row.play.loop.length >= 32 - 1e-9;
    selectChip.textContent = chosen.length > 0 ? "Select none" : "Select all";
    selectChip.disabled = all === 0;
    selectChip.setAttribute("aria-label", chosen.length > 0 ? `Select none: ${chosen.length} selected` : "Select every hit of every loop");
    earlier.disabled = later.disabled = all === 0;
    earlier.setAttribute("aria-label", `Nudge ${what} ${snap.step > 0 ? snap.name : "a little"} earlier`);
    later.setAttribute("aria-label", `Nudge ${what} ${snap.step > 0 ? snap.name : "a little"} later`);
    undoButton.disabled = undo.length === 0;
    foot.hidden = chosen.length === 0;
    if (chosen.length > 0) {
      const first = chosen[0]!;
      const condition = first.hit.marks.map((m) => first.row.play.conditions.get(m)).find((c) => c !== undefined) ?? "always";
      trigButton.textContent = `Trig: ${CONDITIONS.find((c) => c.condition === condition)?.name ?? condition}`;
      trigButton.setAttribute("aria-label", `When ${chosen.length === 1 ? "it plays" : "they play"}: ${condition}. Tap for the next`);
      duplicateButton.disabled = chosen.length !== 1;
      chosenText.textContent = chosen.length === 1 ? `${first.row.name} · ${Math.round(first.hit.value * 100)}%` : `${chosen.length} selected`;
    }
  };

  // ---- A finger on a lane: a hit moved or stretched, chosen, or a copy made ----
  function laneGestures(lane: HTMLElement, id: number) {
    lane.addEventListener("pointerdown", (event) => {
      const row = rowOf(id);
      if (event.button !== 0 || row === undefined) return;
      event.preventDefault();
      lane.setPointerCapture(event.pointerId);
      current = id;
      const box = lane.getBoundingClientRect();
      const v = span();
      const perBeat = box.width / v;
      const hits = hitsIn(row);
      // The hit under the finger, or the nearest within reach: a tap is a thin block.
      let block = (event.target as Element).closest<HTMLElement>(".le-hit[data-hit]");
      if (block === null) {
        let best = GRAB;
        for (const it of lane.querySelectorAll<HTMLElement>(".le-hit[data-hit]")) {
          const r = it.getBoundingClientRect();
          const d = event.clientX < r.left ? r.left - event.clientX : event.clientX > r.right ? event.clientX - r.right : 0;
          if (d < best) [best, block] = [d, it];
        }
      }
      const hit = block === null ? undefined : hits[Number(block.dataset.hit)];
      // A hold's end: within reach of its right side, on the piece that ends it.
      const edge = hit === undefined || !hit.hold ? null : lane.querySelector<HTMLElement>(`.le-hit[data-hit="${block!.dataset.hit}"][data-edge]`);
      const stretching = edge !== null && Math.abs(event.clientX - edge.getBoundingClientRect().right) <= EDGE;
      const x0 = event.clientX;
      let dragged = false;
      const loop = row.play.loop;
      const edited = (dx: number): Loop | undefined => {
        if (hit === undefined) return undefined;
        const by = dx / perBeat;
        if (stretching) {
          const to = snap.step > 0 ? snapped(loop, hit.to! + by, snap.step) : hit.to! + by;
          return stretch(loop, hit.marks, to, hooks.holds);
        }
        const from = snap.step > 0 ? snapped(loop, hit.from + by, snap.step) : hit.from + by;
        return move(loop, hit.marks, from - hit.from);
      };
      const moveAt = (e: PointerEvent) => {
        if (e.pointerId !== event.pointerId) return;
        const dx = e.clientX - x0;
        if (!dragged && Math.abs(dx) < DRAG_FROM) return;
        dragged = true;
        const next = edited(dx);
        if (next !== undefined) {
          preview = { id, loop: next };
          if (!isSelected(id, hit!)) selected = [{ row: id, marks: hit!.marks }];
          fillLane(rowOf(id) ?? row, span());
          drawStrength(span());
        }
      };
      const end = (e: PointerEvent) => {
        if (e.pointerId !== event.pointerId) return;
        lane.removeEventListener("pointermove", moveAt);
        lane.removeEventListener("pointerup", end);
        lane.removeEventListener("pointercancel", end);
        const live = rowOf(id);
        if (live === undefined) return;
        if (dragged) {
          const next = e.type === "pointerup" ? edited(e.clientX - x0) : undefined;
          preview = undefined;
          if (next !== undefined) change(live, next);
          else draw();
          return;
        }
        if (e.type !== "pointerup") return;
        if (hit !== undefined) {
          toggle(id, hit);
          draw();
          return;
        }
        // An empty step: the selection cleared, or with none, a copy of the row's nearest hit there.
        if (selected.length > 0) {
          selected = [];
          draw();
          return;
        }
        if (hits.length === 0) return;
        const shownAt = ((e.clientX - box.left) / box.width) * v;
        const at = wrap(shownAt - loop.origin, loop.length);
        const where = snap.step > 0 ? snapped(loop, at, snap.step) : at;
        const near = (h: Hit) => Math.min(wrap(h.from - at, loop.length), wrap(at - h.from, loop.length));
        const nearest = hits.reduce((a, b) => (near(b) < near(a) ? b : a));
        change(live, copy(loop, nearest.marks, where).loop);
      };
      lane.addEventListener("pointermove", moveAt);
      lane.addEventListener("pointerup", end);
      lane.addEventListener("pointercancel", end);
    });
  }
  // Strength: a bar dragged up and down.
  strength.addEventListener("pointerdown", (event) => {
    const row = rowOf(current);
    const bar = (event.target as Element).closest<HTMLElement>(".le-bar");
    if (event.button !== 0 || row === undefined || bar === null || row.locked) return;
    event.preventDefault();
    strength.setPointerCapture(event.pointerId);
    const hit = hitsIn(row)[Number(bar.dataset.hit)];
    if (hit === undefined) return;
    selected = [{ row: row.id, marks: hit.marks }];
    const loop = row.play.loop;
    const valueAt = (e: PointerEvent) => {
      const box = strength.getBoundingClientRect();
      return Math.min(1, Math.max(0.05, (box.bottom - e.clientY) / box.height));
    };
    const moveAt = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      preview = { id: row.id, loop: strengthen(loop, hit.marks, valueAt(e)) };
      draw();
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      strength.removeEventListener("pointermove", moveAt);
      strength.removeEventListener("pointerup", end);
      strength.removeEventListener("pointercancel", end);
      if (e.type === "pointerup") change(row, strengthen(loop, hit.marks, valueAt(e)));
      else {
        preview = undefined;
        draw();
      }
    };
    strength.addEventListener("pointermove", moveAt);
    strength.addEventListener("pointerup", end);
    strength.addEventListener("pointercancel", end);
    moveAt(event);
  });

  // ---- The toolbar and the chosen hit's bar ----
  snapChip.addEventListener("click", () => {
    snap = SNAPS[(SNAPS.indexOf(snap) + 1) % SNAPS.length]!;
    draw();
  });
  amountChip.addEventListener("click", () => {
    amount = AMOUNTS[(AMOUNTS.indexOf(amount as (typeof AMOUNTS)[number]) + 1) % AMOUNTS.length]!;
    draw();
  });
  quantizeChip.addEventListener("click", () => {
    if (snap.step === 0) return;
    changeAll(acted().map(({ row, hits }) => ({ row, loop: quantize(row.play.loop, hits, snap.step, amount) })));
  });
  const resizeBy = (bars: number) => {
    const row = rowOf(current);
    if (row === undefined || row.locked) return;
    const length = row.play.loop.length + bars * BEATS_PER_BAR;
    if (length < BEATS_PER_BAR - 1e-9 || length > 32 + 1e-9) return;
    change(row, cut(row.play.loop, length));
  };
  shorter.addEventListener("click", () => resizeBy(-1));
  longer.addEventListener("click", () => resizeBy(1));
  /** Nudge the selection, or every hit, a snap step: a whole loop moves on the clock, so nothing wraps or is cut. */
  const nudge = (sign: number) => {
    const by = sign * nudgeStep();
    changeAll(acted().map(({ row, hits, whole }) => ({ row, loop: whole ? slide(row.play.loop, by) : hits.reduce((loop, hit) => move(loop, hit.marks, by), row.play.loop) })));
  };
  earlier.addEventListener("click", () => nudge(-1));
  later.addEventListener("click", () => nudge(1));
  selectChip.addEventListener("click", () => {
    selected = selected.length > 0 ? [] : editableRows().flatMap((row) => hitsIn(row).map((hit) => ({ row: row.id, marks: hit.marks })));
    draw();
  });
  deleteButton.addEventListener("click", () => {
    const chosen = picks();
    selected = [];
    const rows = [...new Set(chosen.map((p) => p.row))];
    changeAll(rows.map((row) => ({ row, loop: chosen.filter((p) => p.row === row).reduce((loop, p) => remove(loop, p.hit.marks), row.play.loop) })));
  });
  duplicateButton.addEventListener("click", () => {
    const chosen = picks();
    if (chosen.length !== 1) return;
    // To the next step free of the row's hits.
    const { row, hit } = chosen[0]!;
    const loop = row.play.loop;
    const step = snap.step > 0 ? snap.step : 0.25;
    const taken = hitsIn(row).map((h) => h.from);
    let at = hit.from + step;
    for (let tries = 0; tries < loop.length / step && taken.some((t) => Math.abs(wrap(t - at, loop.length)) < 1e-6); tries++) at += step;
    const made = copy(loop, hit.marks, wrap(at, loop.length));
    selected = [{ row: row.id, marks: made.marks }];
    change(row, made.loop);
  });
  trigButton.addEventListener("click", () => {
    const chosen = picks();
    if (chosen.length === 0) return;
    const first = chosen[0]!;
    const now = first.hit.marks.map((m) => first.row.play.conditions.get(m)).find((c) => c !== undefined) ?? "always";
    const next = CONDITIONS[(CONDITIONS.findIndex((c) => c.condition === now) + 1) % CONDITIONS.length]!.condition;
    const rows = [...new Set(chosen.map((p) => p.row))];
    changeAll(rows.map((row) => {
      const conditions = new Map(row.play.conditions);
      for (const { hit } of chosen.filter((p) => p.row === row)) {
        for (const mark of hit.marks) {
          if (next === "always") conditions.delete(mark);
          else conditions.set(mark, next);
        }
      }
      return { row, loop: row.play.loop, conditions };
    }));
  });
  undoButton.addEventListener("click", () => {
    for (const last of undo.pop() ?? []) {
      const row = rowOf(last.id);
      if (row === undefined) continue;
      ready.add(last.loop);
      hooks.set(row, last.loop, last.conditions);
    }
    draw();
  });
  element.addEventListener("keydown", (event) => {
    if ((event.target as Element).closest("button") !== null) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") nudge(event.key === "ArrowRight" ? 1 : -1);
    else if ((event.key === "Delete" || event.key === "Backspace") && selected.length > 0) deleteButton.click();
    else return;
    event.preventDefault();
  });
  const close = () => {
    if (element.hidden) return;
    element.hidden = true;
    preview = undefined;
    selected = [];
    undo.length = 0;
    back.closed();
    hooks.closed();
  };
  const back = backCloses(close);
  done.addEventListener("click", close);

  return {
    element,
    open(id) {
      undo.length = 0;
      selected = [];
      preview = undefined;
      current = id;
      element.hidden = false;
      back.opened();
      prepare();
      draw();
      element.focus({ preventScroll: true });
    },
    close,
    isOpen: () => !element.hidden,
    update() {
      if (element.hidden) return;
      const rows = hooks.rows();
      const v = span();
      if (rows.some((r) => !r.locked && !ready.has(r.play.loop) && preview?.id !== r.id)) prepare();
      if (rows.map((r) => `${r.id}:${r.locked}`).join() + `|${v}` !== look || rows.some((r) => !r.locked && !ready.has(r.play.loop))) draw();
      for (const row of rows) {
        const it = lanes.get(row.id);
        if (it === undefined) continue;
        const { loop, position } = row.play;
        it.head.style.left = pct(wrap(loop.origin + position, loop.length), v);
      }
    },
  };
}
