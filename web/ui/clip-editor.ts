// The clip editor: a sound's waveform, with a lane per shape of mark under it,
// after a DAW's clip view (docs/interaction-plan.md, slice 3).
//
//   the wave       touch it to play from there; drag it sideways to scroll
//   beat lane      touch empty space to add a beat (hit); touch one to choose
//                  it, drag it to move it
//   hold lane      drag across empty space to make a hold (note); drag an
//                  edge to move it, stopping at its neighbour; touch one to choose it
//   the bar        ✨ the wand, ● record by playing along, undo, what it
//                  drives, zoom − +
//   the detail     the chosen mark's times and strength, to type, and delete
//
// The lanes are one focusable region: ← → move the cursor (Shift: by a
// tenth), H adds a beat, N starts or ends a hold, Tab moves between marks,
// Delete removes, Space plays or stops, Ctrl/Cmd+Z undoes.

import type { SoundRecord } from "../audio/store.ts";
import { monoSamples, type Player } from "../audio/player.ts";
import { suggestMarks, volumeCurve } from "../sources/analyse.ts";
import { checkMarks, isSpan, type Mark } from "../sources/clip.ts";
import { addMoment, addSpan, inOrder, moveEdge, moveMoment, recordedMarks, removeMark, setMark, type Press } from "../sources/marks.ts";
import { plainName, SHAPE_COLOURS, SHAPE_GLYPHS, VOCABULARY } from "../vocabulary.ts";

export interface ClipHost {
  buffer(record: SoundRecord): Promise<AudioBuffer>;
  /** Play `record` from `from` seconds; `ended` when it stops by itself. */
  play(record: SoundRecord, from: number, ended?: () => void): Promise<void>;
  stop(record: SoundRecord): void;
  /** Keep the changed record, and show it. */
  save(record: SoundRecord): void;
  say(text: string, ...actions: { label: string; act: () => void }[]): void;
  /** The entities a sound can drive: those that read at least one of its words. */
  targets(record: SoundRecord): readonly { name: string; label: string }[];
}

export interface ClipEditor {
  show(record: SoundRecord | undefined): void;
  /** Redraw: the playhead moves while a sound plays. */
  draw(): void;
}

/** The one word of each shape a lane offers: the vocabulary has one moment and one span. */
const MOMENT = "hit";
const SPAN = "note";
const ZOOMS = [1, 2, 4, 8];
/** Pixels: a touch this near a mark picks it; a drag must go this far to count. */
const NEAR = 14;
const EDGE = 12;
const MOVED = 8;

const seconds = (t: number) => `${t.toFixed(2)} s`;
const describe = (mark: Mark) =>
  isSpan(mark) ? `${plainName(mark.word)} ${mark.start.toFixed(2)} to ${mark.end.toFixed(2)} s` : `${plainName(mark.word)} at ${mark.at.toFixed(2)} s`;

export function createClipEditor(container: HTMLElement, player: Player, host: ClipHost): ClipEditor {
  const glyph = (word: keyof typeof VOCABULARY) => `<span style="color:${SHAPE_COLOURS[VOCABULARY[word].shape]}">${SHAPE_GLYPHS[VOCABULARY[word].shape]}</span>`;
  container.innerHTML = `
    <div class="mark-bar" role="toolbar" aria-label="Marks">
      <button type="button" class="wand" title="Mark it again from its loudness">✨ Wand</button>
      <button type="button" class="record" aria-pressed="false">● Record</button>
      <button type="button" class="undo" disabled>Undo</button>
      <label class="drives">Drives <select></select></label>
      <span class="zoom"><button type="button" class="out" aria-label="Zoom out">−</button><button type="button" class="in" aria-label="Zoom in">+</button></span>
    </div>
    <div class="clip-grid">
      <span class="lane-name wave-name" aria-hidden="true"></span>
      <div class="scroller" tabindex="0" role="group"
        aria-label="Marks. Arrows move the cursor, H adds a beat, N starts or ends a hold, Tab moves between marks, Delete removes, Space plays">
        <div class="track">
          <canvas class="wave-lane" aria-hidden="true"></canvas>
          <canvas class="lane moments" aria-hidden="true"></canvas>
          <canvas class="lane spans" aria-hidden="true"></canvas>
        </div>
      </div>
      <span class="lane-name" style="grid-row: 2" aria-hidden="true">${glyph(MOMENT)} ${VOCABULARY[MOMENT].label}</span>
      <span class="lane-name" style="grid-row: 3" aria-hidden="true">${glyph(SPAN)} ${VOCABULARY[SPAN].label}</span>
    </div>
    <button type="button" class="record-pad" hidden>Touch for a beat, hold for a hold</button>
    <div class="detail" hidden></div>
    <ol class="mark-list visually-hidden" aria-label="The marks"></ol>`;
  const $ = <T extends Element>(selector: string) => container.querySelector<T>(selector)!;
  const scroller = $<HTMLElement>(".scroller");
  const track = $<HTMLElement>(".track");
  const waveCanvas = $<HTMLCanvasElement>(".wave-lane");
  const momentCanvas = $<HTMLCanvasElement>(".moments");
  const spanCanvas = $<HTMLCanvasElement>(".spans");
  const detail = $<HTMLElement>(".detail");
  const list = $<HTMLOListElement>(".mark-list");
  const undoButton = $<HTMLButtonElement>(".undo");
  const recordButton = $<HTMLButtonElement>(".record");
  const pad = $<HTMLButtonElement>(".record-pad");
  const drives = $<HTMLSelectElement>(".drives select");
  drives.addEventListener("change", () => {
    if (record === undefined || drives.value === "") return;
    host.save({ ...record, target: drives.value });
    host.say(`${record.name} drives ${drives.selectedOptions[0]!.text}.`);
  });

  let record: SoundRecord | undefined;
  let chosen: number | undefined;
  let zoom = 0;
  /** Where the keyboard adds marks, in seconds. */
  let cursor = 0;
  /** A hold begun with N, waiting for its end. */
  let opened: number | undefined;
  /** Earlier marks of each sound, for Undo. */
  const undos = new Map<string, { marks: readonly Mark[]; auto: boolean }[]>();
  /**
   * A recording: the presses so far, one held now, whether its sound has
   * started, and the last moment of it heard (for a press still held when the
   * sound is stopped from elsewhere).
   */
  let recording: { presses: Press[]; down?: { at: number; by: Press["by"] }; started: boolean; heard: number } | undefined;

  const width = () => track.clientWidth;
  const timeAt = (clientX: number) => {
    const rect = track.getBoundingClientRect();
    return Math.min(record!.length, Math.max(0, ((clientX - rect.left) / rect.width) * record!.length));
  };
  const xOf = (t: number) => (t / record!.length) * width();

  // ---- Changing the marks ----------------------------------------------

  /** Keep `marks` as the sound's, with the old ones kept for Undo. */
  const change = (marks: readonly Mark[] | undefined, auto = false, quiet = false) => {
    if (record === undefined || marks === undefined) return false;
    const stack = undos.get(record.id) ?? [];
    stack.push({ marks: record.marks, auto: record.auto });
    if (stack.length > 50) stack.shift();
    undos.set(record.id, stack);
    if (!quiet) host.say("");
    host.save({ ...record, marks, auto });
    return true;
  };
  /** A change while dragging: the old marks were kept for Undo when the drag began. */
  const drag = (marks: readonly Mark[] | undefined) => {
    if (record === undefined || marks === undefined) return;
    host.save({ ...record, marks, auto: false });
  };
  const undo = () => {
    const before = record && undos.get(record.id)?.pop();
    if (record === undefined || before === undefined) return;
    chosen = undefined;
    host.save({ ...record, marks: before.marks, auto: before.auto });
    host.say("Undone.");
  };
  const remove = (index: number) => {
    const mark = record!.marks[index]!;
    chosen = undefined;
    change(removeMark(record!.marks, index), false, true);
    host.say(`${describe(mark)} removed.`, { label: "Undo", act: undo });
  };

  undoButton.addEventListener("click", undo);
  $<HTMLButtonElement>(".wand").addEventListener("click", async () => {
    if (record === undefined) return;
    const it = record;
    const buffer = await host.buffer(it);
    const marks = suggestMarks(volumeCurve(monoSamples(buffer, it.length), buffer.sampleRate));
    chosen = undefined;
    change(marks, true, true);
    host.say(`The wand marked ${it.name}.`, { label: "Undo", act: undo });
  });
  const zoomTo = (level: number) => {
    const middle = (scroller.scrollLeft + scroller.clientWidth / 2) / Math.max(1, track.clientWidth);
    zoom = Math.max(0, Math.min(ZOOMS.length - 1, level));
    track.style.width = `${ZOOMS[zoom]! * 100}%`;
    scroller.scrollLeft = middle * track.clientWidth - scroller.clientWidth / 2;
    $<HTMLButtonElement>(".out").disabled = zoom === 0;
    $<HTMLButtonElement>(".in").disabled = zoom === ZOOMS.length - 1;
    draw();
  };
  $<HTMLButtonElement>(".out").addEventListener("click", () => zoomTo(zoom - 1));
  $<HTMLButtonElement>(".in").addEventListener("click", () => zoomTo(zoom + 1));

  // ---- Recording by playing along ----------------------------------------

  const now = () => {
    const at = record && player.playing(record.id)?.position();
    if (at !== undefined && recording !== undefined) recording.heard = at;
    return at ?? recording?.heard ?? 0;
  };
  const press = (by: Press["by"]) => {
    if (recording === undefined || recording.down !== undefined) return;
    if (by === "hit") recording.presses.push({ down: now(), up: now(), by });
    else recording.down = { at: now(), by };
  };
  const lift = () => {
    if (recording?.down === undefined) return;
    recording.presses.push({ down: recording.down.at, up: now(), by: recording.down.by });
    recording.down = undefined;
  };
  /** End the recording, however its sound stopped, and keep what was played. */
  const finish = () => {
    if (recording === undefined || record === undefined) return;
    const it = recording;
    // Cleared first: stopping the sound below shows the panel again, which must not finish twice.
    recording = undefined;
    if (it.down !== undefined) it.presses.push({ down: it.down.at, up: player.playing(record.id) ? now() : it.heard, by: it.down.by });
    const marks = recordedMarks(it.presses, record.length);
    recordButton.textContent = "● Record";
    recordButton.setAttribute("aria-pressed", "false");
    pad.hidden = true;
    pad.classList.remove("down");
    if (marks.length === 0) {
      host.say("Nothing was marked; the marks are as they were.");
      return;
    }
    const problems = checkMarks(marks, record.length);
    if (problems.length > 0) {
      host.say(`The recording couldn't be kept: ${problems[0]}.`);
      return;
    }
    chosen = undefined;
    change(marks, false, true);
    const beats = marks.filter((m) => !isSpan(m)).length;
    const holds = marks.length - beats;
    host.say(`Recorded ${beats} beat${beats === 1 ? "" : "s"} and ${holds} hold${holds === 1 ? "" : "s"}.`, { label: "Undo", act: undo });
  };
  recordButton.addEventListener("click", async () => {
    if (record === undefined) return;
    if (recording !== undefined) {
      host.stop(record);
      finish();
      return;
    }
    recording = { presses: [], started: false, heard: 0 };
    recordButton.textContent = "■ Stop recording";
    recordButton.setAttribute("aria-pressed", "true");
    pad.hidden = false;
    pad.scrollIntoView({ block: "nearest" });
    host.say("Recording: play along on the pad, or with H and N. Your marks replace the old ones.");
    const it = recording;
    await host.play(record, 0, finish);
    it.started = true;
    // It could not play: nothing to record along with.
    if (recording === it && player.playing(record.id) === undefined) finish();
  });
  pad.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    pad.setPointerCapture(event.pointerId);
    pad.classList.add("down");
    press("pad");
  });
  const padUp = () => {
    pad.classList.remove("down");
    lift();
  };
  pad.addEventListener("pointerup", padUp);
  pad.addEventListener("pointercancel", padUp);

  // ---- Touching the wave and the lanes ----------------------------------

  // The wave: a touch plays from there; a drag scrolls (the browser's own pan).
  waveCanvas.addEventListener("click", (event) => {
    if (record === undefined || recording !== undefined) return;
    cursor = timeAt(event.clientX);
    void host.play(record, cursor);
  });

  /** The mark of `shape` under `x` in its lane: the nearest within reach, and which part. */
  const markAt = (clientX: number, span: boolean): { index: number; part: "at" | "start" | "end" | "body" } | undefined => {
    const x = clientX - track.getBoundingClientRect().left;
    let best: { index: number; part: "at" | "start" | "end" | "body"; d: number } | undefined;
    for (const [index, mark] of record!.marks.entries()) {
      if (isSpan(mark) !== span) continue;
      if (!isSpan(mark)) {
        const d = Math.abs(xOf(mark.at) - x);
        if (d <= NEAR && (best === undefined || d < best.d)) best = { index, part: "at", d };
        continue;
      }
      const [a, b] = [xOf(mark.start), xOf(mark.end)];
      // Edges first, so a short span can still be stretched.
      for (const [part, edge] of [["start", a], ["end", b]] as const) {
        const d = Math.abs(edge - x);
        if (d <= EDGE && (best === undefined || d < best.d)) best = { index, part, d };
      }
      if (best === undefined && x > a && x < b) best = { index, part: "body", d: EDGE };
    }
    return best;
  };

  const attachLane = (canvas: HTMLCanvasElement, span: boolean) => {
    let gesture: { id: number; x: number; t: number; found?: ReturnType<typeof markAt>; moved: boolean; scroll: number; start: readonly Mark[] } | undefined;
    canvas.addEventListener("pointerdown", (event) => {
      if (record === undefined || gesture !== undefined) return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      scroller.focus({ preventScroll: true });
      const found = markAt(event.clientX, span);
      gesture = { id: event.pointerId, x: event.clientX, t: timeAt(event.clientX), found, moved: false, scroll: scroller.scrollLeft, start: record.marks };
      if (found !== undefined) {
        chosen = found.index;
        showDetail();
        draw();
      }
    });
    canvas.addEventListener("pointermove", (event) => {
      if (gesture?.id !== event.pointerId || record === undefined) return;
      if (!gesture.moved && Math.abs(event.clientX - gesture.x) < MOVED) return;
      if (!gesture.moved) {
        gesture.moved = true;
        // The old marks are kept for Undo once, as the drag begins.
        if (gesture.found !== undefined && gesture.found.part !== "body") {
          const stack = undos.get(record.id) ?? [];
          stack.push({ marks: gesture.start, auto: record.auto });
          undos.set(record.id, stack);
        }
      }
      const t = timeAt(event.clientX);
      const found = gesture.found;
      if (found === undefined && span) {
        // A drag across empty space makes a hold, shown as it is drawn.
        const marks = addSpan(gesture.start, SPAN, gesture.t, t, record.length);
        if (marks !== undefined) {
          chosen = marks.length - 1;
          host.save({ ...record, marks, auto: false });
        }
      } else if (found === undefined || found.part === "body") {
        // Elsewhere, a drag scrolls.
        scroller.scrollLeft = gesture.scroll - (event.clientX - gesture.x);
      } else if (found.part === "at") drag(moveMoment(record.marks, found.index, t, record.length));
      else drag(moveEdge(record.marks, found.index, found.part, t, record.length));
    });
    const end = (event: PointerEvent) => {
      if (gesture?.id !== event.pointerId || record === undefined) return;
      const it = gesture;
      gesture = undefined;
      if (it.found === undefined && span && it.moved && record.marks !== it.start) {
        // The new hold: one Undo takes it away.
        const stack = undos.get(record.id) ?? [];
        stack.push({ marks: it.start, auto: record.auto });
        undos.set(record.id, stack);
        host.say(`${describe(record.marks[chosen!]!)} added.`);
      } else if (!it.moved && it.found === undefined) {
        if (span) {
          chosen = undefined;
          showDetail();
          draw();
        } else if (event.type === "pointerup") {
          // A beat is placed on lift, so a touch that became a scroll adds none.
          const marks = addMoment(record.marks, MOMENT, it.t, record.length);
          if (marks === undefined) return;
          chosen = marks.length - 1;
          change(marks, false, true);
          host.say(`${describe(marks.at(-1)!)} added.`);
        }
      }
      updateUndo();
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
  };
  attachLane(momentCanvas, false);
  attachLane(spanCanvas, true);

  // ---- The keyboard -------------------------------------------------------

  scroller.addEventListener("keyup", (event) => {
    if (recording !== undefined && event.key.toLowerCase() === "n") lift();
  });
  scroller.addEventListener("blur", () => {
    if (recording?.down?.by === "note") lift();
  });
  scroller.addEventListener("keydown", (event) => {
    if (record === undefined) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && key === "z") {
      event.preventDefault();
      undo();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (recording !== undefined) {
      if (key === "h" && !event.repeat) press("hit");
      else if (key === "n" && !event.repeat) press("note");
      else if (key === " ") recordButton.click();
      else return;
      event.preventDefault();
      return;
    }
    const step = event.shiftKey ? 0.1 : 0.01;
    if (key === "arrowleft" || key === "arrowright") {
      cursor = Math.min(record.length, Math.max(0, cursor + (key === "arrowleft" ? -step : step)));
      cursor = Math.round(cursor * 100) / 100;
      host.say(seconds(cursor));
    } else if (key === "h") {
      const marks = addMoment(record.marks, MOMENT, cursor, record.length);
      if (marks === undefined) host.say(`There is a beat at ${seconds(cursor)} already.`);
      else {
        chosen = marks.length - 1;
        change(marks, false, true);
        host.say(`${describe(marks.at(-1)!)} added.`);
      }
    } else if (key === "n") {
      if (opened === undefined) {
        opened = cursor;
        host.say(`A hold starts at ${seconds(cursor)}: move the cursor and press N to end it.`);
      } else {
        const marks = addSpan(record.marks, SPAN, opened, cursor, record.length);
        opened = undefined;
        if (marks === undefined) host.say("A hold can't go there.");
        else {
          chosen = marks.length - 1;
          change(marks, false, true);
          host.say(`${describe(marks.at(-1)!)} added.`);
        }
      }
    } else if (key === "tab" && record.marks.length > 0) {
      const order = inOrder(record.marks);
      const at = chosen === undefined ? -1 : order.indexOf(chosen);
      const next = at + (event.shiftKey ? -1 : 1);
      // At either end, Tab leaves the lanes as usual.
      if (next < 0 || next >= order.length) {
        chosen = undefined;
        showDetail();
        draw();
        return;
      }
      chosen = order[next]!;
      const mark = record.marks[chosen]!;
      cursor = isSpan(mark) ? mark.start : mark.at;
      host.say(describe(mark));
    } else if ((key === "delete" || key === "backspace") && chosen !== undefined) {
      remove(chosen);
    } else if (key === "escape") {
      chosen = undefined;
      opened = undefined;
    } else if (key === " ") {
      if (player.playing(record.id)) host.stop(record);
      else void host.play(record, cursor >= record.length ? 0 : cursor);
    } else return;
    event.preventDefault();
    showDetail();
    draw();
  });

  // ---- The chosen mark's detail ------------------------------------------

  const number = (label: string, value: number, max: number, set: (v: number) => void) => {
    const field = document.createElement("label");
    const input = document.createElement("input");
    input.type = "number";
    input.step = "0.01";
    input.min = "0";
    input.max = String(max);
    input.value = value.toFixed(2);
    input.addEventListener("change", () => set(Number(input.value)));
    field.append(label, " ", input);
    return field;
  };
  const showDetail = () => {
    const mark = record !== undefined && chosen !== undefined ? record.marks[chosen] : undefined;
    detail.hidden = mark === undefined;
    if (mark === undefined || record === undefined) {
      detail.replaceChildren();
      return;
    }
    const index = chosen!;
    const shape = isSpan(mark) ? "span" : "moment";
    const name = document.createElement("span");
    name.className = "which";
    name.style.color = SHAPE_COLOURS[shape];
    name.textContent = `${SHAPE_GLYPHS[shape]} ${plainName(mark.word)}`;
    const apply = (changes: Parameters<typeof setMark>[2]) => {
      const marks = setMark(record!.marks, index, changes, record!.length);
      if (marks === undefined) {
        const tried = { ...mark, ...changes } as Mark;
        host.say(checkMarks([tried], record!.length)[0] ?? "That would overlap another mark.");
        showDetail();
        return;
      }
      change(marks);
    };
    const fields = isSpan(mark)
      ? [number("from", mark.start, record.length, (start) => apply({ start })), number("to", mark.end, record.length, (end) => apply({ end }))]
      : [number("at", mark.at, record.length, (at) => apply({ at }))];
    const del = document.createElement("button");
    del.type = "button";
    del.className = "delete";
    del.textContent = "Delete";
    del.addEventListener("click", () => remove(index));
    detail.replaceChildren(name, ...fields, number("strength", mark.strength, 1, (strength) => apply({ strength })), del);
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
  const lines = (g: CanvasRenderingContext2D, h: number) => {
    const playing = record && player.playing(record.id);
    if (playing !== undefined && recording !== undefined) recording.heard = playing.position();
    if (playing !== undefined) {
      g.fillStyle = "#fff";
      g.fillRect(xOf(playing.position()) - 1, 0, 2, h);
    }
    if (document.activeElement === scroller) {
      g.fillStyle = "#ffffff80";
      for (let y = 0; y < h; y += 6) g.fillRect(xOf(cursor) - 0.5, y, 1, 3);
    }
  };

  const draw = () => {
    if (record === undefined || width() === 0) return;
    {
      const { g, w, h } = fit(waveCanvas);
      // A second's tick along the top, labelled where there is room.
      g.fillStyle = "#ffffff40";
      g.font = "10px system-ui, sans-serif";
      const every = record.length / (w / 60) > 1 ? Math.ceil(record.length / (w / 60)) : record.length > 4 ? 1 : 0.5;
      for (let t = 0; t <= record.length; t += every) {
        g.fillRect(xOf(t), 0, 1, 5);
        g.fillText(`${+t.toFixed(1)}`, xOf(t) + 3, 10);
      }
      g.fillStyle = "#9aa3d6";
      const bar = w / record.peaks.length;
      const middle = h / 2 + 5;
      record.peaks.forEach((peak, i) => {
        const half = Math.max(0.5, peak * (h / 2 - 8));
        g.fillRect(i * bar, middle - half, Math.max(1, bar - 0.5), half * 2);
      });
      lines(g, h);
    }
    {
      const { g, h } = fit(momentCanvas);
      for (const [i, mark] of record.marks.entries()) {
        if (isSpan(mark)) continue;
        const x = xOf(mark.at);
        g.fillStyle = SHAPE_COLOURS.moment;
        g.globalAlpha = 0.4 + 0.6 * mark.strength;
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
      lines(g, h);
    }
    {
      const { g, h } = fit(spanCanvas);
      for (const [i, mark] of record.marks.entries()) {
        if (!isSpan(mark)) continue;
        const [a, b] = [xOf(mark.start), xOf(mark.end)];
        g.fillStyle = SHAPE_COLOURS.span;
        g.globalAlpha = 0.25 + 0.35 * mark.strength;
        g.fillRect(a, 6, b - a, h - 12);
        g.globalAlpha = 1;
        // Handles at both ends.
        g.fillRect(a, 6, 3, h - 12);
        g.fillRect(b - 3, 6, 3, h - 12);
        if (i === chosen) {
          g.strokeStyle = "#fff";
          g.lineWidth = 2;
          g.strokeRect(a + 1, 5, b - a - 2, h - 10);
        }
      }
      if (opened !== undefined) {
        g.fillStyle = SHAPE_COLOURS.span + "60";
        g.fillRect(Math.min(xOf(opened), xOf(cursor)), 10, Math.abs(xOf(cursor) - xOf(opened)), h - 20);
      }
      lines(g, h);
    }
  };

  const updateUndo = () => {
    undoButton.disabled = record === undefined || (undos.get(record.id)?.length ?? 0) === 0;
  };

  new ResizeObserver(() => draw()).observe(scroller);
  scroller.addEventListener("focus", () => draw());
  scroller.addEventListener("blur", () => draw());

  return {
    show(next) {
      const switched = next?.id !== record?.id;
      if (recording !== undefined && record !== undefined && (switched || (recording.started && player.playing(record.id) === undefined))) {
        // Another sound chosen, or this one stopped from the list: the recording ends here.
        const old = record;
        finish();
        if (switched) host.stop(old);
      }
      record = next;
      container.hidden = next === undefined;
      if (next === undefined) return;
      if (switched) {
        chosen = undefined;
        opened = undefined;
        cursor = 0;
        zoomTo(0);
      }
      if (chosen !== undefined && chosen >= next.marks.length) chosen = undefined;
      $<HTMLElement>(".wave-name").textContent = next.name;
      const targets = host.targets(next);
      drives.replaceChildren(
        ...targets.map(({ name, label }) => new Option(label, name, false, name === next.target)),
        ...(targets.length === 0 ? [new Option("nothing reads its marks", "", true, true)] : []),
      );
      drives.disabled = targets.length === 0;
      list.replaceChildren(
        ...inOrder(next.marks).map((i) => {
          const item = document.createElement("li");
          item.textContent = describe(next.marks[i]!);
          return item;
        }),
      );
      updateUndo();
      showDetail();
      draw();
    },
    draw,
  };
}
