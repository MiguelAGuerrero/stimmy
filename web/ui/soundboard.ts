// The soundboard: in Play mode, a pad per sound along the bottom of the scene
// (docs/interaction-plan.md, slice 5). A sound is one interaction: a touch on
// its pad plays it from the start, and its marks drive the entity it targets.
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
/** The narrowest a pad gets, a pad's height, and the gap between pads, in CSS pixels (as in the page's CSS). */
const PAD = 84;
const PAD_HEIGHT = 56;
const GAP = 8;

export interface Soundboard {
  /** The sounds, or what plays, changed. */
  update(): void;
  /** Play mode began: the board is measured, and shows at full strength. */
  entered(): void;
}

export function attachSoundboard(board: HTMLElement, sounds: Sounds): Soundboard {
  let timer: number | undefined;
  const wake = () => {
    board.classList.remove("faded");
    window.clearTimeout(timer);
    timer = window.setTimeout(() => board.classList.add("faded"), FADE_AFTER);
  };
  // A touch near the bottom of the screen (its lowest quarter) brings it back.
  window.addEventListener("pointerdown", (event) => {
    if (document.body.dataset.mode === "play" && event.clientY > window.innerHeight * 0.75) wake();
  }, { capture: true });

  const fire = (id: string) => {
    wake();
    sounds.restart(id);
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
    const style = getComputedStyle(board);
    const inside = side
      ? board.getBoundingClientRect().height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      : (board.clientWidth || window.innerWidth) - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const fit = Math.max(1, Math.floor((inside + GAP) / ((side ? PAD_HEIGHT : PAD) + GAP)));
    const places = side ? fit : fit * 2;
    const room = list.length > places ? Math.max(1, places - 1) : places;
    const shown = list.slice(0, room);
    board.replaceChildren(
      ...shown.map((sound) => {
        const pad = document.createElement("div");
        pad.className = "board-pad" + (sound.playing ? " playing" : "");
        const play = document.createElement("button");
        play.type = "button";
        play.className = "fire";
        play.textContent = sound.name;
        play.setAttribute("aria-label", `Play ${sound.name}`);
        play.addEventListener("pointerdown", (event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          play.setPointerCapture(event.pointerId);
          fire(sound.id);
        });
        // A key's Enter or Space arrives as a click with no pointer.
        play.addEventListener("click", (event) => {
          if (event.detail === 0) fire(sound.id);
        });
        pad.append(play);
        if (sound.playing) {
          const stop = document.createElement("button");
          stop.type = "button";
          stop.className = "stop";
          stop.textContent = "■";
          stop.setAttribute("aria-label", `Stop ${sound.name}`);
          stop.addEventListener("click", () => {
            wake();
            sounds.stop(sound.id);
          });
          pad.append(stop);
        }
        return pad;
      }),
      ...(list.length > shown.length ? [Object.assign(document.createElement("span"), { className: "board-pad more", textContent: `+${list.length - shown.length} in Edit` })] : []),
    );
  };

  board.addEventListener("pointerdown", wake);
  board.addEventListener("focusin", wake);
  window.addEventListener("resize", update);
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
