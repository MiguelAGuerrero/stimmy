// How fast a scene is drawn, over it: only in a session whose address asks
// (`?fps=breath`), which opens at that scene, to read off a phone what no
// emulated one can tell. Frames a second over the last two seconds, the fewest
// there have been, and the share of the screen's resolution drawn at
// (render/pace.ts gives up some where frames come late).

import { el } from "./dom.ts";

/** Seconds a rate is taken over, and how often it is said. */
const OVER = 2;
const SAID = 0.5;
/** Seconds let go at first, while shaders are made, before the fewest is kept. */
const STARTS = 3;

export interface FrameRate {
  frame(now: number, resolution: number): void;
}

/** The scene the address asks to have timed, if it does. */
export const timedScene = (): string | undefined => new URLSearchParams(location.search).get("fps") ?? undefined;

export function attachFrameRate(parent: HTMLElement): FrameRate {
  const box = el("output", "frame-rate");
  parent.append(box);
  const times: number[] = [];
  let [first, said, fewest]: [number | undefined, number, number] = [undefined, 0, Infinity];
  return {
    frame(now, resolution) {
      // Left and come back to: nothing was drawn slowly.
      if (now - (times.at(-1) ?? now) > 1000) {
        times.length = 0;
        first = undefined;
      }
      first ??= now;
      times.push(now);
      while (now - times[0]! > OVER * 1000) times.shift();
      if (now - said < SAID * 1000 || times.length < 2) return;
      said = now;
      const rate = Math.round(((times.length - 1) * 1000) / (now - times[0]!));
      if (now - first > STARTS * 1000) fewest = Math.min(fewest, rate);
      box.textContent = `${rate} fps · low ${fewest === Infinity ? "–" : fewest} · ${Math.round(resolution * 100)}%`;
    },
  };
}
