// The looper: in Play mode, a Loop button that captures what the person does
// and plays it back over and over, and a ring per loop (docs/loops-plan.md,
// mockup docs/mockups/loops.html).
//
//   ● Loop      pressed: armed. The first act starts the recording, so a loop
//               never begins with silence; pressed again first: cancelled
//   ■ 2.4 s     recording: pressed, the loop closes there and plays at once
//   a ring      each loop: a playhead going round, a mark for each act (a
//               tick for a moment, an arc for a hold, a dot for a source
//               started). A tap mutes or unmutes it; held, it offers Mute and
//               Remove
//
// Loops are live only. They play on the scene's clock (`step`), so pausing
// the scene pauses them, and they keep playing in Edit, as the scene does.
// Acts are recorded on the page's clock, to the millisecond.

import type { Acts } from "../acts.ts";
import { advance, close, letGo, marksOf, play, record, startRecording, type LoopPlay, type Recording, type TimedAct } from "../sources/loop.ts";
import { SHAPE_COLOURS, wordOf } from "../vocabulary.ts";

/** Milliseconds a ring is held before it offers Mute and Remove. */
const HOLD_FOR = 500;
/** The colour of a source started (a sound): the clip editor's handle yellow. */
const SOURCE_COLOUR = "#ffd35a";
const SVG = "http://www.w3.org/2000/svg";
const R = 27;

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
function ringMarks(acts: readonly TimedAct[], length: number, recording: boolean): string {
  let svg = recording
    ? `<circle cx="32" cy="32" r="${R}" stroke="#ff5c6c66" stroke-width="3" fill="#2a0f16"/>`
    : `<circle cx="32" cy="32" r="${R}" stroke="#2e3250" stroke-width="3" fill="#12131c"/>`;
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

export function attachLooper(container: HTMLElement, acts: Acts): Looper {
  /** Waiting for the first act, or recording; none: neither. */
  let recording: Recording | undefined;
  let unlisten: (() => void) | undefined;
  let count = 0;
  interface Ring { play: LoopPlay; element: HTMLButtonElement; head: SVGCircleElement; trail: SVGPathElement }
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
  menu.append(mute, remove);
  /** The recording's ring, while recording. */
  const draft = document.createElement("div");
  draft.className = "loop-ring recording";
  draft.setAttribute("aria-hidden", "true");
  strip.append(button, draft);
  container.append(hint, menu, strip);

  const stopRecording = () => {
    unlisten?.();
    unlisten = undefined;
    recording = undefined;
  };
  const closeNow = (now: number) => {
    if (recording === undefined) return;
    const loop = close(recording, now);
    stopRecording();
    if (loop !== undefined) addRing(play(loop, ++count));
    show();
  };
  const arm = () => {
    recording = startRecording();
    const kept = recording;
    unlisten = acts.listen((act) => record(kept, act, seconds()));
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
    press(seconds());
  });
  // A key's Enter or Space arrives as a click with no pointer.
  button.addEventListener("click", (event) => {
    if (event.detail === 0) press(seconds());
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
    svg.innerHTML = ringMarks(playing.loop.acts, playing.loop.length, false);
    const trail = document.createElementNS(SVG, "path");
    trail.setAttribute("stroke", "#ffffff40");
    trail.setAttribute("stroke-width", "3");
    trail.setAttribute("fill", "none");
    const head = document.createElementNS(SVG, "circle");
    head.setAttribute("r", "4.5");
    head.setAttribute("fill", "#fff");
    svg.append(trail, head);
    const length = Object.assign(document.createElement("span"), { className: "loop-length", textContent: `${playing.loop.length.toFixed(1)}s` });
    element.append(svg, length);
    const ring: Ring = { play: playing, element, head, trail };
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
      if (opened) return;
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
  const openMenu = (ring: Ring) => {
    chosen = ring;
    mute.textContent = ring.play.muted ? "Unmute" : "Mute";
    menu.hidden = false;
    const at = ring.element.getBoundingClientRect();
    const inside = container.getBoundingClientRect();
    menu.style.left = `${Math.max(0, at.left - inside.left - 20)}px`;
    menu.style.bottom = `${inside.bottom - at.top + 8}px`;
    for (const r of rings) r.element.classList.toggle("held", r === ring);
  };
  const closeMenu = () => {
    menu.hidden = true;
    chosen = undefined;
    for (const r of rings) r.element.classList.remove("held");
  };
  mute.addEventListener("click", () => {
    if (chosen !== undefined) setMuted(chosen, !chosen.play.muted);
    closeMenu();
  });
  remove.addEventListener("click", () => {
    if (chosen !== undefined) {
      for (const act of letGo(chosen.play)) acts.apply(act);
      chosen.element.remove();
      rings.splice(rings.indexOf(chosen), 1);
    }
    closeMenu();
    show();
  });
  // A touch anywhere else closes the menu.
  window.addEventListener("pointerdown", (event) => {
    if (!menu.hidden && !menu.contains(event.target as Node) && !(chosen?.element.contains(event.target as Node) ?? false)) closeMenu();
  }, { capture: true });

  let drawn = "";
  const show = () => {
    const state = recording === undefined ? "idle" : recording.start === undefined ? "armed" : "recording";
    button.dataset.state = state;
    hint.hidden = state !== "armed";
    draft.hidden = state !== "recording";
    const elapsed = recording?.start === undefined ? 0 : seconds() - recording.start;
    const label = state === "recording" ? `${elapsed.toFixed(1)} s` : "Loop";
    const now = `${state} ${label}`;
    if (now !== drawn) {
      drawn = now;
      button.innerHTML = `<i aria-hidden="true">${state === "recording" ? "■" : "●"}</i><span>${label}</span>`;
      button.setAttribute(
        "aria-label",
        state === "idle" ? "Record a loop" : state === "armed" ? "Waiting for your first touch: press to cancel" : "Recording: press to close the loop",
      );
    }
    if (recording?.start !== undefined) draft.innerHTML = `<svg viewBox="0 0 64 64">${ringMarks(recording.acts, Math.max(elapsed, 0.001), true)}</svg>`;
    for (const ring of rings) {
      const { position, loop, muted } = ring.play;
      ring.element.classList.toggle("muted", muted);
      ring.element.setAttribute("aria-label", `Loop of ${loop.length.toFixed(1)} seconds${muted ? ", muted" : ""}: tap to ${muted ? "unmute" : "mute"}, hold for more`);
      const f = position / loop.length;
      const [x, y] = point(f, R);
      ring.head.setAttribute("cx", x.toFixed(2));
      ring.head.setAttribute("cy", y.toFixed(2));
      ring.trail.setAttribute("d", f > 0.01 ? arc(Math.max(0, f - 0.15), f, R) : "");
    }
  };
  show();

  return {
    step(dt) {
      for (const ring of rings) for (const act of advance(ring.play, dt)) acts.apply(act);
    },
    update: show,
    // A muted loop keeps its time, so it counts too.
    active: () => recording?.start !== undefined || rings.length > 0,
    leave() {
      closeMenu();
      if (recording?.start !== undefined) closeNow(seconds());
      else if (recording !== undefined) stopRecording();
      show();
    },
  };
}
