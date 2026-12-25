// How fast the scene goes, set by a thumb: slower, faster (held, it goes on),
// the number dragged sideways, or tapped along with. The scene's beat is one
// (src/scene/beat.ts), so wherever this is shown it is the same.

import { LEAST_BPM, MOST_BPM } from "../../src/scene/index.ts";
import { tapTempo } from "../sources/tempo.ts";
import { el } from "./dom.ts";

export interface TempoHooks {
  /** Beats a minute. */
  readonly bpm: () => number;
  readonly set: (bpm: number) => void;
}
export interface TempoControl {
  readonly element: HTMLElement;
  /** Show it as it is now. */
  show(): void;
}

/** Pixels a beat a minute, dragged. */
const PIXELS = 4;
/** Milliseconds a button is held before it goes on by itself, and between two of those. */
const [HELD, AGAIN] = [380, 70];

export function tempoControl({ bpm, set }: TempoHooks): TempoControl {
  const number = el("button", "tempo-now");
  number.type = "button";
  number.setAttribute("role", "slider");
  number.setAttribute("aria-label", "Beats a minute");
  number.setAttribute("aria-valuemin", String(LEAST_BPM));
  number.setAttribute("aria-valuemax", String(MOST_BPM));
  let said = "";
  const show = () => {
    const now = String(Math.round(bpm()));
    if (now === said) return;
    said = now;
    number.replaceChildren(el("strong", "", now), el("small", "", "bpm"));
    number.setAttribute("aria-valuenow", now);
  };
  const to = (next: number) => {
    set(Math.min(MOST_BPM, Math.max(LEAST_BPM, Math.round(next))));
    show();
  };

  const by = (label: string, text: string, step: number) => {
    const button = el("button", "tempo-by", text);
    button.type = "button";
    button.setAttribute("aria-label", label);
    let timer = 0;
    const stop = () => window.clearTimeout(timer);
    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      button.setPointerCapture(event.pointerId);
      to(bpm() + step);
      const on = () => {
        // Taken off the page meanwhile, it is let go.
        if (!button.isConnected) return;
        to(bpm() + step);
        timer = window.setTimeout(on, AGAIN);
      };
      stop();
      timer = window.setTimeout(on, HELD);
    });
    for (const end of ["pointerup", "pointercancel", "lostpointercapture"] as const) button.addEventListener(end, stop);
    // From a keyboard: a press has no pointer.
    button.addEventListener("click", (event) => event.detail === 0 && to(bpm() + step));
    return button;
  };

  let from: { readonly pointer: number; readonly x: number; readonly bpm: number } | undefined;
  number.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    number.setPointerCapture(event.pointerId);
    from = { pointer: event.pointerId, x: event.clientX, bpm: bpm() };
  });
  number.addEventListener("pointermove", (event) => {
    if (from?.pointer === event.pointerId) to(from.bpm + (event.clientX - from.x) / PIXELS);
  });
  for (const end of ["pointerup", "pointercancel"] as const) number.addEventListener(end, () => (from = undefined));
  number.addEventListener("keydown", (event) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    to(bpm() + step);
  });

  let taps: number[] = [];
  const tap = el("button", "tempo-tap", "Tap");
  tap.type = "button";
  tap.setAttribute("aria-label", "Tap the tempo");
  const tapped = (at: number) => {
    taps = [...taps, at / 1000].slice(-8);
    const period = tapTempo(taps);
    if (period !== undefined) to(60 / period);
  };
  // As it is pressed, not as it is let go: that is when the hand keeps time.
  tap.addEventListener("pointerdown", (event) => event.button === 0 && tapped(event.timeStamp));
  tap.addEventListener("click", (event) => event.detail === 0 && tapped(event.timeStamp));

  show();
  const element = el("div", "tempo-control", by("Slower", "−", -1), number, by("Faster", "+", 1), tap);
  element.setAttribute("role", "group");
  element.setAttribute("aria-label", "Tempo");
  return { element, show };
}
