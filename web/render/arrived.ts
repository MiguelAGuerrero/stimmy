// A picture drawn a while after its place on the page is made: a card's still
// (ui/launcher.ts), a row's or a tile's (previews.ts). Until it is there its
// place, `.loads` round its canvas, shimmers (web/index.html, "Pictures on
// their way"); then the picture fades in over that, once.

import { PACE } from "../ui/motion.ts";

/** `canvas` has its picture. `late`: its place has been seen without. */
export function arrived(canvas: HTMLCanvasElement, late = true): void {
  delete canvas.dataset.waits;
  if (canvas.classList.contains("drawn")) return;
  canvas.classList.remove("missing");
  canvas.classList.add("drawn");
  if (late) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: PACE.steady, easing: "ease-out" });
}

/** There will be no picture on `canvas`: its place stops waiting. One it had already stays. */
export function missing(canvas: HTMLCanvasElement): void {
  delete canvas.dataset.waits;
  if (!canvas.classList.contains("drawn")) canvas.classList.add("missing");
}
