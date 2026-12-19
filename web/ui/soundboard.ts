// The soundboard: in Play mode, a pad per sound along the bottom of the scene
// (docs/interaction-plan.md, slice 5). A sound is one interaction: a touch on
// its pad plays it from the start, and its marks reach every entity that listens to them.
//
//   - shown only in Play mode, and only when a sound exists;
//   - a pad fires as the finger comes down, not on lift, so it is felt at once,
//     and a touch on a playing pad starts it again; its ■ stops it;
//   - at most two rows, never a sideways scroll; in landscape on a phone, a
//     column at the side;
//   - after 5 s without a touch it fades to a quarter, and comes back at a
//     touch near the bottom of the screen or on it.

import type { Sounds } from "./sounds.ts";

/** Milliseconds untouched before the board fades. */
const FADE_AFTER = 5000;
/** How near the board, in CSS pixels, a touch wakes it. */
const NEAR = 48;

export interface Soundboard {
  /** The sounds, or what plays, changed. */
  update(): void;
  /** Play mode began: the board is measured, and shows at full strength. */
  entered(): void;
}

/**
 * `act` starts (`down`) or stops a sound as the person's act (web/acts.ts), so
 * a loop can record it; by default the sound is played or stopped directly.
 */
export function attachSoundboard(
  board: HTMLElement,
  sounds: Sounds,
  act: (id: string, down: boolean) => void = (id, down) => (down ? sounds.restart(id) : sounds.stop(id)),
): Soundboard {
  let timer: number | undefined;
  const wake = () => {
    board.classList.remove("faded");
    window.clearTimeout(timer);
    timer = window.setTimeout(() => board.classList.add("faded"), FADE_AFTER);
  };
  // A touch near the board brings it back: in the lowest quarter of the
  // screen, or near the column at the side in landscape (48.L2).
  window.addEventListener("pointerdown", (event) => {
    if (document.body.dataset.mode !== "play" || board.hidden) return;
    const rect = board.getBoundingClientRect();
    const near = board.classList.contains("side")
      ? event.clientX > rect.left - NEAR && event.clientY > rect.top - NEAR
      : event.clientY > Math.min(window.innerHeight * 0.75, rect.top - NEAR);
    if (near) wake();
  }, { capture: true });

  const fire = (id: string) => {
    wake();
    act(id, true);
  };

  const update = () => {
    const list = sounds.list();
    board.hidden = list.length === 0;
    // Two rows at most (one column in landscape): the rest wait in Edit's list.
    const side = window.matchMedia("(orientation: landscape) and (max-height: 500px)").matches;
    board.classList.toggle("side", side);
    // How many pads fit: across the board's inside, less its padding, with a
    // gap between pads; down the column in landscape. When some do not fit,
    // the last place counts them.
    // The sizes come from the page's CSS (48.L5): the narrowest pad, a pad's height, the gap.
    const style = getComputedStyle(board);
    const css = (name: string) => parseFloat(style.getPropertyValue(name));
    const [PAD, PAD_HEIGHT, GAP] = [css("--pad"), css("--pad-height"), css("--gap")];
    const inside = side
      ? board.getBoundingClientRect().height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      : (board.clientWidth || window.innerWidth) - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const fit = Math.max(1, Math.floor((inside + GAP) / ((side ? PAD_HEIGHT : PAD) + GAP)));
    const places = side ? fit : fit * 2;
    const room = list.length > places ? Math.max(1, places - 1) : places;
    const shown = list.slice(0, room);
    // Pads are kept by sound and changed in place, so a pad under a finger, or
    // with focus, survives a sound starting or stopping.
    const wanted = new Set(shown.map((sound) => sound.id));
    for (const [id, pad] of pads) if (!wanted.has(id)) {
      pad.element.remove();
      pads.delete(id);
    }
    let after: Element | null = null;
    for (const sound of shown) {
      const pad = pads.get(sound.id) ?? padFor(sound.id);
      pad.name = sound.name;
      pad.element.classList.toggle("playing", sound.playing);
      // The name in its own span, cut with an ellipsis: Safari doesn't cut text inside a button.
      const label = pad.play.firstElementChild as HTMLElement;
      if (label.textContent !== sound.name) label.textContent = sound.name;
      // Playing is said, not only shown (48.L1).
      // A looping sound's pad starts and stops it; a one-shot's plays it again over itself.
      pad.element.classList.toggle("looping", sound.loop);
      pad.play.setAttribute("aria-label", sound.playing ? `${sound.name}, playing: ${sound.loop ? "stop" : "play again"}` : `Play ${sound.name}${sound.loop ? ", looping" : ""}`);
      pad.stop.hidden = !sound.playing;
      pad.stop.setAttribute("aria-label", `Stop ${sound.name}`);
      const place: Element | null = after === null ? board.firstElementChild : after.nextElementSibling;
      if (place !== pad.element) board.insertBefore(pad.element, place);
      after = pad.element;
    }
    const rest = list.length - shown.length;
    more.hidden = rest === 0;
    more.textContent = `+${rest} in Edit`;
    board.append(more);
  };

  interface Pad { element: HTMLDivElement; play: HTMLButtonElement; stop: HTMLButtonElement; name: string }
  const pads = new Map<string, Pad>();
  const more = Object.assign(document.createElement("span"), { className: "board-pad more" });
  const padFor = (id: string): Pad => {
    const element = document.createElement("div");
    element.className = "board-pad";
    const play = document.createElement("button");
    play.type = "button";
    play.className = "fire";
    play.append(Object.assign(document.createElement("span"), { className: "fire-name" }));
    play.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      play.setPointerCapture(event.pointerId);
      fire(id);
    });
    // A key's Enter or Space arrives as a click with no pointer.
    play.addEventListener("click", (event) => {
      if (event.detail === 0) fire(id);
    });
    const stop = document.createElement("button");
    stop.type = "button";
    stop.className = "stop";
    stop.textContent = "■";
    stop.hidden = true;
    stop.addEventListener("click", () => {
      wake();
      act(id, false);
      // The ■ hides as the sound stops: keep the keyboard on its pad.
      play.focus();
    });
    element.append(play, stop);
    const pad = { element, play, stop, name: "" };
    pads.set(id, pad);
    return pad;
  };

  board.addEventListener("pointerdown", wake);
  board.addEventListener("focusin", wake);
  // Only a change of size can change how many pads fit.
  let size = "";
  window.addEventListener("resize", () => {
    const now = `${window.innerWidth}x${window.innerHeight}`;
    if (now !== size) update();
    size = now;
  });
  wake();
  update();
  return {
    update,
    entered() {
      update();
      wake();
    },
  };
}
